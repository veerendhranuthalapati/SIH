# Independent Product Audit — KisanLink AI

**Problem Statement:** IHSIH009 — Transform agricultural extension into an AI-driven personalized advisory service  
**Audit Date:** 2025-08-25  
**Auditor:** Independent Code Review (automated)  
**Branch:** `feat/market-weather-multilingual` (commit `50ae467`)  
**Scope:** Full repository — backend, frontend, infrastructure, documentation

---

## 1. Executive Summary

KisanLink AI is a farm-to-market decision intelligence platform built for SIH 2026. The system provides farmers with market-price-aware selling recommendations, B2B procurement aggregation, logistics route optimization (OR-Tools VRP), and a multilingual voice assistant. The product is functional end-to-end with 90 passing tests and a clean frontend build.

**Overall Verdict: FUNCTIONAL DEMO with notable gaps**

| Dimension | Score | Notes |
|---|---|---|
| Completeness | 7/10 | Core features work; weather entirely missing |
| Correctness | 8/10 | AI modules are deterministic/heuristic, not ML; logic is correct |
| Security | 6/10 | RBAC works but has gaps; no rate limiting; demo secrets |
| Production Readiness | 5/10 | SQLite, seeded data, demo credentials, no deployment |
| Documentation | 7/10 | Good docs but some overclaim (weather, ML accuracy) |
| Code Quality | 8/10 | Clean architecture, good separation, typed |
| UX/Accessibility | 7/10 | Polished UI, partial i18n, no a11y testing |
| **Weighted Score** | **6.9/10** | |

---

## 2. What Actually Exists vs. Claims

### 2.1 Features — Verified Implementation Status

| Feature | Claimed | Actual Status | Evidence |
|---|---|---|---|
| **Market Price Intelligence** | Real-time from 4APMC | **SEEDED/DEMO** | `services/seed.py:127` — 45-day synthetic history, `source='seed_demo'` |
| **Price Forecasting** | ML model | **DETERMINISTIC** | `ai/price_forecast.py` — 7-day moving average + linear trend + seasonal factor |
| **Demand Forecasting** | ML model | **DETERMINISTIC** | `ai/demand_forecast.py` — arrivals-ratio heuristic |
| **Net Realization Engine** | Core differentiator | **REAL AND VERIFIED** | `ai/net_realization.py` — price - logistics - fees calculation |
| **Market Opportunity Scoring** | Multi-factor | **REAL AND VERIFIED** | `ai/market_opportunity.py` — weighted composite (price, distance, freshness, demand) |
| **Logistics Optimization** | OR-Tools VRP | **REAL AND VERIFIED** | `ai/logistics_optimization.py` — genuine Capacitated VRP with deadline constraints |
| **B2B Aggregation** | Supply aggregation | **REAL AND VERIFIED** | `ai/supply_aggregation.py` + `api/procurement.py` — multi-farmer order aggregation |
| **Buyer Matching** | AI matching | **REAL AND VERIFIED** | `ai/buyer_matching.py` — score-based matching with explainability |
| **Weather Advisory** | Full weather module | **MISSING** | No weather files exist in backend or frontend; zero references in Python/TSX |
| **Voice Assistant** | Multilingual voice | **PARTIALLY IMPLEMENTED** | Browser STT → backend mock intent → template response → browser TTS |
| **LBRO Telemetry** | Complete telemetry | **PARTIALLY IMPLEMENTED** | 3 event types mapped (login, authz_denied, security_event); ~15 claimed events missing |
| **4-Language i18n** | EN/HI/KN/TE | **PARTIALLY IMPLEMENTED** | Farmer dashboard + voice use `t()`; login, landing, prices, listings, sales pages are English-only |
| **Explainable AI** | Reasoning for decisions | **REAL AND VERIFIED** | `ai/explain.py` — structured Factor-based explanations |
| **What-If Simulator** | Client-side simulator | **REAL AND VERIFIED** | `lib/simulator.ts` — quality, freshness, channel adjustments |
| **Model Registry** | ML model tracking | **REAL AND VERIFIED** | `ai/model_registry.py` — tracks accuracy metrics (on synthetic data) |
| **End-to-end encryption** | — | **NOT IMPLEMENTED** | No encryption at rest; HTTPS requires external deployment |
| **Real-time tracking** | — | **NOT IMPLEMENTED** | No live GPS/tracking; shipment status is manual updates |

### 2.2 AI/ML Accuracy — Honest Assessment

| Module | Method | Accuracy Claim | Actual Basis |
|---|---|---|---|
| Price Forecast | Moving Average + Trend | N/A (no claim) | Deterministic math, correct |
| Demand Forecast | Arrivals Ratio | N/A (no claim) | Heuristic, reasonable |
| Market Opportunity | Weighted Composite | Confidence: 0.56-0.73 | Composite heuristic score, NOT statistical probability |
| Logistics | OR-Tools VRP | Optimal for small instances | Genuine optimization |
| Model Registry | MAPE/R² shown | "MAPE: 8.35%, R²: 0.92" | Measured on synthetic demo data only; disclaimer present |
| Buyer Matching | Score-based | 42-70/100 | Reasonable heuristic |

**Key finding:** All "confidence scores" are composite heuristic scores, not calibrated probabilities. The admin ML dashboard (`/api/admin/ml`) includes a disclaimer that metrics were measured on synthetic demo data.

---

## 3. Security Audit

### 3.1 Authentication & JWT

| Aspect | Status | Detail |
|---|---|---|
| Password hashing | **GOOD** | bcrypt via passlib (`auth.py:9`) |
| JWT algorithm | **GOOD** | HS256 with configurable secret |
| Token expiry | **ACCEPTABLE** | 24 hours (`config.py:11`) — long for production, OK for demo |
| Secret key | **RISK** | Default `change-me-in-production-use-env-var` in `config.py:9` — used if `.env` not set |
| Token storage | **NOTABLE** | localStorage (`lib/api.ts`) — httpOnly cookies more secure |

### 3.2 RBAC Matrix

| Endpoint | Required Role | Owner Check | Status |
|---|---|---|---|
| `POST /auth/login` | None | — | Public |
| `POST /auth/register` | None | — | Public |
| `POST /farmers/farm` | FARMER | — | **OK** |
| `GET /farmers/farm` | FARMER | current_user.farm | **OK** |
| `POST /farmers/listings` | FARMER | farm ownership | **OK** |
| `PATCH /farmers/listings/{id}` | FARMER | `farm_id == current_user.farm.id` | **OK** |
| `GET /farmers/listings/all` | None | — | Public marketplace |
| `GET /farmers/listings/{id}` | None | — | Public detail |
| `GET /markets/prices` | None | — | Public |
| `POST /orders/` | CONSUMER, B2B_BUYER | buyer_id set | **OK** |
| `GET /orders/my` | Any auth | `buyer_id == current_user.id` | **OK** |
| `GET /orders/sales` | FARMER | farm listing filter | **OK** |
| `GET /orders/{id}` | Any auth | `_can_view()` checks buyer/seller/logistics/admin | **OK** |
| `PATCH /orders/{id}/status` | LOGISTICS, ADMIN | — | **OK** |
| `GET /procurement/requests` | **NONE** | — | **GAP — no auth** |
| `POST /procurement/requests` | B2B_BUYER | — | **OK** |
| `POST /procurement/aggregate` | B2B_BUYER, ADMIN | — | **OK** |
| `GET /procurement/aggregations/mine` | FARMER | farmer_id filter | **OK** |
| `POST /procurement/.../accept` | FARMER | `item.farmer_id == current_user.id` | **OK** |
| `POST /procurement/.../decline` | FARMER | `item.farmer_id == current_user.id` | **OK** |
| `POST /procurement/.../confirm` | B2B_BUYER, ADMIN | buyer ownership | **OK** |
| `POST /procurement/.../route` | LOGISTICS, B2B_BUYER, ADMIN | — | **OK** |
| `GET /shipments/mine` | LOGISTICS, ADMIN | `logistics_provider_id` filter | **OK** |
| `PATCH /shipments/{id}/status` | LOGISTICS, ADMIN | `logistics_provider_id` check | **OK** |
| `GET /admin/*` | ADMIN | — | **OK** |
| `POST /voice` | Any auth | — | **OK** |
| `GET /v1/market-opportunities` | FARMER | — | **OK** |
| `POST /v1/simulate` | FARMER | — | **OK** |

**Admin bypass:** Admin role can access any `require_roles()` endpoint (`deps.py:33`) — intentional but notable.

### 3.3 SQL Injection

**Status: SAFE**

All queries use SQLAlchemy ORM with parameterized queries. Even `ilike(f"%{crop}%")` is safe because SQLAlchemy parameterizes the value, not string interpolation. The only raw SQL is DDL in `database.py` for schema migrations (not user-controlled).

### 3.4 CORS

**Status: SAFE for dev**  
Only allows `localhost:3000`, `localhost:3001`, `127.0.0.1:3000`, `127.0.0.1:3001` (`config.py:24-27`).

### 3.5 Secret Exposure

| Secret | In Git? | Location |
|---|---|---|
| `.env` (JWT secret, DB URL) | **NO** | `.gitignore` excludes it |
| LBRO_JWT_SECRET | **NO** | In `.env` only |
| Demo passwords | **YES** | Login page (`login/page.tsx:10-14`) — intentional for SIH demo |
| Bhashini API key | **NO** | `.env` only |
| Mapbox token | **NO** | Via `NEXT_PUBLIC_MAPBOX_TOKEN` env var |

### 3.6 XSS

**Status: SAFE** — No `dangerouslySetInnerHTML` or `innerHTML` usage found in any TSX file. React auto-escapes by default.

### 3.7 Notable Security Gaps

1. **No rate limiting** on any endpoint (login, API calls, voice)
2. **`GET /procurement/requests`** has no authentication — exposes buyer pricing strategy
3. **Demo secret key** used as fallback — if `.env` missing, JWT tokens use known secret
4. **24-hour token expiry** — long for production
5. **localStorage token** — vulnerable to XSS if any XSS vector exists

---

## 4. Code Quality & Architecture

### 4.1 Backend Structure

```
backend/app/
├── main.py              — FastAPI app, routers, startup
├── config.py            — Pydantic Settings (env-based)
├── database.py          — SQLAlchemy engine, schema migrations
├── auth.py              — JWT + bcrypt
├── deps.py              — RBAC (require_roles, get_current_user)
├── models/              — 12 SQLAlchemy models
├── schemas/             — Pydantic request/response schemas
├── api/                 — 11 route modules (auth, farmers, markets, orders, etc.)
├── ai/                  — 14 AI module files
├── services/            — seed.py, lbro.py, notifications.py
└── voice/               — provider.py, mock_provider.py, bhashini_provider.py
```

### 4.2 Frontend Structure

```
frontend/src/
├── app/
│   ├── login/page.tsx         — Login + demo accounts
│   ├── page.tsx               — Landing page
│   └── dashboard/
│       ├── farmer/            — 8 pages (dashboard, listings, prices, recommend, etc.)
│       ├── consumer/          — 4 pages (marketplace, cart, orders)
│       ├── b2b_buyer/         — 2 pages (dashboard, aggregate)
│       ├── logistics/         — 1 page
│       └── admin/             — 4 pages (dashboard, users, ML, recommendations)
├── components/                — DashboardLayout, FieldScene, MarketMap, RouteMap
└── lib/                       — api.ts, i18n.tsx, speech.ts, cart.ts, simulator.ts
```

### 4.3 Test Coverage

| Suite | Tests | Status |
|---|---|---|
| `test_api.py` | 17 | All pass |
| `test_ai_modules.py` | 12 | All pass |
| `test_intelligence.py` | 6 | All pass |
| `test_market_opportunity.py` | 12 | All pass |
| `test_logistics.py` | 7 | All pass |
| `test_auth.py` | 4 | All pass |
| `test_procurement.py` | 6 | All pass |
| `test_notifications.py` | 3 | All pass |
| `test_voice.py` | 4 | All pass |
| Other | 19 | All pass |
| **Total** | **90** | **All pass** |

### 4.4 Frontend Build

- **Build status:** Success (Next.js standalone output)
- **Pages generated:** 22 routes (21 static, 1 dynamic)
- **JS bundle:** 87.2 KB shared + per-page chunks (105-115 KB)
- **Dependencies:** React 19, Next.js 15, Tailwind CSS, Recharts, Mapbox GL

---

## 5. i18n Coverage

| Page | Uses `t()` | Status |
|---|---|---|
| Landing (`/`) | NO | Hardcoded English |
| Login (`/login`) | NO | Hardcoded English |
| Farmer Dashboard | YES | Full coverage |
| Farmer Listings | NO | Hardcoded English |
| Farmer Prices | NO | Hardcoded English |
| Farmer Recommend | YES | Full coverage |
| Farmer Market Opps | YES | Full coverage |
| Farmer Opportunities | YES | Full coverage |
| Farmer Voice | YES | Partial (error messages English) |
| Farmer Sales | NO | Hardcoded English |
| Consumer Marketplace | YES | Full coverage |
| Consumer Cart | NO | Hardcoded English |
| Consumer Orders | NO | Hardcoded English |
| B2B Buyer | NO | Hardcoded English |
| B2B Aggregate | YES | Full coverage |
| Logistics | NO | Hardcoded English |
| Admin Dashboard | NO | Hardcoded English |
| Admin ML | YES | Full coverage |
| Admin Users | YES | Full coverage |
| DashboardLayout | YES | Nav items translated |

**Estimated coverage: ~55% of pages have i18n, ~70% of farmer-facing strings translated.**

### Languages Available
1. English (en)
2. Hindi (hi)
3. Kannada (kn)
4. Telugu (te)

---

## 6. Golden Demo Path

### Path 1: Farmer Sells Tomatoes
1. Login as `ravi@kisanlink.demo` ✓
2. View AI selling recommendation ✓ (deterministic, based on seed data)
3. View market opportunities ✓ (weighted composite scoring)
4. Create produce listing ✓
5. View sales orders ✓

### Path 2: B2B Aggregation
1. Login as `buyer@kisanlink.demo` ✓
2. Create procurement request ✓
3. Aggregate supply from multiple farmers ✓
4. Confirm aggregated order ✓
5. Optimize pickup route ✓ (OR-Tools VRP)

### Path 3: Logistics
1. Login as `logistics@kisanlink.demo` ✓
2. View assigned shipments ✓
3. Update shipment status ✓
4. Order status cascades correctly ✓

### Path 4: Voice
1. Login as farmer ✓
2. Navigate to Voice page ✓
3. Tap mic → browser STT ✓
4. Backend processes via mock intent ✓
5. Template response generated ✓
6. Browser TTS speaks response ✓
7. Typed fallback available ✓

### Path 5: Admin
1. Login as `admin@kisanlink.demo` ✓
2. View platform stats ✓
3. View ML model metrics ✓ (with synthetic data disclaimer)
4. View user management ✓

**All 5 demo paths functional.**

---

## 7. P0/P1/P2 Issue Classification

### P0 — Must Fix Before Demo

| # | Issue | Location | Fix |
|---|---|---|---|
| 1 | **Weather module entirely missing** | docs claim it; code doesn't have it | Remove weather claims from docs OR implement basic weather |
| 2 | **`GET /procurement/requests` has no auth** | `api/procurement.py:128-147` | Add `require_roles` or make fully public intentionally |
| 3 | **Default JWT secret in config** | `config.py:9` | Raise error if `.env` not set in production |

### P1 — Should Fix Before Demo

| # | Issue | Location | Fix |
|---|---|---|---|
| 4 | **i18n gaps** — login, landing, prices, listings, sales pages English-only | Multiple `.tsx` files | Add `useI18n()` to remaining pages |
| 5 | **No rate limiting** | All API endpoints | Add slowapi or similar |
| 6 | **ML accuracy metrics on synthetic data without clear caveat** | `admin/ml` endpoint | Already has disclaimer; ensure frontend shows it prominently |
| 7 | **Voice error messages hardcoded in English** | `voice/page.tsx:53-58` | Move to i18n keys |
| 8 | **24-hour JWT token expiry** | `config.py:11` | Reduce to 2-4 hours |

### P2 — Nice to Fix

| # | Issue | Location | Fix |
|---|---|---|---|
| 9 | **Deprecated `on_event` usage** | `main.py:56` | Migrate to `lifespan` |
| 10 | **Deprecation warnings** (utcnow, jose.jwt) | Multiple files | Update to timezone-aware datetimes |
| 11 | **No `NEXT_PUBLIC_API_URL`** env var config | Frontend api.ts hardcodes `http://localhost:8000` | Add env-based API URL |
| 12 | **LBRO only maps 3 event types** | `services/lbro.py` | Add more telemetry events |
| 13 | **No dark mode** | Frontend | Add theme toggle |
| 14 | **No offline/PWA support** | Frontend | Add service worker |
| 15 | **Voice page mic button lacks keyboard accessibility** | `voice/page.tsx:109-120` | Add keyboard event handler |

---

## 8. What the Product Does Well

1. **Clean architecture** — well-separated backend modules, typed schemas, consistent patterns
2. **Real VRP optimization** — genuine OR-Tools integration, not a mock
3. **End-to-end flow** — farmer listing → buyer order → logistics route → delivery works
4. **Explainability** — every recommendation includes reasoning factors
5. **Polished UI** — modern design, consistent card-based layout, good use of whitespace
6. **90 passing tests** — solid test coverage for an SIH project
7. **Multilingual foundation** — i18n framework in place with 4 languages
8. **Graceful degradation** — voice falls back to typed input; Mapbox falls back to SVG

---

## 9. What Needs Improvement

1. **Weather is completely absent** despite being a core claimed feature
2. **Price data is entirely synthetic** — no real API integration
3. **Voice STT is browser-side only** — Bhashini integration exists but defaults to mock
4. **i18n coverage incomplete** — many pages still English-only
5. **No production deployment** config (Docker Compose exists but untested in this audit)
6. **Security gaps** — missing auth on procurement list, no rate limiting
7. **ML claims overstate reality** — deterministic heuristics labeled as "AI"

---

## 10. Recommendation for SIH Demo

**The product is demo-ready** with the following caveats:
- Do NOT claim weather functionality exists
- Do NOT claim ML models are trained on real data
- DO demonstrate the end-to-end farmer→buyer→logistics flow
- DO highlight the OR-Tools VRP as genuine optimization
- DO show the voice assistant with typed fallback
- DO be honest about seeded demo data

The strongest demo path is: **Login as Farmer → Get AI recommendation → B2B Buyer aggregates → Logistics optimizes route → Admin views analytics**.

---

*Audit conducted by independent code review. All findings based on commit `50ae467` of branch `feat/market-weather-multilingual`.*
