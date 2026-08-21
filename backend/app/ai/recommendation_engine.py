"""Orchestrates all AI modules into a single selling recommendation."""

import json
from dataclasses import asdict, dataclass
from datetime import datetime, timedelta

from sqlalchemy.orm import Session

from app.ai.buyer_matching import match_buyers
from app.ai.demand_forecast import forecast_demand
from app.ai.net_realization import calculate_net_realization
from app.ai.price_forecast import forecast_price
from app.ai.selling_window import recommend_selling_window
from app.config import settings
from app.models import Market, MarketPrice, ProcurementRequest, User


@dataclass
class SellingRecommendation:
    recommended_market: str
    recommended_market_city: str
    recommended_channel: str
    recommended_buyer: str | None
    selling_window_start: datetime
    selling_window_end: datetime
    expected_net_per_kg: float
    expected_net_total: float
    confidence: float
    explanation: str
    alternatives: list[dict]
    demand_forecast: dict
    price_forecast: dict
    net_realization_comparison: list[dict]


def generate_recommendation(
    db: Session,
    crop_name: str,
    quantity_kg: float,
    quality_grade: str,
    harvest_date: datetime,
    farmer_lat: float,
    farmer_lon: float,
    farmer_id: int,
) -> SellingRecommendation:
    markets = db.query(Market).all()
    market_analyses: list[dict] = []

    for market in markets:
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

        pf = forecast_price(hist_prices, crop_name, market.city, quality_grade, harvest_date)
        df = forecast_demand(hist_arrivals, [p for _, p in hist_prices], crop_name, market.city, harvest_date)

        market_analyses.append({
            "name": market.name,
            "city": market.city,
            "latitude": market.latitude,
            "longitude": market.longitude,
            "expected_price_per_kg": pf.expected_price_per_kg,
            "demand_index": df.predicted_demand_index,
            "price_explanation": pf.explanation,
            "demand_explanation": df.explanation,
        })

    net_results = calculate_net_realization(
        crop_name,
        quantity_kg,
        farmer_lat,
        farmer_lon,
        market_analyses,
        settings.platform_fee_percent,
    )

    best_net = net_results[0]
    best_market_data = next(m for m in market_analyses if m["name"] == best_net.market_name)

    # Buyer matching
    procurements = db.query(ProcurementRequest).filter(
        ProcurementRequest.crop_name.ilike(crop_name),
        ProcurementRequest.status == "open",
    ).all()

    buyer_reqs = []
    for pr in procurements:
        buyer = db.query(User).filter(User.id == pr.buyer_id).first()
        buyer_reqs.append({
            "buyer_id": pr.buyer_id,
            "buyer_name": buyer.full_name if buyer else "Unknown",
            "buyer_type": "b2b",
            "crop_name": pr.crop_name,
            "quantity_kg": pr.quantity_kg,
            "quality_grade": pr.quality_grade,
            "delivery_deadline": pr.delivery_deadline,
            "max_price_per_kg": pr.max_price_per_kg,
            "latitude": farmer_lat,
            "longitude": farmer_lon,
            "buyer_reliability": 0.85,
        })

    matches = match_buyers(
        crop_name, quantity_kg, quality_grade, harvest_date,
        farmer_lat, farmer_lon, buyer_reqs,
    )

    # Selling window
    price_by_day = []
    for day_offset in range(0, 8):
        day = harvest_date + timedelta(days=day_offset)
        pf = forecast_price(
            [(p.recorded_date, p.price_per_kg) for p in
             db.query(MarketPrice).join(Market).filter(
                 Market.city == best_market_data["city"],
                 MarketPrice.crop_name.ilike(crop_name),
             ).order_by(MarketPrice.recorded_date.desc()).limit(30).all()],
            crop_name, best_market_data["city"], quality_grade, day,
        )
        price_by_day.append((day, pf.expected_price_per_kg, best_market_data["demand_index"]))

    window = recommend_selling_window(harvest_date, price_by_day, crop_name, best_market_data["city"])

    # Channel decision: B2B if good match and bulk, else B2C
    if matches and matches[0].match_score >= 60 and quantity_kg >= 500:
        channel = "b2b"
        recommended_buyer = matches[0].buyer_name
        b2b_net = best_net.net_realization_per_kg + 1.5  # premium for contracted B2B
        net_per_kg = b2b_net
    else:
        channel = "b2c"
        recommended_buyer = None
        net_per_kg = best_net.net_realization_per_kg

    # Build explainable narrative
    alt_markets = net_results[1:4]
    alt_text = "; ".join(
        f"{a.market_name}: net ₹{a.net_realization_per_kg}/kg" for a in alt_markets
    )

    second_best = net_results[1] if len(net_results) > 1 else None
    price_advantage = ""
    if second_best:
        pct = ((best_net.net_realization_per_kg - second_best.net_realization_per_kg)
               / max(second_best.net_realization_per_kg, 1) * 100)
        price_advantage = f" ({pct:.0f}% higher net than {second_best.market_name})"

    explanation = (
        f"{best_market_data['city']} is recommended because its predicted price is "
        f"₹{best_net.expected_price_per_kg}/kg with logistics cost ₹{best_net.logistics_cost_per_kg}/kg, "
        f"yielding net realization of ₹{best_net.net_realization_per_kg}/kg{price_advantage}. "
        f"Expected demand is {best_market_data['demand_index']:.0f}/100. "
        f"Best channel: {channel.upper()}"
        + (f" via {recommended_buyer}" if recommended_buyer else " direct to consumers")
        + f". Sell between {window.window_start.date()} and {window.window_end.date()}. "
        f"Alternatives: {alt_text}."
    )

    confidence = min(0.95, (best_net.net_realization_per_kg / max(net_results[-1].net_realization_per_kg, 1)) * 0.5 + 0.4)

    pf_best = forecast_price([], crop_name, best_market_data["city"], quality_grade, harvest_date)
    df_best = forecast_demand([], [], crop_name, best_market_data["city"], harvest_date)

    return SellingRecommendation(
        recommended_market=best_net.market_name,
        recommended_market_city=best_market_data["city"],
        recommended_channel=channel,
        recommended_buyer=recommended_buyer,
        selling_window_start=window.window_start,
        selling_window_end=window.window_end,
        expected_net_per_kg=round(net_per_kg, 2),
        expected_net_total=round(net_per_kg * quantity_kg, 2),
        confidence=round(confidence, 2),
        explanation=explanation,
        alternatives=[asdict(r) for r in net_results[:5]],
        demand_forecast={"index": best_market_data["demand_index"], "explanation": best_market_data["demand_explanation"]},
        price_forecast={"price": best_net.expected_price_per_kg, "explanation": best_market_data["price_explanation"]},
        net_realization_comparison=[asdict(r) for r in net_results],
    )


def recommendation_to_json(rec: SellingRecommendation) -> str:
    data = asdict(rec)
    for key in ("selling_window_start", "selling_window_end"):
        if isinstance(data[key], datetime):
            data[key] = data[key].isoformat()
    return json.dumps(data, default=str)
