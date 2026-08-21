"""AI module: Selling window recommendation."""

from dataclasses import dataclass, field
from datetime import datetime, timedelta


@dataclass
class SellingWindow:
    window_start: datetime
    window_end: datetime
    confidence: float
    score: float
    explanation: str
    expected_price_per_kg: float = 0.0
    candidates: list[dict] = field(default_factory=list)


def recommend_selling_window(
    harvest_date: datetime,
    price_forecasts_by_day: list[tuple[datetime, float, float]],  # date, price, demand_index
    crop: str,
    market: str,
) -> SellingWindow:
    """
    Recommend optimal selling window based on price forecast and demand.
    Score = price * (demand_index / 100), penalize days far from harvest.
    Returns the best window plus ranked candidate windows.
    """
    if not price_forecasts_by_day:
        start = harvest_date
        end = harvest_date + timedelta(days=3)
        return SellingWindow(
            window_start=start,
            window_end=end,
            confidence=0.3,
            score=50.0,
            explanation=f"Default 3-day window from harvest for {crop} at {market}.",
            expected_price_per_kg=0.0,
            candidates=[],
        )

    scored: list[tuple[float, datetime, float, float]] = []
    for day, price, demand in price_forecasts_by_day:
        days_from_harvest = abs((day - harvest_date).days)
        freshness_penalty = max(0, 1 - days_from_harvest * 0.08)
        score = price * (demand / 100) * freshness_penalty
        scored.append((score, day, price, demand))

    scored.sort(key=lambda t: t[0], reverse=True)

    candidates: list[dict] = []
    for score, day, price, demand in scored[:3]:
        candidates.append({
            "start": day,
            "end": day + timedelta(days=2),
            "expected_price_per_kg": round(price, 2),
            "score": round(score, 2),
            "demand_index": round(demand, 1),
        })

    best_score, best_day, best_price, best_demand = scored[0]
    window_start = best_day
    window_end = best_day + timedelta(days=2)

    confidence = min(0.9, 0.5 + len(price_forecasts_by_day) * 0.05)

    explanation = (
        f"Best selling window for {crop} at {market}: "
        f"{window_start.date()} to {window_end.date()}. "
        f"Expected price ₹{best_price:.2f}/kg with demand index {best_demand:.0f}. "
        f"Selling soon after harvest minimizes quality loss while capturing favorable market conditions."
    )

    return SellingWindow(
        window_start=window_start,
        window_end=window_end,
        confidence=round(confidence, 2),
        score=round(best_score, 2),
        explanation=explanation,
        expected_price_per_kg=round(best_price, 2),
        candidates=candidates,
    )
