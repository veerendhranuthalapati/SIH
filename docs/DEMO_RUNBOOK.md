# KISANLINK AI — Demo Runbook (SIH Judging)

**Total time: ~12 minutes.** All accounts use password `demo123`.

## 0. Pre-flight (before judges sit down)

```bash
# Terminal 1 — backend (fresh DB each time for a clean story)
cd backend
del kisanlink.db          # Windows; rm on Linux/Mac
venv\Scripts\python -m uvicorn app.main:app --port 8000
# wait for "KISANLINK started" and seeding log

# Terminal 2 — frontend
cd frontend
npm run dev               # http://localhost:3000

# Smoke check
curl http://localhost:8000/api/health        # {"status":"ok",...}
```

## 1. The Hook — "Where should I sell?" (3 min)

Login → **ravi@kisanlink.demo**

1. Farmer dashboard shows Ravi's farm, listings, notifications.
2. Open **Market Opportunities**: 1,500 kg Grade-A Tomato from Mysuru.
   - Ranked table: **Hyderabad #1** (₹24.11/kg expected, ₹22.50/kg net, 92% confidence),
     Mysuru #2 (closest, cheapest logistics), Bengaluru #3…
   - Point out **every column is explained**: expected price, distance, logistics/kg,
     fees, net realization, confidence, data freshness.
   - Show the **ranking formula printed verbatim** in the UI — nothing is a black box.
3. Open the **What-If Simulator** on the same page:
   - Scenario B2C @ ₹24 in Hyderabad vs B2B contract @ ₹27 (+₹1.50/kg premium,
     ₹3/kg logistics): net swings from ~₹36,000 to **₹40,860**.
   - Toggle quantity to bulk → logistics discount factor kicks in visibly.
4. Voice tab: ask *"Where should I sell my tomatoes?"* (EN/HI/KN) → spoken answer.

> Narration line: *"Every rupee is traceable — price minus logistics minus fees,
> with confidence and data age attached."*

## 2. Consumer side (2 min)

Login → **consumer@kisanlink.demo** — browse listings, open a listing detail
(farmer profile, quality grade), add to cart, place order.

## 3. B2B aggregation (4 min)

Login → **buyer@kisanlink.demo**

1. Create procurement request: 5,000 kg Tomato, Grade A, Karnataka, max ₹28.
2. Run **Aggregate Supply** → greedy plan across Ravi + Farmers A/B/C
   (~6,500 kg, weighted avg price, per-farmer invitations sent).
3. (Optional cutaway) Login as a farmer → invitation appears in Opportunities → accept.
4. Back as buyer: all accepted → **Confirm** → Order created (~₹150,000).
5. Click **Optimize Route** → OR-Tools VRP: 2 vehicles, ~684 km, ~65% utilization,
   deadline met per vehicle.

## 4. Fulfillment cascade (2 min)

Login → **logistics@kisanlink.demo**

1. Shipments are already assigned (auto-assignment when the buyer plans).
2. Advance one shipment: picked up → in transit → delivered.
   Buyer + farmer notifications fire at each hop.
3. Delivering all shipments flips the order to **DELIVERED** automatically.

## 5. Admin analytics close (1 min)

Login → **admin@kisanlink.demo** — user counts, order volume, revenue,
recommendation log. End on: *"One platform: WHAT to grow, WHERE/WHEN to sell,
WHO buys, HOW it moves — every decision with an explanation."*

## Fallbacks

| Failure | Mitigation |
|---|---|
| Backend won't start | delete `backend/kisanlink.db`, restart (re-seeds) |
| Port 8000 busy | `Get-NetTCPConnection -LocalPort 8000 \| % { Stop-Process -Id $_.OwningProcess -Force }` |
| Frontend build issue | demo API directly via `/docs` (Swagger) |
| Live API slow | pre-run steps once; responses are deterministic |
