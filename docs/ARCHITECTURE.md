# KISANLINK AI — Architecture

## System Shape

Modular monolith API + SPA frontend. One deployable backend, one static frontend,
swappable data layer (SQLite dev / PostgreSQL+PostGIS prod).

```
┌───────────────────────────┐        ┌────────────────────────────────────┐
│  Next.js 14 + TS + TW PWA │  HTTP  │  FastAPI (backend/app)             │
│  frontend/src/app         │ ─────► │  api/       REST, JWT+RBAC         │
│   dashboard/{farmer,      │        │  services/  notifications, seed    │
│    consumer,b2b_buyer,    │        │  voice/     BHASHINI-compatible    │
│    logistics,admin}       │        │  ai/        decision engines (15)  │
│  lib/api.ts  lib/sim.ts   │        │  models.py  SQLAlchemy ORM         │
└───────────────────────────┘        └───────┬────────────────────────────┘
                                             │ SQLAlchemy
                              ┌──────────────┴──────────────┐
                              │ SQLite (dev, USE_SQLITE)    │
                              │ PostgreSQL + PostGIS (prod) │
                              └─────────────────────────────┘
```

## Backend Layers

- **api/** — thin controllers: auth, farmers (+listings/profile), markets,
  recommendations (legacy + `/api/v1`), orders, procurement/aggregation/route,
  shipments, notifications, admin, voice.
- **ai/** — pure-Python decision engines, no framework coupling, each unit-tested:
  price_forecast, demand_forecast, buyer_matching, net_realization, selling_window,
  selling_strategy, supply_aggregation, logistics_optimization (OR-Tools VRP),
  market_opportunity (regional ranking + what-if simulator), explain (narratives),
  evaluation (backtest metrics), model_registry/model_interfaces (deterministic
  baseline ML with graceful fallback).
- **services/** — cross-cutting: in-app notification fan-out, idempotent demo seed.

## Key Invariants

1. **Explainability is contractual**: every recommendation payload carries
   confidence, explanation text, and the exact scoring formula used.
2. **Fallbacks never 500**: missing market history → `default_estimate=true` with
   low confidence; stale data (>10d) → flagged and de-weighted (confidence ×0.6).
3. **State machines enforced**: shipment transitions validated server-side
   (`assigned→picked_up→in_transit→delivered`); order status cascades from shipments.
4. **Deterministic seeds**: fresh DB always produces the same demo world.

## Data Flow — B2B Golden Path

```
buyer POST /procurement/requests
  → POST /requests/{id}/aggregate   ai.supply_aggregation greedy plan
  → farmer accept/decline per item  (ownership-checked, plan re-prices on decline)
  → POST /aggregations/{id}/confirm → Order (dedup via _ensure_order)
  → POST /aggregations/{id}/route   OR-Tools VRP; shipments auto-assigned to
                                    first active LOGISTICS user if planner isn't one
  → PATCH /shipments/{id}/status*   state machine; final delivery cascades order
```

## Frontend Conventions

- Server components by default; client components only for interactivity
  (simulator sliders, maps, forms).
- All backend access through `lib/api.ts`; economics constants mirrored in
  `lib/simulator.ts` so UI previews match server math exactly.
- Role-scoped dashboards under `dashboard/{role}`; nav rendered per role.

## Deployment Modes

| Mode | Command | Notes |
|---|---|---|
| Local dev | uvicorn + next dev | SQLite auto-seed |
| Docker | `docker compose up --build` | Postgres+PostGIS, both containers |
| Prod-shaped | gunicorn/uvicorn workers + `next build && next start` | env-driven config |
