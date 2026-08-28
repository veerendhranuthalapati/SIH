from datetime import datetime, timedelta

from tests.conftest import login

FARMER_EMAILS = (
    "ravi@kisanlink.demo",
    "farmer_a@kisanlink.demo",
    "farmer_b@kisanlink.demo",
    "farmer_c@kisanlink.demo",
)


def _seed_default_tomato(client, quantity_kg=1500):
    """Publish a fresh Grade-A tomato listing for each demo farmer.

    Inventory reservation now genuinely draws down available stock, and the
    test client uses one shared session DB, so aggregation tests must create
    their own availability instead of depending on seeded stock that earlier
    tests may have reserved.
    """
    ids = {}
    for email in FARMER_EMAILS:
        tok = login(client, email)
        res = client.post(
            "/api/farmers/listings",
            json={
                "crop_name": "Tomato",
                "quantity_kg": quantity_kg,
                "quality_grade": "A",
                "expected_harvest_date": (datetime.utcnow() + timedelta(days=6)).isoformat(),
                "price_per_kg": 24.0,
            },
            headers={"Authorization": f"Bearer {tok}"},
        )
        assert res.status_code == 200, res.text
        ids[email] = res.json()["id"]
    return ids



def test_market_prices_api_filters_and_fields(client):
    res = client.get("/api/markets/prices", params={"crop": "Tomato", "city": "Mysuru"})
    assert res.status_code == 200
    prices = res.json()
    assert len(prices) > 0
    p = prices[0]
    for key in ("price_per_kg", "price_min", "price_max", "market_city", "market_district", "source"):
        assert key in p
    assert p["market_city"] == "Mysuru"
    assert p["source"] == "seed_demo"


def test_market_summary_api(client):
    res = client.get("/api/markets/summary", params={"crop": "Tomato"})
    assert res.status_code == 200
    summaries = res.json()
    assert len(summaries) >= 4
    s = summaries[0]
    for key in ("latest_modal_price", "avg7_price", "trend_pct", "city", "district"):
        assert key in s


def test_selling_strategy_endpoint_contract(client, farmer_token):
    payload = {
        "crop_name": "Tomato",
        "quantity_kg": 1500,
        "quality_grade": "A",
        "latitude": 12.2958,
        "longitude": 76.6394,
        "location_name": "Mysuru",
        "expected_harvest_date": (datetime.utcnow() + timedelta(days=5)).isoformat(),
    }
    res = client.post(
        "/api/v1/recommendations/selling-strategy",
        json=payload,
        headers={"Authorization": f"Bearer {farmer_token}"},
    )
    assert res.status_code == 200, res.text
    data = res.json()
    for key in (
        "recommended_market",
        "recommended_channel",
        "selling_window",
        "recommended_selling_window",
        "expected_price",
        "expected_logistics_cost",
        "expected_net_realization",
        "confidence",
        "alternatives",
        "explanation",
        "reasons",
        "comparison",
    ):
        assert key in data, f"missing {key}"
    assert len(data["comparison"]) >= 3
    assert len(data["explanation"]) > 50
    assert 0 < data["confidence"] <= 0.95

    nets = [m["net_realization_per_kg"] for m in data["comparison"]]
    assert nets == sorted(nets, reverse=True)
    best = data["recommended_market"]
    top = data["comparison"][0]
    assert best["net_realization_per_kg"] == top["net_realization_per_kg"]
    assert best["gross_realization_total"] > best["net_realization_total"]
    assert len(data["reasons"]) >= 3


def test_selling_strategy_requires_auth(client):
    res = client.post("/api/v1/recommendations/selling-strategy", json={})
    assert res.status_code in (401, 403, 422)


def test_listing_update_authorization(client, farmer_token, consumer_token):
    listings = client.get("/api/farmers/listings/all").json()
    target = next(l for l in listings if l["farmer_name"] == "Ravi Kumar")
    new_price = target["price_per_kg"] + 1

    res = client.patch(
        f"/api/farmers/listings/{target['id']}",
        json={"price_per_kg": new_price},
        headers={"Authorization": f"Bearer {consumer_token}"},
    )
    assert res.status_code == 403

    res = client.patch(
        f"/api/farmers/listings/{target['id']}",
        json={"price_per_kg": new_price},
        headers={"Authorization": f"Bearer {farmer_token}"},
    )
    assert res.status_code == 200
    assert res.json()["price_per_kg"] == new_price


def test_order_visibility_authorization(client, farmer_token, consumer_token, admin_token):
    listings = client.get("/api/farmers/listings/all").json()
    target = next(l for l in listings if l["farmer_name"] == "Ravi Kumar")
    order = client.post(
        "/api/orders/",
        json={"listing_id": target["id"], "quantity_kg": 50, "delivery_type": "delivery"},
        headers={"Authorization": f"Bearer {consumer_token}"},
    ).json()
    order_id = order["id"]

    other = client.post(
        "/api/auth/register",
        json={
            "email": f"other_consumer_{datetime.utcnow().timestamp()}@test.demo",
            "password": "test123",
            "full_name": "Other Consumer",
            "role": "consumer",
        },
    )
    assert other.status_code == 200
    other_token = login(client, other.json()["email"], "test123")

    assert client.get(f"/api/orders/{order_id}", headers={"Authorization": f"Bearer {other_token}"}).status_code == 403
    assert client.get(f"/api/orders/{order_id}", headers={"Authorization": f"Bearer {consumer_token}"}).status_code == 200
    assert client.get(f"/api/orders/{order_id}", headers={"Authorization": f"Bearer {admin_token}"}).status_code == 200
    assert client.get(f"/api/orders/{order_id}", headers={"Authorization": f"Bearer {farmer_token}"}).status_code == 200

    sales = client.get("/api/orders/sales", headers={"Authorization": f"Bearer {farmer_token}"}).json()
    assert any(o["id"] == order_id for o in sales)


def test_invalid_status_transition_rejected(client, admin_token, consumer_token):
    listings = client.get("/api/farmers/listings/all").json()
    order = client.post(
        "/api/orders/",
        json={"listing_id": listings[0]["id"], "quantity_kg": 10, "delivery_type": "delivery"},
        headers={"Authorization": f"Bearer {consumer_token}"},
    ).json()

    res = client.patch(
        f"/api/orders/{order['id']}/status?status=delivered",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert res.status_code == 400

    res = client.patch(
        f"/api/orders/{order['id']}/status?status=processing",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert res.status_code == 200
    assert res.json()["status"] == "processing"


def test_farmer_opportunities_ranked(client, farmer_token):
    res = client.get("/api/procurement/opportunities", headers={"Authorization": f"Bearer {farmer_token}"})
    assert res.status_code == 200
    opps = res.json()
    assert len(opps) >= 1
    scores = [o["match_score"] for o in opps]
    assert scores == sorted(scores, reverse=True)
    o = opps[0]
    for key in ("procurement_id", "buyer_name", "match_score", "my_quantity_kg", "explanation"):
        assert key in o


def test_farmer_profile_public(client):
    users = client.get("/api/admin/users", headers={"Authorization": f"Bearer {login(client, 'admin@kisanlink.demo')}"}).json()
    ravi = next(u for u in users if u["email"] == "ravi@kisanlink.demo")
    res = client.get(f"/api/farmers/{ravi['id']}/profile")
    assert res.status_code == 200
    profile = res.json()
    assert profile["full_name"] == "Ravi Kumar"
    assert profile["active_listings"] >= 1


def test_listing_detail_includes_farmer(client):
    listings = client.get("/api/farmers/listings/all").json()
    detail = client.get(f"/api/farmers/listings/{listings[0]['id']}").json()
    assert detail["farmer_name"]
    assert detail["district"]
    assert "description" in detail

def _tomato_procurement_id(client) -> int:
    res = client.get("/api/procurement/requests")
    assert res.status_code == 200
    for r in res.json():
        if r["crop_name"] == "Tomato" and r["status"] == "open":
            return r["id"]
    raise AssertionError("No open tomato procurement request in seed data")


def test_aggregation_accept_confirm_route_flow(client):
    buyer = login(client, "buyer@kisanlink.demo")
    logistics = login(client, "logistics@kisanlink.demo")
    _seed_default_tomato(client)
    req_id = _tomato_procurement_id(client)

    agg = client.post(
        f"/api/procurement/requests/{req_id}/aggregate",
        headers={"Authorization": f"Bearer {buyer}"},
    )
    assert agg.status_code == 200, agg.text
    agg_id = agg.json()["id"]
    assert all(i["status"] == "pending" for i in agg.json()["items"])

    confirm_early = client.post(
        f"/api/procurement/aggregations/{agg_id}/confirm",
        headers={"Authorization": f"Bearer {buyer}"},
    )
    assert confirm_early.status_code == 409

    farmer_emails = [
        "ravi@kisanlink.demo",
        "farmer_a@kisanlink.demo",
        "farmer_b@kisanlink.demo",
        "farmer_c@kisanlink.demo",
    ]
    accepted_any = False
    for email in farmer_emails:
        tok = login(client, email)
        mine = client.get("/api/procurement/aggregations/mine", headers={"Authorization": f"Bearer {tok}"})
        assert mine.status_code == 200
        for plan in mine.json():
            if plan["aggregation_id"] != agg_id:
                continue
            for item in plan["items"]:
                r = client.post(
                    f"/api/procurement/aggregations/{agg_id}/items/{item['id']}/accept",
                    headers={"Authorization": f"Bearer {tok}"},
                )
                assert r.status_code == 200, r.text
                accepted_any = True
    assert accepted_any

    confirmed = client.post(
        f"/api/procurement/aggregations/{agg_id}/confirm",
        headers={"Authorization": f"Bearer {buyer}"},
    )
    assert confirmed.status_code == 200, confirmed.text
    order_id = confirmed.json()["order_id"]
    assert confirmed.json()["status"] == "confirmed"

    again = client.post(
        f"/api/procurement/aggregations/{agg_id}/confirm",
        headers={"Authorization": f"Bearer {buyer}"},
    )
    assert again.status_code == 200
    assert again.json()["order_id"] == order_id

    route = client.post(
        f"/api/procurement/aggregations/{agg_id}/route",
        headers={"Authorization": f"Bearer {logistics}"},
    )
    assert route.status_code == 200, route.text
    assert route.json()["vehicles_used"] >= 1

    mine = client.get("/api/shipments/mine", headers={"Authorization": f"Bearer {logistics}"})
    assert mine.status_code == 200
    shipments = [s for s in mine.json() if s["order_id"] == order_id]
    assert len(shipments) >= 1

    first = shipments[0]
    step1 = client.patch(
        f"/api/shipments/{first['id']}/status?new_status=picked_up",
        headers={"Authorization": f"Bearer {logistics}"},
    )
    assert step1.status_code == 200, step1.text
    assert step1.json()["order_status"] == "pickup"

    step2 = client.patch(
        f"/api/shipments/{first['id']}/status?new_status=in_transit",
        headers={"Authorization": f"Bearer {logistics}"},
    )
    assert step2.status_code == 200
    assert step2.json()["order_status"] == "in_transit"

    bad_jump = client.patch(
        f"/api/shipments/{shipments[-1]['id']}/status?new_status=delivered",
        headers={"Authorization": f"Bearer {logistics}"},
    )
    assert bad_jump.status_code == 409

    consumer = login(client, "consumer@kisanlink.demo")
    forbidden = client.patch(
        f"/api/shipments/{first['id']}/status?new_status=delivered",
        headers={"Authorization": f"Bearer {consumer}"},
    )
    assert forbidden.status_code == 403

    mine = client.get("/api/shipments/mine", headers={"Authorization": f"Bearer {logistics}"})
    shipments = [s for s in mine.json() if s["order_id"] == order_id]
    advance_map = {"assigned": "picked_up", "picked_up": "in_transit", "in_transit": "delivered"}
    for s in shipments:
        current = s["status"]
        while current != "delivered":
            r = client.patch(
                f"/api/shipments/{s['id']}/status?new_status={advance_map[current]}",
                headers={"Authorization": f"Bearer {logistics}"},
            )
            assert r.status_code == 200, r.text
            current = r.json()["status"]

    buyer_notifs = client.get("/api/notifications", headers={"Authorization": f"Bearer {buyer}"}).json()
    types = {n["type"] for n in buyer_notifs["items"]}
    assert "order_in_transit" in types
    assert "order_delivered" in types


def test_only_item_owner_can_accept(client):
    buyer = login(client, "buyer@kisanlink.demo")
    _seed_default_tomato(client)
    deadline = (datetime.utcnow() + timedelta(days=7)).isoformat()
    created = client.post(
        "/api/procurement/requests",
        json={
            "crop_name": "Tomato",
            "quantity_kg": 3000,
            "quality_grade": "A",
            "target_region": "Karnataka",
            "delivery_deadline": deadline,
            "max_price_per_kg": 28.0,
        },
        headers={"Authorization": f"Bearer {buyer}"},
    )
    assert created.status_code == 200, created.text
    req_id = created.json()["id"]

    agg = client.post(
        f"/api/procurement/requests/{req_id}/aggregate",
        headers={"Authorization": f"Bearer {buyer}"},
    ).json()
    agg_id = agg["id"]

    ravi = login(client, "ravi@kisanlink.demo")
    mine = client.get("/api/procurement/aggregations/mine", headers={"Authorization": f"Bearer {ravi}"}).json()
    ravi_items = [i for p in mine if p["aggregation_id"] == agg_id for i in p["items"]]
    assert ravi_items, "Ravi should have an invitation"

    intruder = login(client, "farmer_a@kisanlink.demo")
    stolen = client.post(
        f"/api/procurement/aggregations/{agg_id}/items/{ravi_items[0]['id']}/accept",
        headers={"Authorization": f"Bearer {intruder}"},
    )
    assert stolen.status_code == 403

    decline = client.post(
        f"/api/procurement/aggregations/{agg_id}/items/{ravi_items[0]['id']}/decline",
        headers={"Authorization": f"Bearer {ravi}"},
    )
    assert decline.status_code == 200
    assert decline.json()["total_quantity_kg"] < agg["total_quantity_kg"]

    # Declining records the response instead of deleting the item, so a
    # second response to the same item returns 409 (already responded).
    double = client.post(
        f"/api/procurement/aggregations/{agg_id}/items/{ravi_items[0]['id']}/decline",
        headers={"Authorization": f"Bearer {ravi}"},
    )
    assert double.status_code == 409


def test_notifications_created_on_order_and_marked_read(client, consumer_token):
    listings = client.get("/api/farmers/listings/all", params={"crop": "Tomato"}).json()
    listing = min(listings, key=lambda l: l["id"])

    order = client.post(
        "/api/orders/",
        json={"listing_id": listing["id"], "quantity_kg": 5, "delivery_type": "pickup"},
        headers={"Authorization": f"Bearer {consumer_token}"},
    )
    assert order.status_code == 200

    seller = login(client, "ravi@kisanlink.demo")
    notifs = client.get("/api/notifications", headers={"Authorization": f"Bearer {seller}"}).json()
    placed = [n for n in notifs["items"] if n["type"] == "order_placed"]
    assert placed, "Seller should be notified of the new order"
    unread_before = notifs["unread"]
    assert unread_before >= 1

    mark = client.post(
        f"/api/notifications/{placed[0]['id']}/read",
        headers={"Authorization": f"Bearer {seller}"},
    )
    assert mark.status_code == 200
    notifs_after = client.get("/api/notifications", headers={"Authorization": f"Bearer {seller}"}).json()
    assert notifs_after["unread"] == unread_before - 1

    other = login(client, "consumer@kisanlink.demo")
    others_inbox = client.get("/api/notifications", headers={"Authorization": f"Bearer {other}"})
    assert others_inbox.status_code == 200
    assert all(n["id"] != placed[0]["id"] for n in others_inbox.json()["items"])


def test_route_by_buyer_does_not_silently_assign_provider(client):
    """Regression: buyer-run route optimization used to silently grab the first
    logistics provider. Now shipments stay unassigned (provider=None) until the
    buyer explicitly selects a provider."""
    buyer = login(client, "buyer@kisanlink.demo")
    logistics = login(client, "logistics@kisanlink.demo")
    _seed_default_tomato(client)
    deadline = (datetime.utcnow() + timedelta(days=7)).isoformat()
    created = client.post(
        "/api/procurement/requests",
        json={
            "crop_name": "Tomato",
            "quantity_kg": 2500,
            "quality_grade": "A",
            "target_region": "Karnataka",
            "delivery_deadline": deadline,
            "max_price_per_kg": 28.0,
        },
        headers={"Authorization": f"Bearer {buyer}"},
    )
    assert created.status_code == 200, created.text
    req_id = created.json()["id"]

    agg = client.post(
        f"/api/procurement/requests/{req_id}/aggregate",
        headers={"Authorization": f"Bearer {buyer}"},
    )
    assert agg.status_code == 200, agg.text
    agg_id = agg.json()["id"]

    for email in (
        "ravi@kisanlink.demo",
        "farmer_a@kisanlink.demo",
        "farmer_b@kisanlink.demo",
        "farmer_c@kisanlink.demo",
    ):
        tok = login(client, email)
        mine = client.get("/api/procurement/aggregations/mine", headers={"Authorization": f"Bearer {tok}"}).json()
        for plan in mine:
            if plan["aggregation_id"] != agg_id:
                continue
            for item in plan["items"]:
                r = client.post(
                    f"/api/procurement/aggregations/{agg_id}/items/{item['id']}/accept",
                    headers={"Authorization": f"Bearer {tok}"},
                )
                assert r.status_code == 200, r.text

    confirmed = client.post(
        f"/api/procurement/aggregations/{agg_id}/confirm",
        headers={"Authorization": f"Bearer {buyer}"},
    )
    assert confirmed.status_code == 200, confirmed.text
    order_id = confirmed.json()["order_id"]

    route = client.post(
        f"/api/procurement/aggregations/{agg_id}/route",
        headers={"Authorization": f"Bearer {buyer}"},
    )
    assert route.status_code == 200, route.text

    # No provider was explicitly selected, so the logistics user must NOT see
    # any unassigned shipments for this order (no silent auto-assignment).
    mine = client.get("/api/shipments/mine", headers={"Authorization": f"Bearer {logistics}"})
    assert mine.status_code == 200
    unassigned = [s for s in mine.json() if s["order_id"] == order_id]
    assert len(unassigned) == 0, "Buyer-planned route must not auto-assign a provider"

    # Providers list is exposed so the buyer can choose one.
    providers = client.get("/api/procurement/providers", params={"quantity_kg": 2500},
                           headers={"Authorization": f"Bearer {buyer}"})
    assert providers.status_code == 200, providers.text
    assert len(providers.json()) >= 1, "At least one logistics provider should be listed"

    # Buyer explicitly selects the SwiftAgro provider.
    sel = client.post(
        f"/api/procurement/orders/{order_id}/provider",
        json={"provider_id": providers.json()[0]["id"]},
        headers={"Authorization": f"Bearer {buyer}"},
    )
    assert sel.status_code == 200, sel.text

    # After explicit selection the logistics provider sees the shipment.
    mine2 = client.get("/api/shipments/mine", headers={"Authorization": f"Bearer {logistics}"})
    shipments = [s for s in mine2.json() if s["order_id"] == order_id]
    assert len(shipments) >= 1, "Logistics provider must see explicitly-selected shipments"

    step = client.patch(
        f"/api/shipments/{shipments[0]['id']}/status?new_status=picked_up",
        headers={"Authorization": f"Bearer {logistics}"},
    )
    assert step.status_code == 200, step.text


def test_weather_hazards_and_risk_api(client):
    farmer_tok = login(client, "ravi@kisanlink.demo")
    hazards = client.get("/api/weather/hazards").json()
    assert len(hazards) >= 5
    for h in hazards:
        assert "hazard" in h
        assert "severity" in h
        assert "location" in h
        assert "time_window" in h
        assert "source" in h
        assert "advisory" in h

    risk = client.get(
        "/api/weather/risk",
        params={"location": "Mysuru", "crop": "Tomato", "harvest_days": 2},
        headers={"Authorization": f"Bearer {farmer_tok}"},
    ).json()
    assert risk["severity"] in ("NONE", "LOW", "MODERATE", "HIGH", "SEVERE")
    assert "risk_score" in risk
    assert "selling_urgency" in risk


def test_signup_role_profiles_and_admin_rejection(client):
    # Public registration of admin must be rejected
    bad_admin = client.post(
        "/api/auth/register",
        json={
            "email": "hacker@test.demo",
            "password": "password123",
            "full_name": "Fake Admin",
            "role": "admin",
        },
    )
    assert bad_admin.status_code == 422, "Admin self-registration must be rejected"

    # Farmer registration creates farm
    farmer_reg = client.post(
        "/api/auth/register",
        json={
            "email": "new_farmer_99@test.demo",
            "password": "password123",
            "full_name": "Kiran Patel",
            "phone": "9876543210",
            "role": "farmer",
            "preferred_language": "hi",
            "farm_name": "Kiran Agro Farm",
            "farm_location": "Mysuru South",
            "primary_produce": "Tomato, Onion",
        },
    )
    assert farmer_reg.status_code == 200, farmer_reg.text
    user_data = farmer_reg.json()
    assert user_data["email"] == "new_farmer_99@test.demo"
    assert user_data["role"] == "farmer"

    # Logistics registration stores vehicle capacity
    logistics_reg = client.post(
        "/api/auth/register",
        json={
            "email": "fast_freight_99@test.demo",
            "password": "password123",
            "full_name": "Fast Freight Logistics",
            "role": "logistics",
            "vehicle_type": "Heavy Truck",
            "vehicle_capacity_kg": 5000.0,
            "service_area": "Karnataka & Telangana",
        },
    )
    assert logistics_reg.status_code == 200, logistics_reg.text


def test_multilingual_voice_assistant(client):
    farmer_tok = login(client, "ravi@kisanlink.demo")

    # English query
    en_res = client.post(
        "/api/voice/interact",
        json={"text": "Where should I sell my tomatoes?", "language": "en"},
        headers={"Authorization": f"Bearer {farmer_tok}"},
    ).json()
    assert en_res["intent"] == "selling_recommendation"
    assert en_res["recommendation"] is not None

    # Hindi query
    hi_res = client.post(
        "/api/voice/interact",
        json={"text": "टमाटर का भाव क्या है?", "language": "hi"},
        headers={"Authorization": f"Bearer {farmer_tok}"},
    ).json()
    assert hi_res["intent"] == "regional_prices"

    # Kannada query
    kn_res = client.post(
        "/api/voice/interact",
        json={"text": "ಹವಾಮಾನ ಎಚ್ಚರಿಕೆ ಏನು?", "language": "kn"},
        headers={"Authorization": f"Bearer {farmer_tok}"},
    ).json()
    assert kn_res["intent"] in ("weather_risk", "general")

    # Telugu query
    te_res = client.post(
        "/api/voice/interact",
        json={"text": "టమోటా ధర ఎంత?", "language": "te"},
        headers={"Authorization": f"Bearer {farmer_tok}"},
    ).json()
    assert te_res["intent"] == "regional_prices"
