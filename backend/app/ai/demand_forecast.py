"""AI module: Demand forecasting using explainable moving-average + seasonal adjustment."""

from dataclasses import dataclass
from datetime import datetime


@dataclass
class DemandForecast:
    predicted_demand_index: float  # 0-100 scale
    confidence: float
    trend: str  # rising | stable | falling
    explanation: str


def forecast_demand(
    historical_arrivals: list[float],
    historical_prices: list[float],
    crop: str,
    market: str,
    target_date: datetime,
) -> DemandForecast:
    """Simple explainable demand model based on arrivals trend and price elasticity proxy."""
    if not historical_arrivals:
        return DemandForecast(
            predicted_demand_index=50.0,
            confidence=0.3,
            trend="stable",
            explanation=f"No historical arrival data for {crop} at {market}; assuming moderate demand.",
        )

    recent = historical_arrivals[-7:] if len(historical_arrivals) >= 7 else historical_arrivals
    older = historical_arrivals[:-7] if len(historical_arrivals) >= 14 else historical_arrivals[: max(1, len(historical_arrivals) // 2)]

    recent_avg = sum(recent) / len(recent)
    older_avg = sum(older) / len(older) if older else recent_avg

    change_pct = ((recent_avg - older_avg) / older_avg * 100) if older_avg > 0 else 0

    if change_pct > 10:
        trend = "rising"
        demand_index = min(95, 60 + change_pct)
    elif change_pct < -10:
        trend = "falling"
        demand_index = max(15, 40 + change_pct)
    else:
        trend = "stable"
        demand_index = 55.0

    # Lower arrivals often mean tighter supply -> higher effective demand
    if recent_avg < older_avg * 0.85:
        demand_index = min(100, demand_index + 10)

    confidence = min(0.9, 0.4 + len(historical_arrivals) * 0.03)

    explanation = (
        f"Demand for {crop} at {market} is {trend}. "
        f"Recent arrivals average {recent_avg:.1f} tons vs {older_avg:.1f} tons historically "
        f"({change_pct:+.1f}% change). Demand index: {demand_index:.0f}/100."
    )

    return DemandForecast(
        predicted_demand_index=round(demand_index, 1),
        confidence=round(confidence, 2),
        trend=trend,
        explanation=explanation,
    )
