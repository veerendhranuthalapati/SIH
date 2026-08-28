"""AI module: Supply aggregation for B2B orders."""

from dataclasses import dataclass

from app.ai.buyer_matching import haversine_km


@dataclass
class AggregationCandidate:
    listing_id: int
    farmer_id: int
    farmer_name: str
    quantity_kg: float
    quality_grade: str
    location_name: str
    latitude: float
    longitude: float
    distance_km: float
    price_per_kg: float
    available_quantity_kg: float = 0.0


@dataclass
class AggregationPlan:
    items: list[AggregationCandidate]
    total_quantity_kg: float
    avg_price_per_kg: float
    total_logistics_estimate: float
    fulfillment_pct: float
    explanation: str


def aggregate_supply(
    required_quantity_kg: float,
    quality_grade: str,
    target_lat: float,
    target_lon: float,
    listings: list[dict],
    max_radius_km: float = 200,
) -> AggregationPlan | None:
    """
    Greedy aggregation over ONLY the currently-available stock.

    Each selected listing contributes at most its `available_quantity_kg`
    (total declared minus already-reserved). Partial allocation is supported:
    a single listing may be committed less than its full available quantity,
    so the plan can never overshoot what is actually sellable.
    """
    candidates: list[AggregationCandidate] = []

    for listing in listings:
        if listing["quality_grade"] != quality_grade:
            continue
        # Prefer the explicitly-passed available stock (procurement endpoint);
        # fall back to the listing total for plain planners that don't track
        # reservations yet.
        available = listing.get("available_quantity_kg")
        if available is None:
            available = listing["quantity_kg"]
        available = float(available or 0.0)
        if available <= 0:
            continue
        dist = haversine_km(
            target_lat, target_lon,
            listing["latitude"], listing["longitude"],
        )
        if dist > max_radius_km:
            continue
        candidates.append(
            AggregationCandidate(
                listing_id=listing["id"],
                farmer_id=listing["farmer_id"],
                farmer_name=listing["farmer_name"],
                quantity_kg=available,
                available_quantity_kg=float(available),
                quality_grade=listing["quality_grade"],
                location_name=listing["location_name"],
                latitude=listing["latitude"],
                longitude=listing["longitude"],
                distance_km=round(dist, 1),
                price_per_kg=listing.get("price_per_kg") or 25.0,
            )
        )

    # Sort by distance then price
    candidates.sort(key=lambda c: (c.distance_km, c.price_per_kg))

    selected: list[AggregationCandidate] = []
    accumulated = 0.0
    remaining = required_quantity_kg

    for c in candidates:
        if accumulated >= required_quantity_kg:
            break
        take = min(c.quantity_kg, remaining)
        c.quantity_kg = round(take, 2)
        selected.append(c)
        accumulated += take
        remaining -= take

    if not selected:
        return None

    total_qty = sum(s.quantity_kg for s in selected)
    # Protect against division by zero if everything allocated is 0 (should not happen).
    safe_total = total_qty if total_qty > 0 else 1.0
    avg_price = sum(s.quantity_kg * s.price_per_kg for s in selected) / safe_total
    logistics = sum(s.distance_km * 0.5 * (s.quantity_kg / 1000) for s in selected)
    fulfillment = min(100, accumulated / required_quantity_kg * 100)

    farmer_summary = ", ".join(
        f"{s.farmer_name}: {s.quantity_kg:.0f} kg" for s in selected
    )

    explanation = (
        f"Aggregated {len(selected)} farmers totaling {accumulated:.0f} kg "
        f"({fulfillment:.0f}% of {required_quantity_kg:.0f} kg requirement). "
        f"Farmers: {farmer_summary}. "
        f"Avg price ₹{avg_price:.2f}/kg, est. logistics ₹{logistics:.2f}."
    )

    return AggregationPlan(
        items=selected,
        total_quantity_kg=round(accumulated, 2),
        avg_price_per_kg=round(avg_price, 2),
        total_logistics_estimate=round(logistics, 2),
        fulfillment_pct=round(fulfillment, 1),
        explanation=explanation,
    )
