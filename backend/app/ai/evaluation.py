"""Model evaluation: honest, measured metrics only.

- Price: MAE / MAPE / RMSE via rolling-origin backtest on market history.
- Matching: Precision@K / Recall@K against hard-filter relevance labels.
- Recommendation: net-realization improvement vs naive strategies.

No metric is reported unless it has actually been computed here.
"""

import math
from datetime import timedelta

from sqlalchemy.orm import Session

from app.ai.buyer_matching import match_buyers
from app.ai.net_realization import calculate_net_realization
from app.ai.price_forecast import forecast_price
from app.models import Farm, Market, MarketPrice, ProcurementRequest, ProduceListing, User


# ------------------------------------------------------------ metrics ----

def mae(actual: list[float], predicted: list[float]) -> float:
    n = len(actual)
    return sum(abs(a - p) for a, p in zip(actual, predicted)) / n if n else 0.0


def mape(actual: list[float], predicted: list[float]) -> float:
    pairs = [(a, p) for a, p in zip(actual, predicted) if a != 0]
    if not pairs:
        return 0.0
    return sum(abs((a - p) / a) for a, p in pairs) / len(pairs) * 100


def rmse(actual: list[float], predicted: list[float]) -> float:
    n = len(actual)
    if not n:
        return 0.0
    return math.sqrt(sum((a - p) ** 2 for a, p in zip(actual, predicted)) / n)


# ------------------------------------------------------------- price ----

def backtest_price_model(db: Session, eval_days: int = 7, min_history: int = 21) -> dict:
    """Rolling-origin backtest of the baseline price model over all series."""
    actual_all: list[float] = []
    predicted_all: list[float] = []

    markets = db.query(Market).all()
    for market in markets:
        rows = (
            db.query(MarketPrice)
            .filter(MarketPrice.market_id == market.id)
            .order_by(MarketPrice.recorded_date)
            .all()
        )
        by_crop_quality: dict[tuple[str, str], list[MarketPrice]] = {}
        for r in rows:
            by_crop_quality.setdefault((r.crop_name, r.quality_grade), []).append(r)

        for (crop, quality), series in by_crop_quality.items():
            history = [(r.recorded_date, r.price_per_kg) for r in series]
            last_eval = min(len(history) - 1, eval_days)
            for offset in range(last_eval, 0, -1):
                train = history[: len(history) - offset]
                test_point = history[len(history) - offset]
                if len(train) < min_history:
                    continue
                pred = forecast_price(train, crop, market.city, quality, test_point[0])
                actual_all.append(test_point[1])
                predicted_all.append(pred.expected_price_per_kg)

    if not actual_all:
        return {"status": "insufficient_data", "n_predictions": 0}

    return {
        "status": "measured",
        "mae": round(mae(actual_all, predicted_all), 3),
        "mape_pct": round(mape(actual_all, predicted_all), 2),
        "rmse": round(rmse(actual_all, predicted_all), 3),
        "n_predictions": len(actual_all),
    }


# ---------------------------------------------------------- matching ----

def _relevance(req: ProcurementRequest, listing: ProduceListing) -> bool:
    """Proxy ground truth from hard business filters (no human labels yet)."""
    quality_ok = listing.quality_grade >= req.quality_grade
    deadline_ok = True
    harvest = listing.expected_harvest_date
    if req.delivery_deadline and harvest:
        deadline_ok = harvest <= req.delivery_deadline - timedelta(days=1)
    return quality_ok and deadline_ok


def evaluate_matching(db: Session, k: int = 3) -> dict:
    listings = db.query(ProduceListing).filter(ProduceListing.is_available.is_(True)).all()
    procurements = db.query(ProcurementRequest).filter(ProcurementRequest.status == "open").all()
    if not listings or not procurements:
        return {"status": "insufficient_data"}

    hits = 0
    ranked_considered = 0
    total_relevant = 0

    farms = {f.id: f for f in db.query(Farm).all()}
    users = {u.id: u for u in db.query(User).all()}

    for listing in listings:
        farm = farms.get(listing.farm_id)
        if not farm or farm.latitude is None:
            continue
        farmer = users.get(farm.owner_id)
        requirements = []
        relevant_ids = set()
        for req in procurements:
            if req.crop_name.lower() != listing.crop_name.lower():
                continue
            buyer = users.get(req.buyer_id)
            requirements.append({
                "buyer_id": req.buyer_id,
                "buyer_name": buyer.full_name if buyer else f"Buyer {req.buyer_id}",
                "crop_name": req.crop_name,
                "quantity_kg": req.quantity_kg,
                "quality_grade": req.quality_grade,
                "delivery_deadline": req.delivery_deadline,
                "max_price_per_kg": req.max_price_per_kg,
                "latitude": farm.latitude,   # region proxy until buyers are geocoded
                "longitude": farm.longitude,
                "farmer_asking_price": listing.price_per_kg,
                "buyer_reliability": 0.8,
            })
            if _relevance(req, listing):
                relevant_ids.add(req.buyer_id)

        if not requirements:
            continue

        matches = match_buyers(
            listing.crop_name, listing.quantity_kg, listing.quality_grade,
            listing.expected_harvest_date, farm.latitude, farm.longitude, requirements,
        )
        top_k = matches[:k]
        hits += sum(1 for m in top_k if m.buyer_id in relevant_ids)
        ranked_considered += len(top_k)
        total_relevant += len(relevant_ids)

    precision_at_k = hits / ranked_considered if ranked_considered else 0.0
    recall_at_k = hits / total_relevant if total_relevant else 0.0
    return {
        "status": "measured",
        "k": k,
        "precision_at_k": round(precision_at_k, 3),
        "recall_at_k": round(recall_at_k, 3),
        "note": "Relevance labels are proxy labels from hard filters (quality + deadline), not human judgments.",
    }


# ------------------------------------------------- recommendation value ----

def simulate_recommendation_value(db: Session, sample_size: int = 10) -> dict:
    """
    Compare the engine's recommended market against two naive strategies:
      A) always choose the highest gross price market
      B) always choose the nearest market
    Metric: average net-realization improvement (%).
    """
    from datetime import datetime

    listings = (
        db.query(ProduceListing)
        .filter(ProduceListing.is_available.is_(True))
        .limit(sample_size)
        .all()
    )
    farms = {f.id: f for f in db.query(Farm).all()}
    markets = db.query(Market).all()

    improvements_vs_price: list[float] = []
    improvements_vs_distance: list[float] = []

    for listing in listings:
        farm = farms.get(listing.farm_id)
        if not farm or farm.latitude is None or not markets:
            continue

        target = datetime.utcnow() + timedelta(days=5)
        options = []
        for mkt in markets:
            prices = (
                db.query(MarketPrice)
                .filter(
                    MarketPrice.market_id == mkt.id,
                    MarketPrice.crop_name == listing.crop_name,
                    MarketPrice.quality_grade == listing.quality_grade,
                )
                .order_by(MarketPrice.recorded_date.desc())
                .limit(14)
                .all()
            )
            if not prices:
                continue
            hist = [(p.recorded_date, p.price_per_kg) for p in reversed(prices)]
            fc = forecast_price(hist, listing.crop_name, mkt.city, listing.quality_grade, target)
            options.append({
                "name": mkt.name, "city": mkt.city, "district": mkt.district,
                "state": mkt.state, "latitude": mkt.latitude, "longitude": mkt.longitude,
                "expected_price_per_kg": fc.expected_price_per_kg,
            })
        if len(options) < 2:
            continue

        nets = calculate_net_realization(
            listing.crop_name, listing.quantity_kg, farm.latitude, farm.longitude, options,
        )
        best_net = nets[0].net_realization_per_kg
        by_price = max(nets, key=lambda r: r.expected_price_per_kg)
        by_dist = min(nets, key=lambda r: r.distance_km)

        if by_price.net_realization_per_kg > 0:
            improvements_vs_price.append(
                (best_net - by_price.net_realization_per_kg)
                / by_price.net_realization_per_kg * 100
            )
        if by_dist.net_realization_per_kg > 0:
            improvements_vs_distance.append(
                (best_net - by_dist.net_realization_per_kg)
                / by_dist.net_realization_per_kg * 100
            )

    def avg(xs: list[float]) -> float:
        return round(sum(xs) / len(xs), 2) if xs else 0.0

    return {
        "status": "measured" if improvements_vs_price else "insufficient_data",
        "n_scenarios": len(improvements_vs_price),
        "avg_improvement_vs_highest_gross_price_pct": avg(improvements_vs_price),
        "avg_improvement_vs_nearest_market_pct": avg(improvements_vs_distance),
        "note": "Simulation on demo data; measures decision value, not forecast accuracy.",
    }


def run_all_evaluations(db: Session) -> dict:
    return {
        "price_backtest": backtest_price_model(db),
        "matching": evaluate_matching(db),
        "recommendation_value": simulate_recommendation_value(db),
    }
