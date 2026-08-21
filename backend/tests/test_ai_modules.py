from datetime import datetime, timedelta

from app.ai.demand_forecast import forecast_demand
from app.ai.net_realization import calculate_net_realization, estimate_logistics_cost_per_kg
from app.ai.price_forecast import forecast_price, seasonal_factor
from app.ai.selling_window import recommend_selling_window
from app.ai.supply_aggregation import aggregate_supply


def test_logistics_cost_decreases_with_bulk():
    small = estimate_logistics_cost_per_kg(100, 100)
    large = estimate_logistics_cost_per_kg(100, 5000)
    assert large < small


def test_net_realization_prefers_lower_logistics():
    markets = [
        {"name": "Market A", "latitude": 12.30, "longitude": 76.64, "expected_price_per_kg": 22},
        {"name": "Market B", "latitude": 17.38, "longitude": 78.48, "expected_price_per_kg": 28},
    ]
    results = calculate_net_realization("Tomato", 1500, 12.2958, 76.6394, markets)
    assert len(results) == 2
    assert results[0].net_realization_per_kg >= results[1].net_realization_per_kg


def test_higher_gross_price_can_lose_on_net():
    """A far market with a higher price must lose when logistics eat the gain."""
    near = {"name": "Near Mandi", "city": "Mysuru", "latitude": 12.3086, "longitude": 76.6539, "expected_price_per_kg": 22.0}
    far = {"name": "Far Market", "city": "Delhi", "latitude": 28.6139, "longitude": 77.2090, "expected_price_per_kg": 24.0}
    results = calculate_net_realization("Tomato", 1500, 12.2958, 76.6394, [near, far])
    by_name = {r.market_name: r for r in results}
    assert by_name["Far Market"].expected_price_per_kg > by_name["Near Mandi"].expected_price_per_kg
    assert by_name["Near Mandi"].net_realization_per_kg > by_name["Far Market"].net_realization_per_kg
    assert results[0].market_name == "Near Mandi"


def test_market_ranking_sorted_by_net_desc():
    markets = [
        {"name": f"M{i}", "city": f"C{i}", "latitude": 12.0 + i * 0.5, "longitude": 76.0 + i * 0.3, "expected_price_per_kg": 20 + (i % 4) * 2}
        for i in range(6)
    ]
    results = calculate_net_realization("Onion", 800, 12.2958, 76.6394, markets)
    nets = [r.net_realization_per_kg for r in results]
    assert nets == sorted(nets, reverse=True)


def test_gross_minus_costs_equals_net_total():
    market = {"name": "M", "city": "C", "latitude": 13.0, "longitude": 77.0, "expected_price_per_kg": 24.0}
    qty = 1200
    result = calculate_net_realization("Tomato", qty, 12.2958, 76.6394, [market])[0]
    expected_net_total = round(
        result.gross_realization_total - result.logistics_cost_total - result.transaction_cost_total, 2
    )
    assert abs(result.net_realization_total - expected_net_total) < 0.05
    assert result.gross_realization_total == round(24.0 * qty, 2)


def test_logistics_cost_scales_with_distance():
    near = estimate_logistics_cost_per_kg(10, 1000)
    far = estimate_logistics_cost_per_kg(600, 1000)
    assert far > near * 2


def test_aggregation_meets_requirement():
    listings = [
        {"id": 1, "farmer_id": 1, "farmer_name": "A", "quantity_kg": 1500, "quality_grade": "A",
         "location_name": "Mysuru", "latitude": 12.30, "longitude": 76.65, "price_per_kg": 23},
        {"id": 2, "farmer_id": 2, "farmer_name": "B", "quantity_kg": 2000, "quality_grade": "A",
         "location_name": "Hunsur", "latitude": 12.31, "longitude": 76.29, "price_per_kg": 22},
        {"id": 3, "farmer_id": 3, "farmer_name": "C", "quantity_kg": 1500, "quality_grade": "A",
         "location_name": "KR Nagar", "latitude": 12.42, "longitude": 76.38, "price_per_kg": 23},
    ]
    plan = aggregate_supply(5000, "A", 12.2958, 76.6394, listings)
    assert plan is not None
    assert plan.total_quantity_kg >= 5000
    assert len(plan.items) >= 3


def test_aggregation_returns_none_when_no_candidates():
    plan = aggregate_supply(1000, "B", 12.2958, 76.6394, [])
    assert plan is None


def test_selling_window_prefers_high_score_day_and_lists_candidates():
    harvest = datetime(2026, 9, 1)
    days = [
        (harvest + timedelta(days=i), 20.0 + i, 60.0)
        for i in range(8)
    ]
    window = recommend_selling_window(harvest, days, "Tomato", "Mysuru")
    assert window.window_start >= harvest
    assert len(window.candidates) == 3
    assert window.candidates[0]["score"] >= window.candidates[1]["score"] >= window.candidates[2]["score"]
    assert window.expected_price_per_kg > 0


def test_price_forecast_empty_history_uses_default():
    pf = forecast_price([], "Tomato", "Mysuru", "A", datetime.utcnow())
    assert pf.expected_price_per_kg == 25.0
    assert pf.confidence <= 0.25


def test_seasonal_adjustment_changes_projection():
    summer = datetime(2026, 3, 15)
    monsoon = datetime(2026, 7, 15)
    hist = [(datetime(2026, 2, d), 24.0) for d in range(1, 11)]
    pf_summer = forecast_price(hist, "tomato", "Mysuru", "A", summer)
    pf_monsoon = forecast_price(hist, "tomato", "Mysuru", "A", monsoon)
    assert seasonal_factor("tomato", summer) > seasonal_factor("tomato", monsoon)
    assert pf_summer.expected_price_per_kg > pf_monsoon.expected_price_per_kg


def test_demand_forecast_defaults_without_history():
    df = forecast_demand([], [], "Tomato", "Mysuru", datetime.utcnow())
    assert df.predicted_demand_index == 50.0
