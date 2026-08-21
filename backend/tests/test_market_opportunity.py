"""Tests for regional market opportunity intelligence + what-if simulator.

Covers the required decision cases:
- highest price == highest net realization
- highest price != highest net realization
- farmer location changes the recommendation
- quantity changes logistics economics
- missing data triggers a fallback
plus input validation and the transparent ranking formula.
"""

from datetime import datetime, timedelta

import pytest

from app.ai.buyer_matching import haversine_km
from app.ai.market_opportunity import (
    B2B_PREMIUM_PER_KG,
    DISCLAIMER,
    explain_opportunities,
    freshness_multiplier,
    market_risk,
    price_volatility_pct,
    quality_multiplier,
    rank_markets,
    resolve_effective_price,
    simulate_scenario,
    staleness_factor,
)
from app.ai.net_realization import estimate_logistics_cost_per_kg


def _candidate(name, city, price, distance_km, quantity=1500, demand=60, conf=0.8, trend="stable", logistics_override=None):
    logistics = logistics_override if logistics_override is not None else estimate_logistics_cost_per_kg(distance_km, quantity)
    net = price - logistics - price * 0.02
    return {
        "market_name": f"{name} APMC",
        "city": city,
        "expected_price_per_kg": price,
        "price_trend": trend,
        "distance_km": distance_km,
        "logistics_cost_per_kg": logistics,
        "logistics_cost_total": round(logistics * quantity, 2),
        "gross_revenue_total": round(price * quantity, 2),
        "transaction_cost_total": round(price * 0.02 * quantity, 2),
        "net_realization_per_kg": round(net, 2),
        "net_realization_total": round(net * quantity, 2),
        "demand_score": demand,
        "confidence": conf,
        "risk_score": 0.3,
        "risk_label": "medium",
        "data_stale": False,
    }


def _candidates_from_locations(farmer_lat, farmer_lon, markets, quantity=1500):
    out = []
    for name, city, lat, lon, price in markets:
        dist = haversine_km(farmer_lat, farmer_lon, lat, lon)
        out.append(_candidate(name, city, price, dist, quantity=quantity))
    return out


class TestScenarioMath:
    def test_net_identity_gross_minus_costs(self):
        r = simulate_scenario(1500, 25.0, distance_km=80, platform_fee_percent=2.0)
        assert r.gross_revenue_total - r.logistics_cost_total - r.transaction_cost_total == pytest.approx(r.net_realization_total, abs=0.05)
        assert r.net_realization_per_kg * 1500 == pytest.approx(r.net_realization_total, abs=0.5)

    def test_option_a_b2c_example(self):
        r = simulate_scenario(1500, 25.0, channel="b2c", logistics_cost_per_kg=0.0, platform_fee_percent=2.0)
        assert r.gross_revenue_total == 37500.0
        assert r.transaction_cost_total == 750.0
        assert r.logistics_cost_total == 0.0
        assert r.net_realization_total == 36750.0

    def test_option_b_b2b_example_with_premium(self):
        r = simulate_scenario(1500, 27.0, channel="b2b", logistics_cost_per_kg=3.0, platform_fee_percent=2.0)
        effective = (27.0 + B2B_PREMIUM_PER_KG) * 1500
        assert r.effective_price_per_kg == pytest.approx(28.5)
        assert r.gross_revenue_total == pytest.approx(effective)
        assert r.transaction_cost_total == pytest.approx(effective * 0.02)
        assert r.logistics_cost_total == 4500.0
        assert r.net_realization_total == pytest.approx(effective * 0.98 - 4500)

    def test_quality_grade_multipliers(self):
        assert quality_multiplier("A") == 1.0
        assert quality_multiplier("B") == 0.9
        assert quality_multiplier("c") == 0.8
        assert quality_multiplier("X") == 1.0  # unknown grade never silently distorts
        eff_b, adj = resolve_effective_price(20.0, "B", "b2c")
        assert eff_b == pytest.approx(18.0)
        assert any(a.label.startswith("Quality grade") for a in adj)

    def test_freshness_tiers(self):
        assert freshness_multiplier(0) == 1.0
        assert freshness_multiplier(6) == 1.0
        assert freshness_multiplier(7) == 0.95
        assert freshness_multiplier(13) == 0.95
        assert freshness_multiplier(14) == 0.85
        assert freshness_multiplier(40) == 0.85

    def test_later_sale_never_improves_net(self):
        base_price = 24.0
        nets = []
        for days in (0, 7, 14, 21):
            eff, _ = resolve_effective_price(base_price, "A", "b2c", days_after_harvest=days)
            nets.append(eff)
        assert nets == sorted(nets, reverse=True)

    @pytest.mark.parametrize(
        "kwargs",
        [
            {"quantity_kg": 0},
            {"quantity_kg": -5},
            {"quantity_kg": 100, "expected_price_per_kg": -1},
            {"quantity_kg": 100, "platform_fee_percent": -1},
            {"quantity_kg": 100, "platform_fee_percent": 20},
            {"quantity_kg": 100, "channel": "retail"},
            {"quantity_kg": 100, "distance_km": -3},
            {"quantity_kg": 100, "logistics_cost_per_kg": -0.5},
            {"quantity_kg": 100, "logistics_rate_per_km_per_kg": 0},
        ],
    )
    def test_impossible_values_rejected(self, kwargs):
        params = {"quantity_kg": 100, "expected_price_per_kg": 10}
        params.update(kwargs)
        if "quantity_kg" not in kwargs:
            params.setdefault("quantity_kg", 100)
        with pytest.raises(ValueError):
            simulate_scenario(**params)


class TestRankingCases:
    def test_highest_price_is_highest_net_when_costs_equal(self):
        near = [("_", "Mysuru", 12.3086, 76.6539, 24.0), ("_", "Mysuru2", 12.3086, 76.6539, 27.0)]
        cands = _candidates_from_locations(12.2958, 76.6394, near)
        ranked = rank_markets(cands)
        assert ranked[0]["expected_price_per_kg"] == 27.0
        assert ranked[0]["net_realization_per_kg"] >= ranked[1]["net_realization_per_kg"]

    def test_highest_price_loses_on_net_when_far(self):
        # Spec example economics: nearby B2C at ₹25 with cheap transport vs a
        # distant market paying ₹27 but ₹3/kg logistics — net favours nearby.
        near = _candidate("Near", "Mysuru", 25.0, 15, logistics_override=0.5)
        far = _candidate("Far", "Hyderabad", 27.0, 500, logistics_override=3.0)
        ranked = rank_markets([near, far])
        by_net = sorted(ranked, key=lambda c: c["net_realization_per_kg"], reverse=True)
        assert by_net[0]["city"] == "Mysuru"
        assert by_net[0]["expected_price_per_kg"] < by_net[1]["expected_price_per_kg"]
        assert ranked[0]["city"] == "Mysuru"

    def test_farmer_location_flips_recommendation(self):
        markets = [
            ("A", "MarketA", 13.0, 77.0, 23.0),
            ("B", "MarketB", 12.2, 76.3, 23.0),
        ]
        near_a = rank_markets(_candidates_from_locations(13.0, 76.9, markets))
        near_b = rank_markets(_candidates_from_locations(12.2, 76.35, markets))
        assert near_a[0]["city"] == "MarketA"
        assert near_b[0]["city"] == "MarketB"

    def test_quantity_changes_logistics_economics_and_ranking(self):
        # Bulk discounts shrink per-kg transport (existing bulk_factor contract).
        assert estimate_logistics_cost_per_kg(300, 10000) < estimate_logistics_cost_per_kg(300, 500)

        # Small lots: far high-price market loses to nearby low-cost option.
        small_near = _candidate("Near", "NearTown", 22.0, 20, quantity=500, logistics_override=0.8)
        small_far = _candidate("Far", "FarTown", 23.5, 300, quantity=500, logistics_override=3.5)
        small = rank_markets([dict(small_near), dict(small_far)])
        assert small[0]["city"] == "NearTown"

        # Bulk: per-kg logistics drop and the far market now wins on net.
        bulk_far = _candidate("Far", "FarTown", 23.5, 300, quantity=10000, logistics_override=1.1)
        bulk_near = _candidate("Near", "NearTown", 22.0, 20, quantity=10000, logistics_override=0.4)
        bulk = rank_markets([bulk_near, bulk_far])
        assert bulk[0]["city"] == "FarTown"
        assert bulk[0]["net_realization_per_kg"] >= bulk[1]["net_realization_per_kg"]
        assert bulk_far["logistics_cost_per_kg"] < small_far["logistics_cost_per_kg"]

    def test_weights_change_ranking_without_hiding_formula(self):
        cheap_close = _candidate("A", "TownA", 22.0, 30, demand=55, conf=0.9)          # higher net
        dear_demand = _candidate("B", "TownB", 22.4, 400, demand=90, conf=0.9)         # lower net, hotter demand
        assert dear_demand["net_realization_per_kg"] < cheap_close["net_realization_per_kg"]

        net_first = rank_markets([dict(cheap_close), dict(dear_demand)], {"net_realization": 1.0})
        demand_first = rank_markets(
            [dict(cheap_close), dict(dear_demand)],
            {"demand": 1.0, "net_realization": 0.1},
        )
        assert net_first[0]["city"] == "TownA"
        assert demand_first[0]["city"] == "TownB"
        for row in net_first + demand_first:
            assert set(row["rank_components"]) == {
                "net_realization", "demand", "logistics", "confidence", "timing",
            }

    def test_zero_total_weights_rejected(self):
        with pytest.raises(ValueError):
            rank_markets([_candidate("A", "A", 20, 10)], {"net_realization": 0, "demand": 0})


class TestFallbacksAndRisk:
    def test_missing_history_is_stale_by_default(self):
        stale, age = staleness_factor(None, datetime.utcnow())
        assert stale is True

    def test_fresh_data_not_stale(self):
        stale, _ = staleness_factor(datetime.utcnow() - timedelta(days=2), datetime.utcnow())
        assert stale is False

    def test_old_data_stale(self):
        stale, age = staleness_factor(datetime.utcnow() - timedelta(days=30), datetime.utcnow())
        assert stale is True and age >= 30

    def test_risk_monotonic_in_volatility_and_staleness(self):
        base = market_risk(volatility_pct=5, demand_score=70, distance_km=50, data_stale=False)
        volatile = market_risk(volatility_pct=30, demand_score=70, distance_km=50, data_stale=False)
        stale = market_risk(volatility_pct=5, demand_score=70, distance_km=50, data_stale=True)
        assert volatile[0] > base[0]
        assert stale[0] > base[0]
        assert base[1] == "low"
        assert volatile[1] in ("medium", "high")

    def test_volatility_zero_for_short_series(self):
        assert price_volatility_pct([]) == 0.0
        assert price_volatility_pct([25.0]) == 0.0

    def test_explanation_covers_tradeoff_and_disclaimer(self):
        best = _candidate("H", "Hyderabad", 28.0, 500)
        runner = _candidate("M", "Mysuru", 25.0, 15)
        text = explain_opportunities(best, runner)
        assert "Hyderabad" in text and "Mysuru" in text
        assert DISCLAIMER.split(".")[0] in text
        assert "guaranteed" in text.lower()

    def test_explanation_agreement_case(self):
        best = _candidate("H", "Hyderabad", 28.0, 400)
        runner = _candidate("M", "Mysuru", 25.0, 200)
        text = explain_opportunities(best, runner)
        assert "highest expected selling price" in text


class TestSimulateEndpointMath:
    pass  # covered in TestMarketOpportunitiesAPI below (needs client fixture)


from tests.conftest import login as _login  # noqa: E402


class TestMarketOpportunitiesAPI:
    HARVEST = (datetime.utcnow() + timedelta(days=5)).isoformat()

    def _payload(self, **over):
        base = {
            "crop_name": "Tomato",
            "quantity_kg": 1500,
            "quality_grade": "A",
            "latitude": 12.2958,
            "longitude": 76.6394,
            "location_name": "Mysuru",
            "expected_harvest_date": self.HARVEST,
        }
        base.update(over)
        return base

    def _post(self, client, token, payload):
        return client.post(
            "/api/v1/recommendations/market-opportunities",
            json=payload,
            headers={"Authorization": f"Bearer {token}"},
        )

    def test_contract_and_consistency(self, client, farmer_token):
        res = self._post(client, farmer_token, self._payload())
        assert res.status_code == 200, res.text
        data = res.json()
        assert data["status"] == "ok"
        for key in (
            "recommended_market", "alternatives", "comparison", "weights_used",
            "formula", "explanation", "excluded_markets", "recommended_channel",
            "selling_window", "models_used", "disclaimer",
        ):
            assert key in data, f"missing {key}"
        assert len(data["comparison"]) >= 3
        assert data["recommended_market"]["rank"] == 1

        scores = [m["rank_score"] for m in data["comparison"]]
        assert scores == sorted(scores, reverse=True)

        for m in data["comparison"]:
            identity = m["gross_revenue_total"] - m["logistics_cost_total"] - m["transaction_cost_total"]
            assert identity == pytest.approx(m["net_realization_total"], abs=0.05)
            assert isinstance(m["latitude"], float) and isinstance(m["longitude"], float)
            assert 0 <= m["confidence"] <= 0.95
            assert m["risk_label"] in ("low", "medium", "high")
            assert sum(m["rank_components"].values()) >= 0

        assert abs(sum(data["weights_used"].values()) - 1.0) < 0.01
        assert "rank_score" in data["formula"]
        assert data["recommended_market"]["net_realization_per_kg"] == data["comparison"][0]["net_realization_per_kg"]

    def test_custom_weights_echoed(self, client, farmer_token):
        res = self._post(client, farmer_token, self._payload(ranking_weights={
            "net_realization": 0.6, "demand": 0.1, "logistics": 0.2, "confidence": 0.05, "timing": 0.05,
        }))
        assert res.status_code == 200
        w = res.json()["weights_used"]
        assert abs(w["net_realization"] - 0.6) < 0.01
        assert abs(sum(w.values()) - 1.0) < 0.01

    def test_validation_rejects_impossible_inputs(self, client, farmer_token):
        assert self._post(client, farmer_token, self._payload(quantity_kg=0)).status_code == 422
        assert self._post(client, farmer_token, self._payload(latitude=250)).status_code == 422
        assert self._post(client, farmer_token, self._payload(longitude=-999)).status_code == 422
        assert self._post(
            client, farmer_token, self._payload(ranking_weights={
                "net_realization": 0, "demand": 0, "logistics": 0, "confidence": 0, "timing": 0,
            })
        ).status_code == 422

    def test_requires_auth(self, client):
        res = client.post("/api/v1/recommendations/market-opportunities", json=self._payload())
        assert res.status_code in (401, 403)

    def test_unknown_crop_falls_back_to_default_estimates(self, client, farmer_token):
        res = self._post(client, farmer_token, self._payload(crop_name="Dragonfruit"))
        assert res.status_code == 200
        data = res.json()
        assert data["status"] == "ok"
        assert data["recommended_market"] is not None
        assert all(m["default_estimate"] for m in data["comparison"])
        assert all(m["confidence"] <= 0.3 for m in data["comparison"])
        assert any("No recent price history" in r for m in data["comparison"] for r in m["reasons"])

    def test_simulate_matches_reference_math(self, client, farmer_token):
        res = client.post("/api/v1/recommendations/simulate", json={
            "quantity_kg": 1500,
            "expected_price_per_kg": 27.0,
            "channel": "b2b",
            "logistics_cost_per_kg": 3.0,
        }, headers={"Authorization": f"Bearer {farmer_token}"})
        assert res.status_code == 200, res.text
        s = res.json()["scenario"]
        effective = (27.0 + B2B_PREMIUM_PER_KG) * 1500
        assert s["gross_revenue_total"] == pytest.approx(round(effective, 2))
        assert s["logistics_cost_total"] == 4500.0
        assert s["net_realization_total"] == pytest.approx(round(effective * 0.98 - 4500, 2))

    def test_simulate_freshness_penalty_applied(self, client, farmer_token):
        harvest = datetime.utcnow()
        soon = client.post("/api/v1/recommendations/simulate", json={
            "quantity_kg": 1000, "expected_price_per_kg": 20.0,
            "sale_date": (harvest + timedelta(days=1)).isoformat(),
            "expected_harvest_date": harvest.isoformat(), "crop_name": "Tomato",
        }, headers={"Authorization": f"Bearer {farmer_token}"})
        late = client.post("/api/v1/recommendations/simulate", json={
            "quantity_kg": 1000, "expected_price_per_kg": 20.0,
            "sale_date": (harvest + timedelta(days=10)).isoformat(),
            "expected_harvest_date": harvest.isoformat(), "crop_name": "Tomato",
        }, headers={"Authorization": f"Bearer {farmer_token}"})
        assert soon.status_code == late.status_code == 200
        s_soon = soon.json()["scenario"]["effective_price_per_kg"]
        s_late = late.json()["scenario"]["effective_price_per_kg"]
        assert s_late == pytest.approx(s_soon * 0.95, rel=0.001)
        assert late.json()["seasonality_note"] is None or isinstance(late.json()["seasonality_note"], str)

    def test_simulate_rejects_bad_input(self, client, farmer_token):
        res = client.post("/api/v1/recommendations/simulate", json={
            "quantity_kg": 0, "expected_price_per_kg": 10,
        }, headers={"Authorization": f"Bearer {farmer_token}"})
        assert res.status_code == 422
