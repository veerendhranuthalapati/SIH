# KISANLINK AI — Final System Audit

**Date:** 2026-08-22 · **Verdict: READY FOR SIH DEMO**

## Verification Summary

| Check | Result | Evidence |
|---|---|---|
| Backend test suite | **85/85 pass** (53.9s) | `pytest tests/ -q` on SQLite |
| Frontend typecheck | Clean (`tsc --noEmit`) | zero errors |
| Frontend production build | 23 routes compiled | `next build` |
| Golden demo, fresh DB | End-to-end green | see `DEMO_RUNBOOK.md` |
| Secret scan | 0 hardcoded credentials | regex sweep of py/ts/tsx/yml |
| Auth matrix spot checks | 401 anon / 403 wrong-role / 401 forged token | live API probes |

## Critical Defect Found & Fixed During Audit

**P1 — Orphaned shipments when buyer runs route optimization**
- *Symptom:* `/procurement/aggregations/{id}/route` called by a B2B_BUYER created
  shipments with `logistics_provider_id = NULL`. No logistics user could claim them
  ("Not your shipment" on every status transition), so the fulfillment flow dead-ended.
- *Impact:* the golden demo's route step is triggered from the buyer UI; any fresh
  deployment would have hit this.
- *Fix:* deterministic auto-assignment to the first active LOGISTICS user when the
  caller is not logistics themselves (`backend/app/api/procurement.py`).
- *Regression coverage:* `tests/test_api.py::test_route_as_buyer_auto_assigns_logistics_provider`.
- *Live verification:* fresh-database run — buyer-triggered route produced 4
  provider-assigned shipments, all walked to delivered, order cascaded to DELIVERED.

## Known Limitations (documented, non-blocking)

1. **Buyer reliability score not implemented.** Buyer matching uses a fixed
   reliability prior (0.85). Listed as future work; does not affect ranking correctness.
2. **Surplus-produce risk alerts & voice intents for new flows not implemented.**
   Voice covers the existing recommendation flows in EN/HI/KN via the mock BHASHINI
   provider; market-opportunity/simulator intents are future work.
3. **Market price data is seed/demo provenance** (`source=seed_demo`). AgmarkNet /
   eNAM connectors are stubbed behind the same schema; staleness detection and
   fallback estimation activate when data ages >10 days.
4. **Route depot/destination are fixed demo constants** (Bengaluru Hub → Mangalore
   Processor). The optimizer itself is fully parameterized.
5. **SQLite dev mode** lacks PostGIS; distance uses haversine in Python. Docker
   compose provides PostGIS for production parity.
6. Deprecation warnings (`datetime.utcnow()`) present but harmless on current stack.

## Security Posture

- JWT auth with role claims; RBAC enforced per-endpoint via `require_roles`.
- Ownership checks on aggregation items, shipments, orders (verified by tests:
  intruder accept → 403, foreign shipment transition → "Not your shipment").
- CORS restricted to localhost origins by default (`CORS_ORIGINS`).
- `.gitignore` covers `*.db`, `*.log`, `.env*`, `venv`, `node_modules`, `.next`;
  only placeholder `.env.example` files are tracked.
- Passwords hashed (passlib/bcrypt); demo accounts use `demo123` and are seeded
  only in demo data.

## Performance Notes

- Full backend suite (85 integration tests through TestClient) in ~54s.
- Route optimization (4 pickups, 2 vehicles) solves in <1s with OR-Tools.
- Market opportunity ranking over 6 markets: single-digit milliseconds after
  forecast cache warm-up.

## Artifact Hygiene

Runtime artifacts (`kisanlink.db`, `uvicorn*.log`, `next*.log`) exist locally for
the live server but are gitignored and absent from `git ls-files`.
