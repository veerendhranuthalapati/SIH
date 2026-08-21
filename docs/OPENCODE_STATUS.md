# KISANLINK AI — Implementation Status (OpenCode)

Date: 2026-08-21
Stage: 4 — transaction lifecycle complete (B2B acceptance, order confirmation, logistics ops, notifications) on top of marketplace + intelligence engine v1 + measured-model layer.

Note: `PROJECT.md` does not exist in the repo. `README.md` is the de-facto project doc.

## Implemented (verified working end-to-end)

### Logistics engine (OR-Tools, route planning MVP — no live GPS claims)
- Multi-vehicle VRP: `optimize_pickup_route` splits loads across `ceil(total/capacity)` vehicles, all served or deterministic nearest-neighbor fallback.
- Outputs per plan: pickup sequence, total distance, estimated cost, fleet utilization %, per-vehicle load/utilization/ETA/deadline flag; warnings when a deadline is missed.
- Validation: missing coordinates and over-capacity single pickups → clear 422 errors.
- `POST /api/v1/logistics/plan` for ad-hoc planning; procurement `/aggregations/{id}/route` now stores the full multi-vehicle payload on shipments (per-farm pickup coords, vehicle ids, ETA).
- Map-based logistics dashboard: SVG mock-map (deterministic, offline) with optional Mapbox static-image underlay via `NEXT_PUBLIC_MAPBOX_TOKEN`; shows pickup points, destination, routes per vehicle, sequence numbers, distance, cost, utilization bars, ETA, deadline badges; explicit "no live GPS tracking" label.

### Intelligence layer upgrade
- Model interfaces (`app/ai/model_interfaces.py`) for price forecasting, demand forecasting, buyer matching, selling-window recommendation + `safe_predict` fallback contract (ML failure never breaks the app).
- Baselines kept as active models: MA+trend+seasonality (price), arrivals-trend index (demand), deterministic rule score (matching), price×demand×freshness argmax (window). GBDT stub ready for XGBoost/LightGBM.
- Evaluation (`app/ai/evaluation.py`), measured at seed time:
  - Price backtest (rolling-origin): MAE 1.267 / MAPE 6.3% / RMSE 1.591 over 126 predictions on demo data.
  - Matching: Precision@3 = 1.0, Recall@3 = 1.0 against proxy labels from hard filters (labeled as proxy).
  - Recommendation simulation: avg net-realization improvement vs highest-gross-price choice (+0.0%) and vs nearest-market choice (+12.93%).
- Model registry tables (`ml_models`, `ml_prediction_logs`): model name/version/training date/metrics/dataset version, per-prediction audit log with confidence/success/errors/latency.
- Explainability (`app/ai/explain.py`): farmer-facing factors only — "Price trend", "Demand", "Distance", "Expected logistics cost", "Harvest timing" with positive/negative/neutral impact; returned as `factors[]` by the v1 strategy endpoint alongside `models_used`.
- Admin ML dashboard (`GET /api/admin/ml` + `/dashboard/admin/ml`): version, measured metrics, prediction counts, confidence distribution buckets, last training date, recent errors, honest disclaimer that metrics are from synthetic demo data.

### Marketplace — B2C/B2B + order system (Stage 2)
- Listing management, server-side browse filters, product detail + farmer profiles, cart/checkout, order tracking timeline.
- B2B opportunities feed with ranked matching; supply aggregation → route → aggregated order → shipments.
- Order statuses pending→confirmed→processing→pickup→in_transit→delivered/cancelled with transition validation and role-based visibility.

### Transaction lifecycle (Stage 3)
- **B2B farmer acceptance**: aggregation plans start `proposed` with per-farmer items `pending`. Farmers list invitations (`GET /procurement/aggregations/mine`) and accept/decline items; declines recompute plan totals (or cancel an emptied plan); buyers notified of every response.
- **Standalone confirmation**: `POST /procurement/aggregations/{id}/confirm` blocks until all farmers respond (409 otherwise) and creates the aggregated order exactly once (`_ensure_order` dedupe). Route optimization reuses the existing order instead of duplicating.
- **Logistics operations**: `GET /shipments/mine` + `PATCH /shipments/{id}/status` with a strict shipment state machine (assigned→picked_up→in_transit→delivered) cascading to the parent order; order becomes delivered only when every shipment is delivered. Logistics providers can only touch their own shipments.
- **Notifications**: table + service + API (list with unread count, mark read, mark all read). Events: aggregation invites/responses, order placement, status changes, in-transit/delivery milestones. Sidebar bell polls every 30s with unread badge and deep links.
- **Farmer sales UI** (`/dashboard/farmer/sales`): incoming orders with earnings breakdown and status timeline.
- **Buyer workflow UI**: aggregate page split into 1 Aggregate → 2 Confirm Order → 3 Optimize Route with live per-farmer response badges.
- **Logistics UI**: per-shipment action buttons (Mark Picked Up / In Transit / Delivered) on the route dashboard.

### Platform (pre-existing, still working)
JWT auth + RBAC, admin analytics/AI logs/users/shipments, voice interface EN/HI/KN (mock provider), OR-Tools logistics optimization, legacy recommendation endpoints.

## Verification performed
- Backend: 48/48 tests pass — AI edge cases (incl. "higher gross price loses on net"), logistics, intelligence/registry/explainability, API auth matrix, aggregation accept→confirm→route flow with dedupe, shipment ownership + cascade, notification delivery/mark-read.
- Frontend: `tsc --noEmit` clean; `next build` succeeds (20 routes); key pages serve 200 on the prod server.
- Live walkthrough: fresh seed → 4 farmers accept a 6,500 kg tomato plan → confirm creates order #1 once → route plans 2 vehicles → shipments walked to delivered → order delivered → buyer notified (in_transit + delivered) → farmer sees invite + confirmation notifications.

## Fixed during this stage
- Next.js build blocker: `useSearchParams` without Suspense (recommend page).
- Timezone-aware client datetimes crashed forecast math; normalized to naive UTC via pydantic validators on all inbound date fields.
- Voice HI template mixed-script typo.

## Partially implemented
- ML forecaster is an interface + stub only (no fitted GBDT model yet — intentional until real data exists).
- Matching P@K/R@K uses proxy relevance labels (hard filters), not human judgments.
- Demand model has no measurable ground truth in demo data (registry says so explicitly).
- Voice TTS returns text-only (no audio URLs).

## Missing / next candidates
- Multilingual voice upgrade: real STT/TTS provider abstraction (currently template-based text pipeline), intent routing to actions.
- AGMARKNET ingestion to replace synthetic seed data.
- Geocoding for procurement target regions (buyer distance currently proxied by farmer coords in matching).
- Payments, reviews/ratings, FPO entities, warehouse/quality verification.
- Alembic migrations (currently `create_all` + lightweight column-add shim; Postgres enum types handled via ALTER TYPE).

## Technical debt
- Deprecated `@app.on_event("startup")` → migrate to lifespan.
- Hardcoded depot/destination in route optimization; hardcoded Bengaluru distance in consumer order logistics pricing.
- N+1 serializers, no pagination; frontend `any` types.
- passlib/bcrypt version warning noise; python-jose unmaintained.
- `kisanlink.db` dev artifact in repo root — add to .gitignore when repo is initialized.
