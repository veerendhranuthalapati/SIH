"""Marketplace data-integrity regression tests.

Covers the B2C + B2B transaction lifecycle with exact produce matching, exact
grade matching, inventory reservation/release with real B2C/B2B isolation,
partial B2B acceptance, aggregation to committed quantities, logistics provider
selection (no silent auto-assignment), shipment/order completion cascade and
invalid-transition guards.

The pytest `client` fixture is session-scoped on one shared SQLite DB (seeded
once), and reservation now genuinely draws down the available pool. To keep
each test self-contained and aggregations isolated from the shared catalog,
every test uses a UNIQUE crop name that only that test publishes. Aggregation
matches produce_id exactly, so a unique crop never leaks across tests.
"""

from datetime import datetime, timedelta

from tests.conftest import login


TOKEN_CACHE: dict[str, str] = {}


def _token(client, email: str) -> str:
    if email not in TOKEN_CACHE:
        TOKEN_CACHE[email] = login(client, email)
    return TOKEN_CACHE[email]


_FARMER_EMAILS = (
    "ravi@kisanlink.demo",
    "farmer_a@kisanlink.demo",
    "farmer_b@kisanlink.demo",
    "farmer_c@kisanlink.demo",
)

# A fresh unique crop per test so aggregations are never polluted by the shared
# seeded "Tomato" catalog or by other tests' listings.
_SEQ = {"n": 0}


def _crop(tag: str) -> str:
    _SEQ["n"] += 1
    return f"{tag}{_SEQ['n']}"


def _create_listing(client, email: str, crop: str, quantity_kg: float, grade="A", price=24.0) -> int:
    tok = _token(client, email)
    res = client.post(
        "/api/farmers/listings",
        json={
            "crop_name": crop,
            "quantity_kg": quantity_kg,
            "quality_grade": grade,
            "expected_harvest_date": (datetime.utcnow() + timedelta(days=6)).isoformat(),
            "price_per_kg": price,
        },
        headers={"Authorization": f"Bearer {tok}"},
    )
    assert res.status_code == 200, res.text
    return res.json()["id"]


def _make_request(client, buyer_email, crop, qty_kg, grade="A", max_price=30.0) -> int:
    tok = _token(client, buyer_email)
    res = client.post(
        "/api/procurement/requests",
        json={
            "crop_name": crop,
            "quantity_kg": qty_kg,
            "quality_grade": grade,
            "target_region": "Karnataka",
            "delivery_deadline": (datetime.utcnow() + timedelta(days=10)).isoformat(),
            "max_price_per_kg": max_price,
        },
        headers={"Authorization": f"Bearer {tok}"},
    )
    assert res.status_code == 200, res.text
    return res.json()["id"]


def _aggregate(client, buyer_token, request_id: int) -> dict:
    res = client.post(
        f"/api/procurement/requests/{request_id}/aggregate",
        headers={"Authorization": f"Bearer {buyer_token}"},
    )
    assert res.status_code == 200, res.text
    return res.json()


def _farmer_item(client, farmer_email: str, aggregation_id: int) -> dict:
    tok = _token(client, farmer_email)
    mine = client.get("/api/procurement/aggregations/mine", headers={"Authorization": f"Bearer {tok}"}).json()
    for plan in mine:
        if plan.get("aggregation_id") != aggregation_id:
            continue
        pending_any = [i for i in plan["items"] if i["status"] == "pending"]
        if pending_any:
            return pending_any[0]
    raise AssertionError(f"{farmer_email}: no pending invitation for aggregation {aggregation_id}")


# --------------------------------------------------------------------------- #
# Exact produce + grade matching
# --------------------------------------------------------------------------- #

def test_exact_produce_matching_never_mixes_crops(client):
    buyer = _token(client, "buyer@kisanlink.demo")
    crop = _crop("CropA")
    _create_listing(client, "ravi@kisanlink.demo", "Tomato", 1000, grade="A")
    _create_listing(client, "farmer_a@kisanlink.demo", "Potato", 1000, grade="A")
    _create_listing(client, "ravi@kisanlink.demo", crop, 800, grade="A")
    _create_listing(client, "farmer_a@kisanlink.demo", f"{crop}-nope", 800, grade="A")

    req_id = _make_request(client, "buyer@kisanlink.demo", crop, 500, grade="A")
    agg = _aggregate(client, buyer, req_id)

    # Only listings whose canonical produce_id equals the request's may match.
    names = {i["farmer_name"] for i in agg["items"]}
    assert names == {"Ravi Kumar"}, f"got {names}"
    assert agg["total_quantity_kg"] == 500
    assert len(agg["items"]) == 1


def test_exact_grade_matching_excludes_mismatched_grade(client):
    buyer = _token(client, "buyer@kisanlink.demo")
    crop = _crop("CropG")
    _create_listing(client, "ravi@kisanlink.demo", crop, 1000, grade="A")
    _create_listing(client, "farmer_a@kisanlink.demo", crop, 1000, grade="B")

    req_id = _make_request(client, "buyer@kisanlink.demo", crop, 1000, grade="A")
    agg = _aggregate(client, buyer, req_id)

    names = {i["farmer_name"] for i in agg["items"]}
    assert names == {"Ravi Kumar"}, f"Grade-B listing must not satisfy Grade-A request, got {names}"
    assert agg["total_quantity_kg"] == 1000


# --------------------------------------------------------------------------- #
# B2C reservation + availability
# --------------------------------------------------------------------------- #

def test_b2c_order_reserves_and_reduces_available(client):
    consumer = _token(client, "consumer@kisanlink.demo")
    crop = _crop("CropB")
    lid = _create_listing(client, "ravi@kisanlink.demo", crop, 100, grade="A", price=24.0)

    res = client.post(
        "/api/orders/",
        json={"listing_id": lid, "quantity_kg": 30, "delivery_type": "delivery"},
        headers={"Authorization": f"Bearer {consumer}"},
    )
    assert res.status_code == 200, res.text
    assert res.json()["status"] == "confirmed"

    detail = client.get(f"/api/farmers/listings/{lid}").json()
    assert detail["quantity_kg"] == 100, "declared stock must not be decremented"
    assert detail["reserved_quantity_kg"] == 30
    assert detail["available_quantity_kg"] == 70


def test_b2c_order_rejected_when_insufficient_available(client):
    consumer = _token(client, "consumer@kisanlink.demo")
    crop = _crop("CropC")
    lid = _create_listing(client, "ravi@kisanlink.demo", crop, 50, grade="A")

    ok = client.post(
        "/api/orders/",
        json={"listing_id": lid, "quantity_kg": 40, "delivery_type": "delivery"},
        headers={"Authorization": f"Bearer {consumer}"},
    )
    assert ok.status_code == 200

    over = client.post(
        "/api/orders/",
        json={"listing_id": lid, "quantity_kg": 40, "delivery_type": "delivery"},
        headers={"Authorization": f"Bearer {consumer}"},
    )
    assert over.status_code == 409, "must reject an order larger than remaining available"


def test_b2c_cancel_releases_reservation(client):
    consumer = _token(client, "consumer@kisanlink.demo")
    crop = _crop("CropD")
    lid = _create_listing(client, "ravi@kisanlink.demo", crop, 100, grade="A")

    res = client.post(
        "/api/orders/",
        json={"listing_id": lid, "quantity_kg": 40, "delivery_type": "delivery"},
        headers={"Authorization": f"Bearer {consumer}"},
    )
    assert res.status_code == 200
    order_id = res.json()["id"]

    cancel = client.post(
        f"/api/orders/{order_id}/cancel",
        headers={"Authorization": f"Bearer {consumer}"},
    )
    assert cancel.status_code == 200, cancel.text
    assert cancel.json()["status"] == "cancelled"

    detail = client.get(f"/api/farmers/listings/{lid}").json()
    assert detail["reserved_quantity_kg"] == 0, "cancel must release the reservation"
    assert detail["available_quantity_kg"] == 100

    again = client.post(
        f"/api/orders/{order_id}/cancel",
        headers={"Authorization": f"Bearer {consumer}"},
    )
    assert again.status_code == 400


# --------------------------------------------------------------------------- #
# B2C / B2B isolation (shared pool)
# --------------------------------------------------------------------------- #

def test_b2c_and_b2b_cannot_double_sell_same_kg(client):
    buyer = _token(client, "buyer@kisanlink.demo")
    consumer = _token(client, "consumer@kisanlink.demo")
    crop = _crop("CropE")
    lid = _create_listing(client, "ravi@kisanlink.demo", crop, 100, grade="A")

    order = client.post(
        "/api/orders/",
        json={"listing_id": lid, "quantity_kg": 60, "delivery_type": "delivery"},
        headers={"Authorization": f"Bearer {consumer}"},
    )
    assert order.status_code == 200

    # B2B aggregation sees only the 40kg remaining (same listing, same pool).
    req_id = _make_request(client, "buyer@kisanlink.demo", crop, 100, grade="A")
    agg = _aggregate(client, buyer, req_id)
    assert agg["total_quantity_kg"] == 40, f"B2B must only see remaining 40kg, got {agg['total_quantity_kg']}"

    item = _farmer_item(client, "ravi@kisanlink.demo", agg["id"])
    acc = client.post(
        f"/api/procurement/aggregations/{agg['id']}/items/{item['id']}/accept",
        headers={"Authorization": f"Bearer {_token(client, 'ravi@kisanlink.demo')}"},
    )
    assert acc.status_code == 200, acc.text

    # Shared pool now fully reserved -> B2C order for more must fail.
    over = client.post(
        "/api/orders/",
        json={"listing_id": lid, "quantity_kg": 1, "delivery_type": "delivery"},
        headers={"Authorization": f"Bearer {consumer}"},
    )
    assert over.status_code in (404, 409)


def test_b2b_accept_reserves_sequentially(client):
    buyer = _token(client, "buyer@kisanlink.demo")
    ravi = _token(client, "ravi@kisanlink.demo")
    crop = _crop("CropF")
    lid = _create_listing(client, "ravi@kisanlink.demo", crop, 100, grade="A")

    req1 = _make_request(client, "buyer@kisanlink.demo", crop, 60, grade="A")
    agg1 = _aggregate(client, buyer, req1)
    item1 = _farmer_item(client, "ravi@kisanlink.demo", agg1["id"])
    acc = client.post(
        f"/api/procurement/aggregations/{agg1['id']}/items/{item1['id']}/accept",
        headers={"Authorization": f"Bearer {ravi}"},
    )
    assert acc.status_code == 200, acc.text

    detail = client.get(f"/api/farmers/listings/{lid}").json()
    assert detail["reserved_quantity_kg"] == 60
    assert detail["available_quantity_kg"] == 40

    # The remaining 40kg can be aggregated for a second request.
    req2 = _make_request(client, "buyer@kisanlink.demo", crop, 40, grade="A")
    agg2 = _aggregate(client, buyer, req2)
    assert agg2["total_quantity_kg"] == 40
    item2 = _farmer_item(client, "ravi@kisanlink.demo", agg2["id"])
    acc2 = client.post(
        f"/api/procurement/aggregations/{agg2['id']}/items/{item2['id']}/accept",
        headers={"Authorization": f"Bearer {ravi}"},
    )
    assert acc2.status_code == 200, acc2.text

    # No stock left -> third aggregate reports none available.
    req3 = _make_request(client, "buyer@kisanlink.demo", crop, 50, grade="A")
    res3 = client.post(
        f"/api/procurement/requests/{req3}/aggregate",
        headers={"Authorization": f"Bearer {buyer}"},
    )
    assert res3.status_code == 404, "aggregation must report no stock when available hits 0"


def test_b2b_decline_leaves_inventory_untouched(client):
    buyer = _token(client, "buyer@kisanlink.demo")
    ravi = _token(client, "ravi@kisanlink.demo")
    crop = _crop("CropDec")
    lid = _create_listing(client, "ravi@kisanlink.demo", crop, 100, grade="A")

    req_id = _make_request(client, "buyer@kisanlink.demo", crop, 100, grade="A")
    agg = _aggregate(client, buyer, req_id)

    item = _farmer_item(client, "ravi@kisanlink.demo", agg["id"])
    dec = client.post(
        f"/api/procurement/aggregations/{agg['id']}/items/{item['id']}/decline",
        headers={"Authorization": f"Bearer {ravi}"},
    )
    assert dec.status_code == 200, dec.text
    assert dec.json()["aggregation_status"] in ("cancelled",)

    detail = client.get(f"/api/farmers/listings/{lid}").json()
    assert detail["reserved_quantity_kg"] == 0, "decline must not reserve anything"


# --------------------------------------------------------------------------- #
# Partial acceptance + provider selection + completion
# --------------------------------------------------------------------------- #

def test_partial_acceptance_and_provider_selection_and_delivery(client):
    buyer_tok = _token(client, "buyer@kisanlink.demo")
    logistics_tok = _token(client, "logistics@kisanlink.demo")
    crop = _crop("CropP")

    # Three farmers each with 2000kg of Grade-A produce for a 5000kg request,
    # forcing a multi-farmer partial allocation.
    for email in _FARMER_EMAILS[:3]:
        _create_listing(client, email, crop, 2000, grade="A")

    req_id = _make_request(client, "buyer@kisanlink.demo", crop, 5000, grade="A")
    agg = _aggregate(client, buyer_tok, req_id)
    assert agg["total_quantity_kg"] == 5000, agg
    assert len(agg["items"]) >= 2, "Partial allocation must span multiple farmers"

    target = next(r for r in client.get("/api/procurement/requests").json() if r["id"] == req_id)
    assert target["remaining_quantity_kg"] == target["quantity_kg"]

    accepted_farmers = 0
    for email in _FARMER_EMAILS[:3]:
        try:
            item = _farmer_item(client, email, agg["id"])
        except AssertionError:
            continue
        res = client.post(
            f"/api/procurement/aggregations/{agg['id']}/items/{item['id']}/accept",
            headers={"Authorization": f"Bearer {_token(client, email)}"},
        )
        assert res.status_code == 200, res.text
        accepted_farmers += 1
    assert accepted_farmers >= 2

    target_after = next(r for r in client.get("/api/procurement/requests").json() if r["id"] == req_id)
    assert target_after["allocated_quantity_kg"] > 0
    assert target_after["remaining_quantity_kg"] == round(
        target_after["quantity_kg"] - target_after["allocated_quantity_kg"], 2
    )

    confirmed = client.post(
        f"/api/procurement/aggregations/{agg['id']}/confirm",
        headers={"Authorization": f"Bearer {buyer_tok}"},
    )
    assert confirmed.status_code == 200, confirmed.text
    order_id = confirmed.json()["order_id"]

    # No provider selected yet -> logistics sees nothing for this order.
    mine0 = client.get("/api/shipments/mine", headers={"Authorization": f"Bearer {logistics_tok}"}).json()
    assert not [s for s in mine0 if s["order_id"] == order_id]

    providers = client.get(
        "/api/procurement/providers",
        params={"quantity_kg": 5000},
        headers={"Authorization": f"Bearer {buyer_tok}"},
    ).json()
    assert len(providers) >= 1
    assert providers[0]["feasible"], providers

    sel = client.post(
        f"/api/procurement/orders/{order_id}/provider",
        json={"provider_id": providers[0]["id"]},
        headers={"Authorization": f"Bearer {buyer_tok}"},
    )
    assert sel.status_code == 200, sel.text

    route = client.post(
        f"/api/procurement/aggregations/{agg['id']}/route",
        headers={"Authorization": f"Bearer {buyer_tok}"},
    )
    assert route.status_code == 200, route.text

    shipments = [s for s in client.get("/api/shipments/mine", headers={"Authorization": f"Bearer {logistics_tok}"}).json()
                 if s["order_id"] == order_id]
    assert len(shipments) >= 1, "Logistics provider must see explicitly-selected shipments"

    advance = {"assigned": "picked_up", "picked_up": "in_transit", "in_transit": "delivered"}
    for s in list(shipments):
        cur = s["status"]
        while cur != "delivered":
            nxt = advance.get(cur)
            assert nxt, f"no valid advance from {cur}"
            r = client.patch(
                f"/api/shipments/{s['id']}/status?new_status={nxt}",
                headers={"Authorization": f"Bearer {logistics_tok}"},
            )
            assert r.status_code == 200, r.text
            cur = nxt

    order = client.get(f"/api/orders/{order_id}", headers={"Authorization": f"Bearer {buyer_tok}"}).json()
    assert order["status"] == "delivered", "order must cascade to delivered"


def test_provider_listing_and_endpoint_guards(client):
    buyer_tok = _token(client, "buyer@kisanlink.demo")
    providers = client.get(
        "/api/procurement/providers",
        headers={"Authorization": f"Bearer {buyer_tok}"},
    ).json()
    assert isinstance(providers, list)
    for p in providers:
        assert "feasible" in p
        assert "vehicle_type" in p
        assert "capacity_kg" in p


# --------------------------------------------------------------------------- #
# Concurrent / oversell protection
# --------------------------------------------------------------------------- #

def test_concurrent_reservation_never_over_commits(client):
    """Two buyers reserving against the same 1000kg pool must never jointly
    commit more than 1000kg.

    On SQLite `with_for_update()` is a no-op, so true in-flight parallelism is
    not exercised; the sequential double-reservation below is the regression
    guard that documents the behaviour for production where row-locking applies.
    The invariant asserted here is the one that must hold under any interleaving:
    total committed (B2C reserved + B2B accepted) never exceeds declared stock.
    """
    consumer = _token(client, "consumer@kisanlink.demo")
    buyer_tok = _token(client, "buyer@kisanlink.demo")
    crop = _crop("CropConc")
    lid = _create_listing(client, "ravi@kisanlink.demo", crop, 1000, grade="A")

    committed = 0.0
    # Buyer A (B2C) takes 800kg.
    ra = client.post(
        "/api/orders/",
        json={"listing_id": lid, "quantity_kg": 800, "delivery_type": "delivery"},
        headers={"Authorization": f"Bearer {consumer}"},
    )
    assert ra.status_code == 200, ra.text
    committed += 800.0

    detail = client.get(f"/api/farmers/listings/{lid}").json()
    assert detail["available_quantity_kg"] == 200

    # Buyer B (B2C) tries another 500kg -> only 200 available, must fail.
    rb = client.post(
        "/api/orders/",
        json={"listing_id": lid, "quantity_kg": 500, "delivery_type": "delivery"},
        headers={"Authorization": f"Bearer {consumer}"},
    )
    assert rb.status_code in (404, 409), "buyer B must not over-commit"

    # The 200kg that is genuinely left can be committed by a third (B2B) buyer.
    req = _make_request(client, "buyer@kisanlink.demo", crop, 200, grade="A")
    agg = _aggregate(client, buyer_tok, req)
    assert agg["total_quantity_kg"] == 200
    item = _farmer_item(client, "ravi@kisanlink.demo", agg["id"])
    acc = client.post(
        f"/api/procurement/aggregations/{agg['id']}/items/{item['id']}/accept",
        headers={"Authorization": f"Bearer {_token(client, 'ravi@kisanlink.demo')}"},
    )
    assert acc.status_code == 200, acc.text
    committed += 200.0

    detail = client.get(f"/api/farmers/listings/{lid}").json()
    assert detail["reserved_quantity_kg"] == 1000
    assert detail["available_quantity_kg"] == 0
    assert committed <= 1000.0, "total committed must never exceed declared stock"


def test_duplicate_acceptance_cannot_allocate_twice(client):
    """Accepting the same invitation twice must not double-reserve inventory,
    nor create a duplicate allocation (idempotency)."""
    buyer_tok = _token(client, "buyer@kisanlink.demo")
    ravi = _token(client, "ravi@kisanlink.demo")
    crop = _crop("CropDup")
    lid = _create_listing(client, "ravi@kisanlink.demo", crop, 100, grade="A")

    req_id = _make_request(client, "buyer@kisanlink.demo", crop, 60, grade="A")
    agg = _aggregate(client, buyer_tok, req_id)
    item = _farmer_item(client, "ravi@kisanlink.demo", agg["id"])

    first = client.post(
        f"/api/procurement/aggregations/{agg['id']}/items/{item['id']}/accept",
        headers={"Authorization": f"Bearer {ravi}"},
    )
    assert first.status_code == 200, first.text

    detail = client.get(f"/api/farmers/listings/{lid}").json()
    assert detail["reserved_quantity_kg"] == 60

    # Re-accepting the same item must not reserve again (idempotent / rejected).
    second = client.post(
        f"/api/procurement/aggregations/{agg['id']}/items/{item['id']}/accept",
        headers={"Authorization": f"Bearer {ravi}"},
    )
    assert second.status_code in (200, 400, 409), second.text
    detail = client.get(f"/api/farmers/listings/{lid}").json()
    assert detail["reserved_quantity_kg"] == 60, "duplicate accept must not double-reserve"


# --------------------------------------------------------------------------- #
# B2B cancellation release
# --------------------------------------------------------------------------- #

def test_b2b_cancellation_releases_accepted_reservation(client):
    """Cancelling a B2B aggregation after the farmer accepted must release the
    reserved quantity back to the available pool, exactly once."""
    buyer_tok = _token(client, "buyer@kisanlink.demo")
    ravi = _token(client, "ravi@kisanlink.demo")
    crop = _crop("CropCan")
    lid = _create_listing(client, "ravi@kisanlink.demo", crop, 100, grade="A")

    req_id = _make_request(client, "buyer@kisanlink.demo", crop, 60, grade="A")
    agg = _aggregate(client, buyer_tok, req_id)
    item = _farmer_item(client, "ravi@kisanlink.demo", agg["id"])

    acc = client.post(
        f"/api/procurement/aggregations/{agg['id']}/items/{item['id']}/accept",
        headers={"Authorization": f"Bearer {ravi}"},
    )
    assert acc.status_code == 200, acc.text

    detail = client.get(f"/api/farmers/listings/{lid}").json()
    assert detail["reserved_quantity_kg"] == 60
    assert detail["available_quantity_kg"] == 40

    cancel = client.post(
        f"/api/procurement/aggregations/{agg['id']}/cancel",
        headers={"Authorization": f"Bearer {buyer_tok}"},
    )
    assert cancel.status_code == 200, cancel.text
    assert cancel.json()["status"] == "cancelled"

    detail = client.get(f"/api/farmers/listings/{lid}").json()
    assert detail["reserved_quantity_kg"] == 0, "cancel must release the accepted reservation"
    assert detail["available_quantity_kg"] == 100

    # Double cancellation of an already-cancelled plan is rejected (no double release).
    again = client.post(
        f"/api/procurement/aggregations/{agg['id']}/cancel",
        headers={"Authorization": f"Bearer {buyer_tok}"},
    )
    assert again.status_code == 400
    detail = client.get(f"/api/farmers/listings/{lid}").json()
    assert detail["available_quantity_kg"] == 100, "double release must not occur"
