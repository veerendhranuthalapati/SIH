"""Golden demo end-to-end test - correct API routes."""
import httpx
import json
import sys

BASE = "http://localhost:8000"
c = httpx.Client(base_url=BASE, timeout=30)

def section(title):
    print(f"\n{'='*60}\n{title}\n{'='*60}")

def login(client, email, password):
    r = client.post("/api/auth/login", data={"username": email, "password": password})
    return r

passed = 0
failed = 0

def check(label, condition, detail=""):
    global passed, failed
    if condition:
        passed += 1
        print(f"  PASS: {label}")
    else:
        failed += 1
        print(f"  FAIL: {label} -- {detail}")

# 1. Login
section("1. LOGIN")
r = login(c, "ravi@kisanlink.demo", "demo123")
check("Farmer login", r.status_code == 200, f"status={r.status_code}")
token = r.json()["access_token"]
h = {"Authorization": f"Bearer {token}"}

r = c.get("/api/auth/me", headers=h)
check("Auth/me", r.status_code == 200 and r.json()["full_name"] == "Ravi Kumar")

# 2. Regional prices
section("2. REGIONAL MARKET PRICES")
r = c.get("/api/markets/prices?crop=Tomato", headers=h)
check("Prices endpoint", r.status_code == 200)
prices = r.json()
check(f"Has price data ({len(prices)} records)", len(prices) > 10)
if prices:
    check("Source field exists", "source" in prices[0], f"fields={list(prices[0].keys())}")
    check("Price is seed_demo", prices[0]["source"] == "seed_demo")

# 3. Market summary
section("3. MARKET SUMMARY")
r = c.get("/api/markets/summary?crop=Tomato", headers=h)
check("Summary endpoint", r.status_code == 200)
summary = r.json()
check(f"Markets returned ({len(summary)})", len(summary) >= 4)
for m in summary[:3]:
    print(f"  {m['city']:15s} Rs{m['latest_modal_price']:.2f}/kg  trend={m['trend_pct']:+.1f}%")

# 4. Selling strategy
section("4. SELLING STRATEGY (ML-backed)")
r = c.post("/api/v1/recommendations/selling-strategy", json={
    "crop_name": "Tomato", "quantity_kg": 1500, "quality_grade": "A",
    "latitude": 12.2958, "longitude": 76.6394,
    "expected_harvest_date": "2026-08-30T00:00:00"
}, headers=h)
check("Selling strategy endpoint", r.status_code == 200, f"status={r.status_code} body={r.text[:200]}")
data = r.json()
if "recommended_market" in data and data["recommended_market"]:
    rm = data["recommended_market"]
    check("Has recommended market", bool(rm.get("city")))
    check("Has net realization", rm.get("net_realization_per_kg", 0) > 0)
    check("Has confidence", data.get("confidence", 0) > 0)
    models = data.get("models_used", {})
    check(f"Models used reported: {models}", "price" in models)
    check("Has alternatives", len(data.get("alternatives", [])) > 0)
    print(f"  Best: {rm['city']} Rs{rm['net_realization_per_kg']:.2f}/kg net")
    print(f"  Models: {models}")

# 5. Market opportunities
section("5. MARKET OPPORTUNITIES")
r = c.post("/api/v1/recommendations/market-opportunities", json={
    "crop_name": "Tomato", "quantity_kg": 1500, "quality_grade": "A",
    "latitude": 12.2958, "longitude": 76.6394,
    "expected_harvest_date": "2026-08-30T00:00:00"
}, headers=h)
check("Market opportunities endpoint", r.status_code == 200)
data = r.json()
if data.get("recommended_market"):
    rm = data["recommended_market"]
    check("Has recommended market city", bool(rm.get("city")))
    check("Has net realization", rm.get("net_realization_per_kg", 0) > 0)
    check("Has alternatives", len(data.get("alternatives", [])) >= 2)
    print(f"  Recommended: {rm['city']} Rs{rm['net_realization_per_kg']:.2f}/kg")
    print(f"  Models: {data.get('models_used', {})}")

# 6. What-if simulator
section("6. WHAT-IF SIMULATOR")
r = c.post("/api/v1/recommendations/simulate", json={
    "quantity_kg": 2000, "expected_price_per_kg": 20.0,
    "quality_grade": "A", "channel": "b2c", "distance_km": 25.0,
    "platform_fee_percent": 2.0, "crop_name": "Tomato",
    "expected_harvest_date": "2026-08-30T00:00:00",
}, headers=h)
check("Simulator endpoint", r.status_code == 200, f"status={r.status_code}")
data = r.json()
check("Has scenario", "scenario" in data)
if "scenario" in data:
    s = data["scenario"]
    check("Has net realization", s.get("net_realization_total", 0) > 0)
    print(f"  Net total: Rs{s.get('net_realization_total', 'N/A')}")

# 7. Voice assistant
section("7. VOICE ASSISTANT")
for q, lang, expected_intent in [
    ("Where should I sell my tomatoes?", "en", "selling_recommendation"),
    ("What is the tomato price?", "en", "regional_prices"),
    ("What is my order status?", "en", "order_status"),
]:
    r = c.post("/api/voice/interact", json={"text": q, "language": lang}, headers=h)
    check(f"Voice: '{q[:30]}...'", r.status_code == 200)
    data = r.json()
    check(f"  Intent={data.get('intent')}", data.get("intent") == expected_intent)
    check(f"  Has response", bool(data.get("response_text")))
    print(f"  Response: {data.get('response_text', '')[:80]}...")

# 8. Listings
section("8. FARMER LISTINGS")
r = c.get("/api/farmers/listings", headers=h)
check("Listings endpoint", r.status_code == 200)
listings = r.json()
check(f"Has listings ({len(listings)})", len(listings) > 0)

# 9. B2B flow
section("9. B2B PROCUREMENT")
r = login(c, "buyer@kisanlink.demo", "demo123")
check("Buyer login", r.status_code == 200)
bt = r.json()["access_token"]
bh = {"Authorization": f"Bearer {bt}"}

r = c.get("/api/procurement/requests", headers=bh)
check("Procurement requests", r.status_code == 200)
requests = r.json()
check(f"Has requests ({len(requests)})", len(requests) > 0)
if requests:
    pr = requests[0]
    print(f"  Request #{pr['id']}: {pr['crop_name']} {pr['quantity_kg']}kg status={pr['status']}")

# 10. Aggregation (farmer perspective)
section("10. AGGREGATION (Farmer)")
r = c.get("/api/procurement/aggregations/mine", headers=h)  # farmer token
check("Aggregations endpoint", r.status_code == 200)
aggs = r.json()
check(f"Has aggregations ({len(aggs)})", len(aggs) > 0)
if aggs:
    a = aggs[0]
    print(f"  Aggregation #{a['aggregation_id']}: {a['total_quantity_kg']}kg avg Rs{a['avg_price_per_kg']:.2f}/kg")

# 11. Admin login (needed for shipments + stats + ML)
section("11. ADMIN DASHBOARD")
r = login(c, "admin@kisanlink.demo", "demo123")
check("Admin login", r.status_code == 200)
at = r.json()["access_token"]
ah = {"Authorization": f"Bearer {at}"}

r = c.get("/api/admin/stats", headers=ah)
check("Admin stats", r.status_code == 200)
stats = r.json()
check(f"Users: {stats.get('total_users')}", stats.get("total_users", 0) > 0)
check(f"Farmers: {stats.get('total_farmers')}", stats.get("total_farmers", 0) > 0)
print(f"  Users: {stats['total_users']}, Farmers: {stats['total_farmers']}, Orders: {stats['total_orders']}")

# 12. Shipments (admin sees all)
section("12. SHIPMENTS (Admin)")
r = c.get("/api/admin/shipments", headers=ah)
check("Shipments endpoint", r.status_code == 200)
ships = r.json()
print(f"  Shipments: {len(ships)}")

# 13. Admin ML
section("13. ADMIN ML MODELS")
r = c.get("/api/admin/ml", headers=ah)
check("ML endpoint", r.status_code == 200)
ml = r.json()
check("Has models", len(ml.get("models", [])) > 0)
for m in ml.get("models", []):
    print(f"  {m['model_name']} v{m['version']} active={m['is_active']}")

# 14. RBAC
section("14. RBAC ENFORCEMENT")
r = c.get("/api/admin/stats", headers=h)
check("Farmer blocked from admin", r.status_code == 403)
r = c.get("/api/admin/ml", headers=h)
check("Farmer blocked from ML admin", r.status_code == 403)

# Summary
section("RESULTS")
print(f"  PASSED: {passed}")
print(f"  FAILED: {failed}")
print(f"  TOTAL:  {passed + failed}")
if failed == 0:
    print("\n  ALL CHECKS PASSED")
else:
    print(f"\n  {failed} CHECKS FAILED")
sys.exit(0 if failed == 0 else 1)
