"""AI module: Buyer matching."""

import math
from dataclasses import dataclass
from datetime import datetime


@dataclass
class BuyerMatch:
    buyer_id: int
    buyer_name: str
    buyer_type: str
    match_score: float
    quantity_kg: float
    max_price_per_kg: float | None
    delivery_deadline: datetime
    distance_km: float
    explanation: str


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def match_buyers(
    crop: str,
    quantity_kg: float,
    quality: str,
    harvest_date: datetime,
    farmer_lat: float,
    farmer_lon: float,
    buyer_requirements: list[dict],
) -> list[BuyerMatch]:
    """Rank buyer requirements against farmer supply."""
    matches: list[BuyerMatch] = []

    for req in buyer_requirements:
        if req["crop_name"].lower() != crop.lower():
            continue

        score = 0.0
        reasons: list[str] = []

        # Crop match (already filtered)
        score += 20
        reasons.append("crop match")

        # Quantity fit
        req_qty = req["quantity_kg"]
        if quantity_kg >= req_qty:
            score += 25
            reasons.append("can fulfill entire requirement")
        elif quantity_kg >= req_qty * 0.3:
            score += 15
            reasons.append("partial fulfillment possible for aggregation")
        else:
            score += 5
            reasons.append("small contribution to bulk order")

        # Quality (numeric grade ranking so worse grades can never be credited)
        _rank = {"A": 4, "B": 3, "C": 2, "D": 1, "E": 0, "F": 0}
        want_rank = _rank.get((req.get("quality_grade") or "A").strip().upper(), 0)
        have_rank = _rank.get((quality or "A").strip().upper(), 0)
        if want_rank == have_rank:
            score += 15
            reasons.append("quality grade match")
        elif have_rank > want_rank:
            score += 10
            reasons.append("quality meets or exceeds requirement")

        # Harvest vs deadline
        deadline = req["delivery_deadline"]
        if isinstance(deadline, str):
            deadline = datetime.fromisoformat(deadline.replace("Z", ""))
        days_buffer = (deadline - harvest_date).days
        if days_buffer >= 2:
            score += 20
            reasons.append(f"{days_buffer} days before deadline")
        elif days_buffer >= 0:
            score += 10
            reasons.append("tight but feasible timeline")
        else:
            score += 0
            reasons.append("harvest after deadline")

        # Distance
        dist = haversine_km(
            farmer_lat, farmer_lon,
            req.get("latitude", farmer_lat),
            req.get("longitude", farmer_lon),
        )
        if dist < 50:
            score += 15
            reasons.append(f"nearby ({dist:.0f} km)")
        elif dist < 150:
            score += 10
            reasons.append(f"moderate distance ({dist:.0f} km)")
        else:
            score += 5
            reasons.append(f"far ({dist:.0f} km)")

        # Price
        max_price = req.get("max_price_per_kg")
        farmer_price = req.get("farmer_asking_price", 0)
        if max_price and farmer_price and farmer_price <= max_price:
            score += 10
            reasons.append("within buyer budget")

        # Reliability
        reliability = req.get("buyer_reliability", 0.8)
        score *= 0.7 + 0.3 * reliability

        matches.append(
            BuyerMatch(
                buyer_id=req["buyer_id"],
                buyer_name=req["buyer_name"],
                buyer_type=req.get("buyer_type", "b2b"),
                match_score=round(min(score, 100), 1),
                quantity_kg=req_qty,
                max_price_per_kg=max_price,
                delivery_deadline=deadline,
                distance_km=round(dist, 1),
                explanation=f"Match score {score:.0f}/100: {', '.join(reasons)}.",
            )
        )

    return sorted(matches, key=lambda m: m.match_score, reverse=True)
