"""Regional market opportunity intelligence + What-If scenario simulator.

Pure decision-support math. Every output is an ESTIMATE built from available
market and logistics data — never a guaranteed profit claim.

Core identity enforced everywhere:
    gross_revenue   = effective_price × quantity
    transaction     = effective_price × platform_fee%
    net_realization = gross_revenue − logistics_cost − transaction_cost
"""

import math
from dataclasses import dataclass, field
from datetime import datetime

from app.ai.net_realization import estimate_logistics_cost_per_kg

QUALITY_GRADE_MULTIPLIERS: dict[str, float] = {"A": 1.0, "B": 0.9, "C": 0.8}
FRESHNESS_TIERS: tuple[tuple[int, float], ...] = ((14, 0.85), (7, 0.95), (0, 1.0))
B2B_PREMIUM_PER_KG = 1.5

DEFAULT_WEIGHTS = {
    "net_realization": 0.45,
    "demand": 0.20,
    "logistics": 0.15,
    "confidence": 0.10,
    "timing": 0.10,
}

RANKING_FORMULA = (
    "rank_score = w_net × minmax(net ₹/kg) + w_demand × (demand_index/100) "
    "+ w_logistics × (1 − minmax(logistics ₹/kg)) + w_confidence × confidence "
    "+ w_timing × timing. minmax scales each metric across the candidate markets "
    "(all equal → 1.0). timing = price-trend factor (rising 1.0 / stable 0.65 / "
    "falling 0.35) × reachability factor (≤100 km 1.0, ≤250 km 0.85, ≤500 km 0.65, "
    "else 0.45). Weights are farmer-configurable."
)

STALE_AFTER_DAYS = 10
DISCLAIMER = (
    "These values are estimates based on available market and logistics data. "
    "They are not guaranteed prices or profits."
)


def _require(condition: bool, message: str) -> None:
    if not condition:
        raise ValueError(message)


def quality_multiplier(quality_grade: str) -> float:
    return QUALITY_GRADE_MULTIPLIERS.get(quality_grade.strip().upper(), 1.0)


def freshness_multiplier(days_after_harvest: int) -> float:
    """Estimated price penalty for selling late — produce loses freshness value."""
    for min_days, mult in FRESHNESS_TIERS:
        if days_after_harvest >= min_days:
            return mult
    return 1.0


@dataclass
class Adjustment:
    label: str
    detail: str
    effect_per_kg: float

    def to_dict(self) -> dict:
        return {"label": self.label, "detail": self.detail, "effect_per_kg": round(self.effect_per_kg, 4)}


@dataclass
class ScenarioResult:
    quantity_kg: float
    quoted_price_per_kg: float
    effective_price_per_kg: float
    channel: str
    distance_km: float | None
    logistics_cost_per_kg: float
    logistics_cost_total: float
    platform_fee_percent: float
    gross_revenue_total: float
    transaction_cost_total: float
    net_realization_per_kg: float
    net_realization_total: float
    adjustments: list[Adjustment] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)

    def to_dict(self) -> dict:
        return {
            "quantity_kg": self.quantity_kg,
            "quoted_price_per_kg": self.quoted_price_per_kg,
            "effective_price_per_kg": round(self.effective_price_per_kg, 2),
            "channel": self.channel,
            "distance_km": self.distance_km,
            "logistics_cost_per_kg": self.logistics_cost_per_kg,
            "logistics_cost_total": self.logistics_cost_total,
            "platform_fee_percent": self.platform_fee_percent,
            "gross_revenue_total": self.gross_revenue_total,
            "transaction_cost_total": self.transaction_cost_total,
            "net_realization_per_kg": self.net_realization_per_kg,
            "net_realization_total": self.net_realization_total,
            "adjustments": [a.to_dict() for a in self.adjustments],
            "warnings": self.warnings,
        }


def resolve_effective_price(
    expected_price_per_kg: float,
    quality_grade: str,
    channel: str,
    days_after_harvest: int = 0,
) -> tuple[float, list[Adjustment]]:
    """Apply documented, visible adjustments: quality grade, freshness, B2B premium."""
    adjustments: list[Adjustment] = []
    price = expected_price_per_kg

    gm = quality_multiplier(quality_grade)
    if gm != 1.0:
        delta = price * gm - price
        adjustments.append(Adjustment(
            f"Quality grade {quality_grade.upper()}",
            f"Grade {quality_grade.upper()} typically realizes {int((gm - 1) * 100)}% vs Grade A",
            delta,
        ))
        price *= gm

    fm = freshness_multiplier(days_after_harvest)
    if fm != 1.0:
        pre = price
        price *= fm
        adjustments.append(Adjustment(
            "Freshness timing",
            f"Selling {days_after_harvest} day(s) after harvest reduces expected realization by {int((1 - fm) * 100)}%",
            price - pre,
        ))

    if channel == "b2b":
        adjustments.append(Adjustment(
            "B2B contract premium",
            f"Bulk contract adds about ₹{B2B_PREMIUM_PER_KG:.2f}/kg vs open-market sale",
            B2B_PREMIUM_PER_KG,
        ))
        price += B2B_PREMIUM_PER_KG

    return max(price, 0.0), adjustments


def simulate_scenario(
    quantity_kg: float,
    expected_price_per_kg: float,
    *,
    quality_grade: str = "A",
    channel: str = "b2c",
    distance_km: float | None = None,
    logistics_cost_per_kg: float | None = None,
    logistics_rate_per_km_per_kg: float | None = None,
    platform_fee_percent: float = 2.0,
    days_after_harvest: int = 0,
) -> ScenarioResult:
    """Single-source-of-truth what-if math. Raises ValueError on impossible inputs."""
    _require(isinstance(quantity_kg, (int, float)) and math.isfinite(quantity_kg) and quantity_kg > 0,
             "quantity_kg must be greater than 0")
    _require(isinstance(expected_price_per_kg, (int, float)) and math.isfinite(expected_price_per_kg) and expected_price_per_kg >= 0,
             "expected_price_per_kg must be 0 or more")
    _require(channel in ("b2c", "b2b"), "channel must be 'b2c' or 'b2b'")
    _require(0 <= platform_fee_percent <= 15, "platform_fee_percent must be between 0 and 15")

    if logistics_cost_per_kg is not None:
        _require(math.isfinite(logistics_cost_per_kg) and logistics_cost_per_kg >= 0,
                 "logistics_cost_per_kg must be 0 or more")
        logistics = round(logistics_cost_per_kg, 2)
    elif distance_km is not None:
        _require(math.isfinite(distance_km) and distance_km >= 0, "distance_km must be 0 or more")
        rate = logistics_rate_per_km_per_kg if logistics_rate_per_km_per_kg is not None else 0.002
        logistics = estimate_logistics_cost_per_kg(distance_km, quantity_kg, rate)
    else:
        logistics = 0.0

    if logistics_rate_per_km_per_kg is not None:
        _require(logistics_rate_per_km_per_kg > 0, "logistics_rate_per_km_per_kg must be greater than 0")

    warnings: list[str] = []
    if logistics == 0.0 and distance_km is None and logistics_cost_per_kg is None:
        warnings.append("No logistics cost provided — assuming farm-gate sale with no transport.")

    effective, adjustments = resolve_effective_price(
        expected_price_per_kg, quality_grade, channel, days_after_harvest,
    )

    gross = effective * quantity_kg
    fee = effective * (platform_fee_percent / 100)
    transaction = fee * quantity_kg
    logistics_total = logistics * quantity_kg
    net = gross - logistics_total - transaction
    net_per_kg = net / quantity_kg

    return ScenarioResult(
        quantity_kg=quantity_kg,
        quoted_price_per_kg=expected_price_per_kg,
        effective_price_per_kg=round(effective, 4),
        channel=channel,
        distance_km=distance_km,
        logistics_cost_per_kg=logistics,
        logistics_cost_total=round(logistics_total, 2),
        platform_fee_percent=platform_fee_percent,
        gross_revenue_total=round(gross, 2),
        transaction_cost_total=round(transaction, 2),
        net_realization_per_kg=round(net_per_kg, 2),
        net_realization_total=round(net, 2),
        adjustments=adjustments,
        warnings=warnings,
    )


def _minmax(values: list[float]) -> list[float]:
    if len(values) <= 1:
        return [1.0] * len(values)
    lo, hi = min(values), max(values)
    if hi - lo < 1e-12:
        return [1.0] * len(values)
    return [(v - lo) / (hi - lo) for v in values]


def _timing_factor(price_trend: str, distance_km: float) -> float:
    trend_factor = {"rising": 1.0, "stable": 0.65, "falling": 0.35}.get(price_trend, 0.65)
    if distance_km <= 100:
        reach = 1.0
    elif distance_km <= 250:
        reach = 0.85
    elif distance_km <= 500:
        reach = 0.65
    else:
        reach = 0.45
    return trend_factor * reach


TREND_FACTOR_FOR_TIMING = {"rising": 1.0, "stable": 0.65, "falling": 0.35}
REACHABILITY_TIERS = ((100, 1.0), (250, 0.85), (500, 0.65))


def market_risk(
    volatility_pct: float,
    demand_score: float,
    distance_km: float,
    data_stale: bool,
) -> tuple[float, str]:
    """Composite risk score in [0,1] plus low/medium/high label."""
    score = (
        0.40 * min(max(volatility_pct, 0) / 25.0, 1.0)
        + 0.25 * (1.0 - min(max(demand_score, 0), 100) / 100.0)
        + 0.20 * min(distance_km / 800.0, 1.0)
        + 0.15 * (1.0 if data_stale else 0.0)
    )
    score = round(min(max(score, 0.0), 1.0), 3)
    label = "low" if score < 0.34 else "medium" if score < 0.67 else "high"
    return score, label


def rank_markets(candidates: list[dict], weights: dict | None = None) -> list[dict]:
    """Transparent weighted ranking; mutates copies with rank_score/components.

    Required candidate keys: net_realization_per_kg, logistics_cost_per_kg,
    demand_score, confidence, price_trend, distance_km.
    `weights` (when provided) fully specifies the five weights — partial dicts
    zero out the remaining components. Total must be greater than 0.
    """
    if weights is not None:
        merged = {k: float(weights[k]) for k in DEFAULT_WEIGHTS if k in weights}
    else:
        merged = dict(DEFAULT_WEIGHTS)
    total_w = sum(merged.values())
    _require(total_w > 0, "At least one ranking weight must be greater than 0")
    normalized_weights = {k: v / total_w for k, v in merged.items()}

    nets = _minmax([c["net_realization_per_kg"] for c in candidates])
    inv_logi = [1.0 - v for v in _minmax([c["logistics_cost_per_kg"] for c in candidates])]

    ranked: list[dict] = []
    for i, c in enumerate(candidates):
        components = {
            "net_realization": round(nets[i], 4),
            "demand": round(min(max(c["demand_score"], 0) / 100.0, 1.0), 4),
            "logistics": round(inv_logi[i], 4),
            "confidence": round(min(max(c["confidence"], 0), 1.0), 4),
            "timing": round(_timing_factor(c["price_trend"], c["distance_km"]), 4),
        }
        score = sum(normalized_weights[k] * components[k] for k in normalized_weights)
        row = dict(c)
        row["rank_components"] = components
        row["rank_score"] = round(score, 4)
        ranked.append(row)

    ranked.sort(key=lambda r: (-r["rank_score"], -r["net_realization_per_kg"]))
    for pos, row in enumerate(ranked, start=1):
        row["rank"] = pos
    return ranked


def explain_opportunities(best: dict, runner_up: dict | None) -> str:
    """Plain-language narrative. Never claims guaranteed profit."""
    if runner_up is None:
        return (
            f"{best['city']} is the best available option with an expected price of "
            f"₹{best['expected_price_per_kg']}/kg and expected net realization of "
            f"₹{best['net_realization_per_kg']}/kg after logistics and fees. "
            + DISCLAIMER
        )

    parts: list[str] = []
    if best["expected_price_per_kg"] > runner_up["expected_price_per_kg"]:
        parts.append(
            f"{best['city']} has the highest expected selling price "
            f"(₹{best['expected_price_per_kg']}/kg vs ₹{runner_up['expected_price_per_kg']}/kg at {runner_up['city']})."
        )
    else:
        parts.append(
            f"{runner_up['city']} shows a higher expected selling price "
            f"(₹{runner_up['expected_price_per_kg']}/kg vs ₹{best['expected_price_per_kg']}/kg), "
            f"but its transport cost is also higher "
            f"(₹{runner_up['logistics_cost_per_kg']}/kg over {runner_up['distance_km']:.0f} km vs "
            f"₹{best['logistics_cost_per_kg']}/kg over {best['distance_km']:.0f} km)."
        )

    delta = best["net_realization_per_kg"] - runner_up["net_realization_per_kg"]
    if delta >= 0:
        parts.append(
            f"After logistics costs and platform fees are considered, {best['city']} still provides "
            f"the highest expected net realization (₹{best['net_realization_per_kg']}/kg, "
            f"about ₹{delta:.2f}/kg more than {runner_up['city']})."
        )
    else:
        parts.append(
            f"After logistics costs and fees, {runner_up['city']} edges ahead by about "
            f"₹{abs(delta):.2f}/kg — worth comparing before deciding."
        )

    parts.append(
        f"Expected demand index: {best['demand_score']:.0f}/100 ({best['price_trend']} price trend), "
        f"forecast confidence {(best['confidence'] * 100):.0f}%."
    )
    parts.append(DISCLAIMER)
    return " ".join(parts)


def staleness_factor(latest_date: datetime | None, reference: datetime) -> tuple[bool, int]:
    """Returns (is_stale, age_in_days)."""
    if latest_date is None:
        return True, 0
    age = (reference - latest_date).days
    return age > STALE_AFTER_DAYS, max(age, 0)


def price_volatility_pct(prices: list[float]) -> float:
    if len(prices) < 2:
        return 0.0
    mean = sum(prices) / len(prices)
    if mean <= 0:
        return 0.0
    variance = sum((p - mean) ** 2 for p in prices) / len(prices)
    return math.sqrt(variance) / mean * 100
