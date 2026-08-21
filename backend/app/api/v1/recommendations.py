from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.ai.buyer_matching import haversine_km
from app.ai.market_opportunity import (
    DEFAULT_WEIGHTS,
    DISCLAIMER,
    RANKING_FORMULA,
    STALE_AFTER_DAYS,
    explain_opportunities,
    market_risk,
    price_volatility_pct,
    rank_markets,
    staleness_factor,
)
from app.ai.net_realization import estimate_logistics_cost_per_kg
from app.ai.price_forecast import PriceForecast, forecast_price, seasonal_factor
from app.ai.demand_forecast import DemandForecast, forecast_demand
from app.ai.selling_strategy import (
    DEMAND_MODEL,
    MATCHING_MODEL,
    PRICE_MODEL,
    WINDOW_MODEL,
    _buyer_matches,
    _safe,
    _window_for,
)
from app.ai.selling_strategy import generate_selling_strategy
from app.config import settings
from app.database import get_db
from app.deps import get_current_user
from app.models import Market, MarketPrice, User
from app.schemas import (
    MarketOpportunitiesRequest,
    MarketOpportunitiesResponse,
    ScenarioRequest,
    ScenarioResponse,
    SellingStrategyRequest,
    SellingStrategyResponse,
)

router = APIRouter(prefix="/v1/recommendations", tags=["recommendations-v1"])


@router.post("/selling-strategy", response_model=SellingStrategyResponse)
def selling_strategy(
    payload: SellingStrategyRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    harvest = payload.expected_harvest_date
    if harvest.tzinfo is not None:
        harvest = harvest.astimezone(timezone.utc).replace(tzinfo=None)
    try:
        strategy = generate_selling_strategy(
            db,
            payload.crop_name,
            payload.quantity_kg,
            payload.quality_grade,
            harvest,
            payload.latitude,
            payload.longitude,
            current_user.id,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    return strategy


def _merged_normalized_weights(ranking_weights) -> dict:
    if ranking_weights is not None:
        merged = {k: float(v) for k, v in ranking_weights.model_dump().items() if k in DEFAULT_WEIGHTS}
    else:
        merged = dict(DEFAULT_WEIGHTS)
    total = sum(merged.values())
    return {k: round(v / total, 4) for k, v in merged.items()} if total > 0 else {}


def generate_market_opportunities(
    db: Session,
    payload: MarketOpportunitiesRequest,
) -> dict:
    now = datetime.utcnow()
    harvest = payload.expected_harvest_date
    excluded: list[dict] = []
    candidates: list[dict] = []

    for market in db.query(Market).all():
        coords_ok = (
            isinstance(market.latitude, (int, float))
            and isinstance(market.longitude, (int, float))
            and abs(market.latitude) <= 90
            and abs(market.longitude) <= 180
        )
        if not coords_ok:
            excluded.append({
                "market_name": market.name,
                "city": market.city,
                "reason": "Missing or invalid coordinates — distance and transport cost cannot be estimated.",
            })
            continue

        prices = (
            db.query(MarketPrice)
            .filter(MarketPrice.market_id == market.id, MarketPrice.crop_name.ilike(payload.crop_name))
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

        pf = _safe(
            lambda: forecast_price(hist_prices, payload.crop_name, market.city, payload.quality_grade, harvest),
            model_type="price", model_name=PRICE_MODEL[0], version=PRICE_MODEL[1], db=db, fallback=_price_fb,
        )

        def _demand_fb():
            return DemandForecast(
                predicted_demand_index=50.0, confidence=0.3, trend="stable",
                explanation="Demand model unavailable; assuming moderate demand.",
            )

        df = _safe(
            lambda: forecast_demand(hist_arrivals, [p for _, p in hist_prices], payload.crop_name, market.city, harvest),
            model_type="demand", model_name=DEMAND_MODEL[0], version=DEMAND_MODEL[1], db=db, fallback=_demand_fb,
        )

        dist = haversine_km(payload.latitude, payload.longitude, market.latitude, market.longitude)
        stale, age_days = staleness_factor(prices[0].recorded_date if prices else None, now)
        confidence = min(0.95, max(0.05, pf.confidence * (0.6 if stale else 1.0)))
        volatility = price_volatility_pct([p.price_per_kg for p in prices])
        risk_score, risk_label = market_risk(volatility, df.predicted_demand_index, dist, stale)

        logistics_per_kg = estimate_logistics_cost_per_kg(dist, payload.quantity_kg)
        net_per_kg = pf.expected_price_per_kg - logistics_per_kg - pf.expected_price_per_kg * (settings.platform_fee_percent / 100)

        reasons: list[str] = []
        if not prices:
            reasons.append("No recent price history — using a platform default estimate with low confidence.")
        if stale:
            reasons.append(
                f"Market data may be stale (last update {age_days} day(s) ago; considered stale after {STALE_AFTER_DAYS})."
            )

        candidates.append({
            "market_name": market.name,
            "city": market.city,
            "district": market.district,
            "state": market.state,
            "latitude": market.latitude,
            "longitude": market.longitude,
            "expected_price_per_kg": pf.expected_price_per_kg,
            "price_trend": pf.trend,
            "distance_km": round(dist, 1),
            "logistics_cost_per_kg": logistics_per_kg,
            "logistics_cost_total": round(logistics_per_kg * payload.quantity_kg, 2),
            "gross_revenue_total": round(pf.expected_price_per_kg * payload.quantity_kg, 2),
            "transaction_cost_total": round(pf.expected_price_per_kg * (settings.platform_fee_percent / 100) * payload.quantity_kg, 2),
            "net_realization_per_kg": round(net_per_kg, 2),
            "net_realization_total": round(net_per_kg * payload.quantity_kg, 2),
            "demand_score": df.predicted_demand_index,
            "confidence": round(confidence, 2),
            "risk_score": risk_score,
            "risk_label": risk_label,
            "reasons": reasons,
            "data_stale": stale,
            "default_estimate": len(prices) == 0,
            "latest_price_date": prices[0].recorded_date if prices else None,
        })

    weights_used = _merged_normalized_weights(payload.ranking_weights)

    if not candidates:
        return {
            "status": "no_suitable_market",
            "recommended_market": None,
            "alternatives": [],
            "comparison": [],
            "weights_used": weights_used,
            "formula": RANKING_FORMULA,
            "explanation": (
                f"No suitable regional market could be evaluated for {payload.crop_name}: "
                + ("; ".join(e["reason"] for e in excluded) if excluded else "no markets are configured.")
                + " " + DISCLAIMER
            ),
            "excluded_markets": excluded,
            "recommended_channel": None,
            "recommended_buyer": None,
            "selling_window": None,
            "models_used": {},
            "disclaimer": DISCLAIMER,
        }

    ranked = rank_markets(candidates, payload.ranking_weights.model_dump() if payload.ranking_weights else None)

    best = ranked[0]
    others = ranked[1:]
    highest_price_market = max(ranked, key=lambda r: r["expected_price_per_kg"])
    lowest_logistics = min(ranked, key=lambda r: r["logistics_cost_per_kg"])
    for row in ranked:
        if row["market_name"] == highest_price_market["market_name"] and not row["data_stale"]:
            row["reasons"].append(f"Highest predicted price among candidates (₹{row['expected_price_per_kg']}/kg).")
        if row["market_name"] == lowest_logistics["market_name"]:
            row["reasons"].append(f"Lowest estimated transport cost (₹{row['logistics_cost_per_kg']}/kg, {row['distance_km']:.0f} km).")
        if row["risk_label"] == "low":
            row["reasons"].append(f"Low estimated market risk ({row['risk_score']:.2f}).")
        elif row["risk_label"] == "high":
            row["reasons"].append(f"Elevated market risk ({row['risk_score']:.2f}) — price volatility, distance or data gaps.")

    matches = _buyer_matches(db, payload.crop_name, payload.quantity_kg, payload.quality_grade, harvest, payload.latitude, payload.longitude)
    if matches and matches[0].match_score >= 60 and payload.quantity_kg >= 500:
        channel, buyer = "b2b", matches[0].buyer_name
    else:
        channel, buyer = "b2c", None

    window_payload = None
    try:
        window = _window_for(db, payload.crop_name, payload.quality_grade, harvest, best["city"], best["demand_score"])
        window_payload = {
            "start": window.window_start.isoformat(),
            "end": window.window_end.isoformat(),
            "confidence": window.confidence,
            "candidates": [
                {"start": c["start"].isoformat(), "end": c["end"].isoformat(),
                 "expected_price_per_kg": c["expected_price_per_kg"], "score": c["score"]}
                for c in window.candidates
            ],
        }
    except Exception:  # noqa: BLE001 - window is supplementary to the ranking
        window_payload = None

    return {
        "status": "ok",
        "recommended_market": best,
        "alternatives": others,
        "comparison": ranked,
        "weights_used": weights_used,
        "formula": RANKING_FORMULA,
        "explanation": explain_opportunities(best, others[0] if others else None),
        "excluded_markets": excluded,
        "recommended_channel": channel,
        "recommended_buyer": buyer,
        "selling_window": window_payload,
        "models_used": {
            "price": f"{PRICE_MODEL[0]}@{PRICE_MODEL[1]}",
            "demand": f"{DEMAND_MODEL[0]}@{DEMAND_MODEL[1]}",
            "window": f"{WINDOW_MODEL[0]}@{WINDOW_MODEL[1]}",
            "matching": f"{MATCHING_MODEL[0]}@{MATCHING_MODEL[1]}",
        },
        "disclaimer": DISCLAIMER,
    }


@router.post("/market-opportunities", response_model=MarketOpportunitiesResponse)
def market_opportunities(
    payload: MarketOpportunitiesRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        return generate_market_opportunities(db, payload)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))


@router.post("/simulate", response_model=ScenarioResponse)
def simulate(payload: ScenarioRequest):
    days_after = 0
    seasonality_note = None
    sale_date = payload.sale_date
    if payload.expected_harvest_date and sale_date:
        days_after = max(0, (sale_date - payload.expected_harvest_date).days)

    reference_date = sale_date or datetime.utcnow()
    if payload.crop_name:
        sf = seasonal_factor(payload.crop_name, reference_date)
        if abs(sf - 1.0) > 0.02:
            direction = "above" if sf > 1 else "below"
            seasonality_note = (
                f"Historically, {reference_date.strftime('%B')} prices for {payload.crop_name} trend about "
                f"{abs(sf - 1) * 100:.0f}% {direction} the yearly average (seasonal factor ×{sf:.2f}). "
                "This is an estimate — your quoted price is used as-is below."
            )

    try:
        result = simulate_scenario_checked(payload, days_after)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))

    return ScenarioResponse(scenario=result.to_dict(), seasonality_note=seasonality_note, disclaimer=DISCLAIMER)


def simulate_scenario_checked(payload: ScenarioRequest, days_after: int):
    from app.ai.market_opportunity import simulate_scenario

    return simulate_scenario(
        payload.quantity_kg,
        payload.expected_price_per_kg,
        quality_grade=payload.quality_grade,
        channel=payload.channel,
        distance_km=payload.distance_km,
        logistics_cost_per_kg=payload.logistics_cost_per_kg,
        logistics_rate_per_km_per_kg=payload.logistics_rate_per_km_per_kg,
        platform_fee_percent=payload.platform_fee_percent if payload.platform_fee_percent is not None else settings.platform_fee_percent,
        days_after_harvest=days_after,
    )
