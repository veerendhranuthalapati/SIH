# FINAL PRODUCT READINESS — KISANLINK AI

Status date: SIH 2026 integration pass (data-integrity core).

## What was implemented in this pass

### 1. Canonical produce classification
- New `produce_id` column on `produce_listings`, `market_prices`, `procurement_requests`.
- `app/services/produce_catalog.py` alias map normalizes any user-typed crop to a canonical id.
- `produce_id` equality replaced the old `.ilike()` fuzzy matching in `aggregate` and search.
- Schema auto-upgrade + backfill for existing rows (`app/database.py`).

### 2. Inventory isolation / reservation (B2C ⇄ B2B)
- `available_quantity_kg = quantity_kg - reserved_quantity_kg` shared pool.
- B2C orders and accepted B2B aggregation items both reserve from the same pool.
- Over-reservation → `409`, guarded transactionally; cancellation releases stock.
- A farmer cannot shrink a listing below committed stock.

### 3. Correct grade semantics
- Ordered `GRADE_RANK` (A > B > C); meeting-or-exceeding required grade.
- Removed the lexicographic `quality >= required` bug.

### 4. B2B aggregation correctness
- Greedy selection now trims the final farm to the exact required quantity.
- Caps a single pickup at one vehicle load (5000 kg) — routing always feasible.

### 5. Hardened signup
- `role = admin` rejected on public registration (422).
- Server-side password strength (≥ 8 chars, letters + digits).
- Frontend `/signup` page + `register()` API method; login page links to it.

## Verification
- Backend unit/integration tests: **99 passed** (90 prior + 9 new regression tests for
  admin-block, weak-password, double-sell 409, produce_id classification, availability
  tracking, cancellation release, grade hierarchy, aggregation trimming).
- Golden demo: **46 / 46 passed** against the deployed route surface.
- Frontend: `tsc --noEmit` clean with the new signup page.

## Deferred (out of the data-integrity core scope of this pass)
- Full app-wide i18n rollout (only dashboard pages localized in `I18N_AUDIT.md`).
- Real Gemini voice tool execution (voice is `mock`/basic — see `VOICE_ASSISTANT.md`).
- Live weather integration (fail-open fallbacks only — see `WEATHER_AND_LOGISTICS.md`).
- Logistics **provider selection** UI (shipments auto-assign to an active provider).

## Deployment note
- EC2 backend runs the pre-pass code; the new schema columns and code must be re-deployed
  to `/home/ec2-user/SIH/backend` and the systemd service restarted, then
  `ensure_schema_upgrades` backfills `produce_id`.
- AWS Security Group still needs inbound TCP 8000 opened (user action in console) before
  the Vercel frontend can reach the backend.
