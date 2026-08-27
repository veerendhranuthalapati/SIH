"""KISANLINK decision engine: full selling-strategy orchestration (v1).

Every model call is wrapped with a deterministic fallback and logged to the
model registry — the app never breaks because a model is unavailable.
"""

import time
from datetime import datetime, timedelta

from sqlalchemy.orm import Session

from app.ai.buyer_matching import match_buyers
from app.ai.demand_forecast import DemandForecast, forecast_demand
from app.ai.explain import explain_factors, factors_to_dicts
from app.ai.model_registry import log_prediction
from app.ai.net_realization import NetRealizationResult, calculate_net_realization
from app.ai.price_forecast import PriceForecast, forecast_price
from app.ai.selling_window import SellingWindow, recommend_selling_window
from app.config import settings
from app.models import Market, MarketPrice, ProcurementRequest, User

PRICE_MODEL = ("ml_or_baseline", "1.0")
DEMAND_MODEL = ("baseline_arrivals_trend", "1.0")
WINDOW_MODEL = ("baseline_price_demand_freshness", "1.0")
MATCHING_MODEL = ("deterministic_rule_score", "1.0")


def _safe(fn, *, model_type, model_name, version, db, fallback):
    """Run a model call; on failure log the error and use the baseline result."""
    started = time.perf_counter()
    try:
        result = fn()
        actual_name = getattr(result, "model_name", model_name)
        log_prediction(
            db, model_type, actual_name, version,
            confidence=getattr(result, "confidence", None),
            success=True,
            latency_ms=int((time.perf_counter() - started) * 1000),
        )
        return result, actual_name
    except Exception as exc:  # noqa: BLE001 - fallback is the contract
        log_prediction(
            db, model_type, model_name, version,
            success=False, error_text=f"{type(exc).__name__}: {exc}",
            latency_ms=int((time.perf_counter() - started) * 1000),
        )
        return fallback(), model_name


def _market_analyses(db: Session, crop_name: str, quality_grade: str, harvest_date: datetime) -> list[dict]:
    analyses = []
    for market in db.query(Market).all():
        prices = (
            db.query(MarketPrice)
            .filter(
                MarketPrice.market_id == market.id,
                MarketPrice.crop_name.ilike(crop_name),
            )
            .order_by(MarketPrice.recorded_date.desc())
            .limit(30)
            .all()
        )
        hist_prices = [(p.recorded_date, p.price_per_kg) for p in prices]
        hist_arrivals = [p.arrivals_tons or 10 for p in prices]

        def _price_fb():
            return PriceForecast(
                expected_price_per_kg=25.0, confidence=0.2, trend="stable",
                explanation="Price model unavailable; using default estimate.",
            )

        pf, pf_model = _safe(
            lambda: forecast_price(hist_prices, crop_name, market.city, quality_grade, harvest_date),
            model_type="price", model_name=PRICE_MODEL[0], version=PRICE_MODEL[1],
            db=db, fallback=_price_fb,
        )

        def _demand_fb():
            return DemandForecast(
                predicted_demand_index=50.0, confidence=0.3, trend="stable",
                explanation="Demand model unavailable; assuming moderate demand.",
            )

        df, df_model = _safe(
            lambda: forecast_demand(hist_arrivals, [p for _, p in hist_prices], crop_name, market.city, harvest_date),
            model_type="demand", model_name=DEMAND_MODEL[0], version=DEMAND_MODEL[1],
            db=db, fallback=_demand_fb,
        )

        analyses.append({
            "name": market.name,
            "city": market.city,
            "district": market.district,
            "state": market.state,
            "latitude": market.latitude,
            "longitude": market.longitude,
            "expected_price_per_kg": pf.expected_price_per_kg,
            "price_trend": pf.trend,
            "price_confidence": pf.confidence,
            "price_explanation": pf.explanation,
            "demand_index": df.predicted_demand_index,
            "demand_trend": df.trend,
            "demand_explanation": df.explanation,
        })
    return analyses, pf_model, df_model


def _window_for(
    db: Session,
    crop_name: str,
    quality_grade: str,
    harvest_date: datetime,
    city: str,
    demand_index: float,
):
    price_by_day = []
    for day_offset in range(0, 8):
        day = harvest_date + timedelta(days=day_offset)
        prices = (
            db.query(MarketPrice)
            .join(Market)
            .filter(Market.city == city, MarketPrice.crop_name.ilike(crop_name))
            .order_by(MarketPrice.recorded_date.desc())
            .limit(30)
            .all()
        )
        pf = forecast_price([(p.recorded_date, p.price_per_kg) for p in prices], crop_name, city, quality_grade, day)
        price_by_day.append((day, pf.expected_price_per_kg, demand_index))

    def _window_fb():
        return SellingWindow(
            window_start=harvest_date, window_end=harvest_date + timedelta(days=3),
            confidence=0.3, score=50.0,
            explanation="Window model unavailable; default 3-day window from harvest.",
            expected_price_per_kg=0.0, candidates=[],
        )

    window_result, win_model = _safe(
        lambda: recommend_selling_window(harvest_date, price_by_day, crop_name, city),
        model_type="window", model_name=WINDOW_MODEL[0], version=WINDOW_MODEL[1],
        db=db, fallback=_window_fb,
    )
    return window_result


def _buyer_matches(db: Session, crop_name, quantity_kg, quality_grade, harvest_date, lat, lon):
    procurements = db.query(ProcurementRequest).filter(
        ProcurementRequest.crop_name.ilike(crop_name),
        ProcurementRequest.status == "open",
    ).all()
    reqs = []
    for pr in procurements:
        buyer = db.query(User).filter(User.id == pr.buyer_id).first()
        reqs.append({
            "buyer_id": pr.buyer_id,
            "buyer_name": buyer.full_name if buyer else "Unknown",
            "buyer_type": "b2b",
            "crop_name": pr.crop_name,
            "quantity_kg": pr.quantity_kg,
            "quality_grade": pr.quality_grade,
            "delivery_deadline": pr.delivery_deadline,
            "max_price_per_kg": pr.max_price_per_kg,
            "latitude": lat,
            "longitude": lon,
            "buyer_reliability": 0.85,
        })
    return match_buyers(crop_name, quantity_kg, quality_grade, harvest_date, lat, lon, reqs)


def _reasons(best: NetRealizationResult, others: list[NetRealizationResult], channel: str, buyer: str | None, window) -> list[str]:
    reasons: list[str] = []
    if others:
        runner = others[0]
        if best.expected_price_per_kg >= runner.expected_price_per_kg:
            reasons.append(
                f"Predicted price at {best.city} (₹{best.expected_price_per_kg}/kg) is higher than "
                f"{runner.city} (₹{runner.expected_price_per_kg}/kg)."
            )
        else:
            reasons.append(
                f"Although {runner.city} shows a higher predicted price (₹{runner.expected_price_per_kg} vs "
                f"₹{best.expected_price_per_kg}/kg), transport economics favour {best.city}."
            )
        if best.logistics_cost_per_kg <= runner.logistics_cost_per_kg:
            reasons.append(
                f"Logistics cost is lower at ₹{best.logistics_cost_per_kg}/kg for {best.distance_km:.0f} km "
                f"versus ₹{runner.logistics_cost_per_kg}/kg for {runner.distance_km:.0f} km to {runner.city}."
            )
        else:
            reasons.append(
                f"Even with higher logistics (₹{best.logistics_cost_per_kg}/kg over {best.distance_km:.0f} km), "
                f"net realization still beats {runner.city}."
            )
        delta = best.net_realization_per_kg - runner.net_realization_per_kg
        pct = delta / max(runner.net_realization_per_kg, 1) * 100
        reasons.append(
            f"Net realization is ₹{best.net_realization_per_kg}/kg — ₹{delta:.2f}/kg ({pct:.0f}%) more than {runner.city}."
        )
    reasons.append(f"Expected demand index at {best.city}: {best.demand_score:.0f}/100 ({best.price_trend} price trend).")
    if channel == "b2b" and buyer:
        reasons.append(f"B2B contract with {buyer} adds a bulk premium over open-market sale.")
    else:
        reasons.append("Direct-to-consumer (B2C) channel avoids intermediary margins.")
    reasons.append(
        f"Sell between {window.window_start.date()} and {window.window_end.date()} to balance freshness against price movement."
    )
    return reasons


def generate_selling_strategy(
    db: Session,
    crop_name: str,
    quantity_kg: float,
    quality_grade: str,
    harvest_date: datetime,
    farmer_lat: float,
    farmer_lon: float,
    farmer_id: int,
) -> dict:
    analyses, price_model_name, demand_model_name = _market_analyses(db, crop_name, quality_grade, harvest_date)
    net_results = calculate_net_realization(
        crop_name, quantity_kg, farmer_lat, farmer_lon, analyses, settings.platform_fee_percent,
    )
    if not net_results:
        raise ValueError("No markets available for comparison")

    best = net_results[0]
    alternatives = net_results[1:5]
    best_data = next(m for m in analyses if m["name"] == best.market_name)

    matches = _buyer_matches(db, crop_name, quantity_kg, quality_grade, harvest_date, farmer_lat, farmer_lon)
    if matches and matches[0].match_score >= 60 and quantity_kg >= 500:
        channel = "b2b"
        buyer = matches[0].buyer_name
        b2b_premium = 1.5
        net_per_kg = round(best.net_realization_per_kg + b2b_premium, 2)
    else:
        channel = "b2c"
        buyer = None
        net_per_kg = best.net_realization_per_kg

    window = _window_for(db, crop_name, quality_grade, harvest_date, best.city, best.demand_score)
    reasons = _reasons(best, alternatives, channel, buyer, window)

    confidence_components = [best_data["price_confidence"], min(0.9, best.demand_score / 100 + 0.3), window.confidence]
    spread_bonus = 0.0
    if len(net_results) > 1 and net_results[0].net_realization_per_kg > net_results[1].net_realization_per_kg:
        spread = net_results[0].net_realization_per_kg - net_results[1].net_realization_per_kg
        spread_bonus = min(0.08, spread / max(best.expected_price_per_kg, 1) * 0.5)
    confidence = min(0.95, sum(confidence_components) / len(confidence_components) + spread_bonus)

    def opportunity(r: NetRealizationResult) -> dict:
        return {
            "market_name": r.market_name,
            "city": r.city,
            "district": r.district,
            "state": r.state,
            "expected_price_per_kg": r.expected_price_per_kg,
            "distance_km": r.distance_km,
            "logistics_cost_per_kg": r.logistics_cost_per_kg,
            "logistics_cost_total": r.logistics_cost_total,
            "gross_realization_total": r.gross_realization_total,
            "transaction_cost_total": r.transaction_cost_total,
            "net_realization_per_kg": r.net_realization_per_kg,
            "net_realization_total": r.net_realization_total,
            "demand_score": r.demand_score,
            "price_trend": r.price_trend,
        }

    comparison = [opportunity(r) for r in net_results]

    lead = (
        f"{best.city} is recommended because its predicted price of ₹{best.expected_price_per_kg}/kg combined with "
        f"logistics of ₹{best.logistics_cost_per_kg}/kg ({best.distance_km:.0f} km) produces the highest expected "
        f"net realization of ₹{net_per_kg}/kg (₹{round(net_per_kg * quantity_kg, 2):,.0f} total)"
    )
    if alternatives:
        lead += f", ahead of {', '.join(a.city for a in alternatives[:2])}"
    lead += "."

    explanation = lead + " " + " ".join(reasons)

    window_payload = {
        "start": window.window_start.isoformat(),
        "end": window.window_end.isoformat(),
        "confidence": window.confidence,
        "candidates": [
            {
                "start": c["start"].isoformat(),
                "end": c["end"].isoformat(),
                "expected_price_per_kg": c["expected_price_per_kg"],
                "score": c["score"],
            }
            for c in window.candidates
        ],
    }

    factors = factors_to_dicts(explain_factors(
        best,
        demand_index=best_data["demand_index"],
        demand_trend=best_data.get("demand_trend", "stable"),
        price_trend=best.price_trend,
        price_trend_pct=None,
        harvest_date=harvest_date,
        window_start=window.window_start,
        window_end=window.window_end,
    ))

    return {
        "recommended_market": opportunity(best),
        "recommended_channel": channel,
        "recommended_buyer": buyer,
        "selling_window": window_payload,
        "recommended_selling_window": window_payload,
        "expected_price": best.expected_price_per_kg,
        "expected_logistics_cost": best.logistics_cost_total,
        "expected_net_realization": round(net_per_kg * quantity_kg, 2),
        "expected_net_realization_per_kg": net_per_kg,
        "gross_realization_total": best.gross_realization_total,
        "transaction_cost_total": best.transaction_cost_total,
        "demand_score": best.demand_score,
        "price_trend": best.price_trend,
        "confidence": round(confidence, 2),
        "explanation": explanation,
        "reasons": reasons,
        "factors": factors,
        "models_used": {
            "price": price_model_name,
            "demand": demand_model_name,
            "window": WINDOW_MODEL[0],
            "matching": MATCHING_MODEL[0],
        },
        "alternatives": [opportunity(a) for a in alternatives],
        "comparison": comparison,
    }
