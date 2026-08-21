"""Explainability: translate model internals into farmer-friendly factors.

Farmers see plain-language factors ("Price trend", "Demand", "Distance",
"Expected logistics cost", "Harvest timing") — never raw feature weights.
"""

from dataclasses import dataclass

from app.ai.net_realization import NetRealizationResult


@dataclass
class Factor:
    factor: str
    value: str
    impact: str  # positive | negative | neutral


def _trend_phrase(trend: str, trend_pct: float | None) -> str:
    if trend_pct is not None and abs(trend_pct) >= 1:
        direction = "rising" if trend_pct > 0 else "falling"
        return f"{direction} ({trend_pct:+.1f}% over 30 days)"
    return {"rising": "rising", "falling": "falling"}.get(trend, "stable")


def explain_factors(
    best: NetRealizationResult,
    demand_index: float,
    demand_trend: str,
    price_trend: str,
    price_trend_pct: float | None,
    harvest_date,
    window_start=None,
    window_end=None,
) -> list[Factor]:
    factors: list[Factor] = []

    # Price trend
    phrase = _trend_phrase(price_trend, price_trend_pct)
    impact = "positive" if price_trend == "rising" else "negative" if price_trend == "falling" else "neutral"
    factors.append(Factor("Price trend", f"Prices at {best.city or best.market_name} are {phrase}", impact))

    # Demand
    d_impact = "positive" if demand_index >= 60 else "negative" if demand_index < 40 else "neutral"
    factors.append(
        Factor("Demand", f"Demand index {demand_index:.0f}/100 ({demand_trend})", d_impact)
    )

    # Distance
    dist = best.distance_km
    d_txt = f"{dist:.0f} km to {best.city or best.market_name}"
    if dist < 50:
        factors.append(Factor("Distance", f"Very close — {d_txt}", "positive"))
    elif dist < 200:
        factors.append(Factor("Distance", f"Manageable — {d_txt}", "neutral"))
    else:
        factors.append(Factor("Distance", f"Long haul — {d_txt}", "negative"))

    # Expected logistics cost
    logi = best.logistics_cost_per_kg
    l_impact = "positive" if logi <= 0.5 else "negative" if logi > 2 else "neutral"
    factors.append(
        Factor("Expected logistics cost", f"₹{logi:.2f}/kg (₹{best.logistics_cost_total:.0f} total)", l_impact)
    )

    # Harvest timing
    if harvest_date is not None and window_start is not None:
        gap = (window_start.date() - harvest_date.date()).days
        if 0 <= gap <= 3:
            factors.append(Factor(
                "Harvest timing",
                f"Sell within {gap} day(s) of harvest to keep produce fresh",
                "positive",
            ))
        elif gap > 3:
            factors.append(Factor(
                "Harvest timing",
                f"Wait {gap} days after harvest for better prices (storage needed)",
                "neutral",
            ))
        else:
            factors.append(Factor("Harvest timing", "Sell as soon as possible after harvest", "neutral"))

    return factors


def factors_to_dicts(factors: list[Factor]) -> list[dict]:
    return [{"factor": f.factor, "value": f.value, "impact": f.impact} for f in factors]
