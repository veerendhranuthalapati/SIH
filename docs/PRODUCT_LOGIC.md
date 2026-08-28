# KISANLINK Product Logic

## Canonical produce classification

Every produce item is normalized to a single canonical `produce_id` via
`backend/app/services/produce_catalog.py` (an alias map, e.g. `tomatoes`,
`tamatar` → `Tomato`). Matching, search and aggregation operate on
`produce_id` equality — never fuzzy text, so `Tomato` never matches `Potato`.

- `produce_listings`, `market_prices` and `procurement_requests` store
  `produce_id`.
- `create_listing` / `create_procurement` derive `produce_id` from the aliases
  at write time.
- Schema upgrades (`ensure_schema_upgrades`) add the columns and backfill
  `produce_id` from `crop_name` for existing rows.

## Grade hierarchy

Grades are ordered `A > B > C` (see `GRADE_RANK` in `buyer_matching.py`).
A produced grade satisfies a requirement when it **meets-or-exceeds** the
required grade: an `A` fulfils a `B` or `C` request, but a `B` does not fulfil
an `A` request. String comparison of grades is never used (the old
`quality >= req["quality_grade"]` lexicographic bug is removed).

## B2B matching & aggregation

1. `my_opportunities` ranks open procurement requests against a farmer's
   listings using `match_buyers`, which filters on canonical `produce_id`
   first.
2. `aggregate` queries only listings where `produce_id == required` AND
   `available_quantity_kg > 0`, then `aggregate_supply` greedily selects
   nearest farmers, **trimming the last farm's contribution to exactly the
   quantity required** (no over-collection) and capping a single pickup at one
   vehicle load (5000 kg) so routing stays feasible.
3. When a farmer **accepts** an aggregated item, the accepted quantity is
   reserved against that listing.

## Auth

- Public `POST /api/auth/register`:
  - rejects `role = admin` (422) — admins are provisioned, not self-signed-up;
  - enforces password strength server-side (≥ 8 chars, letters + a digit).
- New farmers can complete a farm profile via `POST /api/farmers/farm`.

## Honesty principle

Prices are synthetic demo data (`source=seed_demo`); the ML forecast
(`models_used.price`) and market recommendations always expose their model
name and data source, and the baseline fallback is deterministic and
explainable. Nothing is presented as a measured claim when no labels exist.
