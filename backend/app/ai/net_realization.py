"""AI module: Net realization engine."""

from dataclasses import dataclass

from app.ai.buyer_matching import haversine_km


@dataclass
class NetRealizationResult:
    market_name: str
    city: str = ""
    district: str | None = None
    state: str | None = None
    expected_price_per_kg: float = 0.0
    logistics_cost_per_kg: float = 0.0
    logistics_cost_total: float = 0.0
    platform_cost_per_kg: float = 0.0
    transaction_cost_total: float = 0.0
    gross_realization_total: float = 0.0
    net_realization_per_kg: float = 0.0
    net_realization_total: float = 0.0
    distance_km: float = 0.0
    demand_score: float = 50.0
    price_trend: str = "stable"
    explanation: str = ""


def estimate_logistics_cost_per_kg(
    distance_km: float,
    quantity_kg: float,
    cost_per_km_per_kg: float = 0.002,
) -> float:
    """Scale logistics cost: base + distance factor, with economies on bulk."""
    bulk_factor = max(0.5, min(1.0, 1000 / max(quantity_kg, 1)))
    base = 0.5 * bulk_factor
    distance_component = distance_km * cost_per_km_per_kg * bulk_factor
    return round(base + distance_component, 2)


def calculate_net_realization(
    crop: str,
    quantity_kg: float,
    farmer_lat: float,
    farmer_lon: float,
    market_options: list[dict],
    platform_fee_percent: float = 2.0,
) -> list[NetRealizationResult]:
    """
    Compare markets by expected net realization.
    Each market option: name, lat, lon, expected_price_per_kg
    """
    results: list[NetRealizationResult] = []

    for market in market_options:
        dist = haversine_km(
            farmer_lat, farmer_lon,
            market["latitude"], market["longitude"],
        )
        price = market["expected_price_per_kg"]
        logistics = estimate_logistics_cost_per_kg(dist, quantity_kg)
        platform = price * (platform_fee_percent / 100)
        net = price - logistics - platform
        gross_total = price * quantity_kg
        logistics_total = round(logistics * quantity_kg, 2)
        transaction_total = round(platform * quantity_kg, 2)

        results.append(
            NetRealizationResult(
                market_name=market["name"],
                city=market.get("city", ""),
                district=market.get("district"),
                state=market.get("state"),
                expected_price_per_kg=round(price, 2),
                logistics_cost_per_kg=logistics,
                logistics_cost_total=logistics_total,
                platform_cost_per_kg=round(platform, 2),
                transaction_cost_total=transaction_total,
                gross_realization_total=round(gross_total, 2),
                net_realization_per_kg=round(net, 2),
                net_realization_total=round(net * quantity_kg, 2),
                distance_km=round(dist, 1),
                demand_score=market.get("demand_index", 50.0),
                price_trend=market.get("price_trend", "stable"),
                explanation=(
                    f"{market['name']}: expected ₹{price:.2f}/kg, "
                    f"logistics ₹{logistics:.2f}/kg ({dist:.0f} km), "
                    f"platform fee ₹{platform:.2f}/kg → net ₹{net:.2f}/kg."
                ),
            )
        )

    return sorted(results, key=lambda r: r.net_realization_per_kg, reverse=True)
