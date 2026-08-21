"""Tests for the OR-Tools logistics engine (route planning MVP, no live GPS)."""

from datetime import datetime, timedelta

import pytest

from app.ai.logistics_optimization import PickupLocation, optimize_pickup_route

DEPOT = (12.9716, 77.5946, "Bengaluru Hub")
DEST = (12.9141, 74.8560, "Mangalore Processor")


def _pickup(i, lat, lon, qty):
    return PickupLocation(id=i, name=f"Farm {i}", latitude=lat, longitude=lon, quantity_kg=qty)


class TestSingleFarmer:
    def test_single_pickup_planned(self):
        plan = optimize_pickup_route(DEPOT, [_pickup(1, 12.2958, 76.6394, 1500)], DEST)
        assert plan.vehicles_used == 1
        pickups = [s for s in plan.ordered_stops if s["type"] == "pickup"]
        assert len(pickups) == 1
        assert plan.total_distance_km > 0
        assert plan.routes[0].utilization_pct == pytest.approx(30.0)
        assert plan.routes[0].estimated_delivery_time is not None


class TestMultipleFarmers:
    def test_all_pickups_visited(self):
        pickups = [
            _pickup(1, 12.2958, 76.6394, 1000),   # Mysuru
            _pickup(2, 13.3409, 77.1010, 1200),   # Mandya-ish
            _pickup(3, 13.9299, 75.5681, 800),    # Chikkamagaluru-ish
        ]
        plan = optimize_pickup_route(DEPOT, pickups, DEST)
        visited = {s["id"] for s in plan.ordered_stops if s["type"] == "pickup"}
        assert visited == {1, 2, 3}
        seqs = [s["sequence"] for s in plan.ordered_stops]
        assert seqs == sorted(seqs)
        assert plan.ordered_stops[0]["type"] == "depot"
        assert plan.ordered_stops[-1]["type"] == "destination"


class TestCapacityExceeded:
    def test_splits_into_multiple_vehicles(self):
        pickups = [
            _pickup(1, 12.2958, 76.6394, 3000),
            _pickup(2, 13.3409, 77.1010, 2500),
            _pickup(3, 14.2251, 76.3980, 2000),
        ]
        plan = optimize_pickup_route(DEPOT, pickups, DEST, vehicle_capacity_kg=5000)
        assert plan.vehicles_used >= 2
        for r in plan.routes:
            assert r.load_kg <= 5000 + 1e-6
            assert r.utilization_pct <= 100.0 + 1e-6
        total = sum(r.load_kg for r in plan.routes)
        assert total == pytest.approx(7500)

    def test_single_pickup_over_capacity_raises(self):
        with pytest.raises(ValueError, match="exceeds single-vehicle capacity"):
            optimize_pickup_route(DEPOT, [_pickup(1, 12.2958, 76.6394, 9000)], DEST)


class TestMultipleRoutes:
    def test_expected_vehicle_count_and_loads(self):
        pickups = [
            _pickup(1, 12.2958, 76.6394, 2400),
            _pickup(2, 13.3409, 77.1010, 2400),
            _pickup(3, 13.9299, 75.5681, 2400),
            _pickup(4, 14.2251, 76.3980, 2400),
        ]
        plan = optimize_pickup_route(DEPOT, pickups, DEST, vehicle_capacity_kg=5000)
        # 9600 kg / 5000 kg -> at least 2 vehicles; each within capacity
        assert plan.vehicles_used >= 2
        assert all(r.load_kg <= 5000 for r in plan.routes)
        served = [s["id"] for r in plan.routes for s in r.ordered_stops if s["type"] == "pickup"]
        assert sorted(served) == [1, 2, 3, 4]
        assert len({r.vehicle_id for r in plan.routes}) == plan.vehicles_used


class TestMissingCoordinates:
    def test_missing_lat_raises_value_error(self):
        p = PickupLocation(id=1, name="Mystery Farm", latitude=None, longitude=76.0, quantity_kg=500)
        with pytest.raises(ValueError, match="Missing coordinates"):
            optimize_pickup_route(DEPOT, [p], DEST)

    def test_missing_lon_raises_value_error(self):
        p = PickupLocation(id=1, name="Mystery Farm", latitude=12.0, longitude=None, quantity_kg=500)
        with pytest.raises(ValueError, match="Missing coordinates"):
            optimize_pickup_route(DEPOT, [p], DEST)


class TestDeliveryDeadline:
    def test_feasible_deadline_met(self):
        departure = datetime(2026, 8, 21, 6, 0, 0)
        deadline = departure + timedelta(hours=24)
        plan = optimize_pickup_route(
            DEPOT, [_pickup(1, 12.2958, 76.6394, 1000)], DEST,
            departure_time=departure, delivery_deadline=deadline,
        )
        assert plan.warnings == []
        assert all(r.deadline_met is True for r in plan.routes)

    def test_impossible_deadline_flagged_not_crash(self):
        departure = datetime(2026, 8, 21, 6, 0, 0)
        deadline = departure - timedelta(hours=1)  # already past
        plan = optimize_pickup_route(
            DEPOT, [_pickup(1, 12.2958, 76.6394, 1000)], DEST,
            departure_time=departure, delivery_deadline=deadline,
        )
        assert any(r.deadline_met is False for r in plan.routes)
        assert len(plan.warnings) >= 1


class TestPlanApi:
    def test_plan_endpoint_roundtrip(self, client, admin_token):
        body = {
            "pickups": [
                {"id": 1, "name": "Farm A", "latitude": 12.2958, "longitude": 76.6394, "quantity_kg": 1500},
                {"id": 2, "name": "Farm B", "latitude": 13.3409, "longitude": 77.1010, "quantity_kg": 4000},
            ],
            "vehicle_capacity_kg": 5000,
            "delivery_deadline": (datetime.utcnow() + timedelta(days=2)).isoformat(),
        }
        res = client.post(
            "/api/v1/logistics/plan", json=body,
            headers={"Authorization": f"Bearer {admin_token}"},
        )
        assert res.status_code == 200
        data = res.json()
        assert data["vehicles_used"] >= 1
        assert data["planning_only"] is True
        assert data["total_distance_km"] > 0
        assert data["utilization_pct"] > 0

    def test_plan_endpoint_rejects_missing_coords(self, client, admin_token):
        body = {
            "pickups": [{"id": 1, "name": "No Coords", "quantity_kg": 500}],
            "vehicle_capacity_kg": 5000,
        }
        res = client.post(
            "/api/v1/logistics/plan", json=body,
            headers={"Authorization": f"Bearer {admin_token}"},
        )
        assert res.status_code == 422
        assert "Missing coordinates" in res.json()["detail"]

    def test_plan_endpoint_requires_auth(self, client):
        res = client.post("/api/v1/logistics/plan", json={"pickups": []})
        assert res.status_code in (401, 403)
