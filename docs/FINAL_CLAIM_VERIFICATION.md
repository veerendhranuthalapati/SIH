# KISANLINK — Final Claim Verification Matrix

**Date:** 2026-08-27
**Branch:** `feat/market-weather-multilingual` (commit d0a82f7 + fixes)
**Verified by:** Automated golden demo (46/46), unit tests (90/90), manual API inspection

## Legend

| Status | Meaning |
|--------|---------|
| VERIFIED | Claimed and confirmed working end-to-end |
| PARTIAL | Some components exist, but not fully wired |
| DEMO | Works on seed data only, not production-ready |
| MOCKED | Returns canned/regex responses, not real AI |
| NOT IMPLEMENTED | Claimed in presentation, zero code exists |
| OVERCLAIMED | Presentation text goes beyond what code actually does |

---

## 1. Regional Price Intelligence

| Claim | Status | Evidence |
|-------|--------|----------|
| Prices across multiple markets | **VERIFIED** | 6 markets × 3 crops, `GET /api/markets/prices` returns 270 seeded rows |
| Price trend analysis | **VERIFIED** | 7-day MA + linear regression in `price_forecast.py:150-200`, trend direction + % shown |
| Seasonal factors | **VERIFIED** | `seasonal_factor()` in `price_forecast.py` with per-crop monthly multipliers |
| ML price prediction | **VERIFIED** | Random Forest (n=100, depth=8), `models_used.price = "ml_Random Forest (n=100)"` in API |
| ML model trained on real data | **DEMO** | 45-day synthetic seed data; 403 training samples, MAE=0.84, MAPE=4.2% |
| `source='seed_demo'` in response | **VERIFIED** | All seeded rows carry `source=seed_demo`, exposed via API |

## 2. Selling Strategy / Decision Engine

| Claim | Status | Evidence |
|-------|--------|----------|
| Best-market recommendation | **VERIFIED** | `POST /v1/recommendations/selling-strategy` returns ranked alternatives |
| Net realization calculation | **VERIFIED** | Transport cost + platform fee deducted per market, `net_realization_per_kg` |
| Multi-market comparison | **VERIFIED** | Up to 6 markets compared, `alternatives[]` array in response |
| 7-day selling window | **VERIFIED** | `selling_window` with `window_start`, `window_end`, `confidence` |
| What-if simulator | **VERIFIED** | `POST /v1/recommendations/simulate` with quantity/quality/distance inputs |
| Buyer matching (B2B) | **VERIFIED** | `match_buyers()` in `buyer_matching.py`, score + premium calculation |
| `models_used` transparency | **VERIFIED** | After P0 fix: `{"price": "ml_Random Forest (n=100)", "demand": "baseline_arrivals_trend", ...}` |

## 3. Voice Assistant

| Claim | Status | Evidence |
|-------|--------|----------|
| Voice interface exists | **VERIFIED** | `/api/voice/interact` endpoint + Web Speech API in frontend |
| Gemini integration | **PARTIAL** | `gemini_provider.py` uses `google-genai` SDK with function calling; requires live `GEMINI_API_KEY` |
| Function calling (price/sell/order) | **PARTIAL** | 4 tools defined (`get_market_prices`, `get_selling_recommendation`, `get_market_comparison`, `get_order_status`); works when API key present |
| Hindi/regional language support | **PARTIAL** | Regex patterns in `mock_provider.py` handle Hindi; Gemini provider supports multi-language when active |
| Fallback when no API key | **VERIFIED** | `mock_provider.py` regex-based intent detection, always works |
| Real-time speech-to-text | **VERIFIED** | Web Speech API (`speech.ts`) handles browser STT, no server-side ASR |

## 4. Multilingual / i18n

| Claim | Status | Evidence |
|-------|--------|----------|
| 4 languages (EN/HI/KN/TA) | **PARTIAL** | 104 keys × 4 languages in `i18n.tsx`, but only **2/16 pages** use `useI18n()` |
| Language switcher | **PARTIAL** | Present on login + voice pages only |
| RTL support | **NOT IMPLEMENTED** | No RTL layout code; Hindi/Kannada/Tamil are LTR |
| `~250 hardcoded English strings` | **OVERCLAIMED** | farmer, B2B, admin, logistics pages all have hardcoded English |

## 5. Weather Integration

| Claim | Status | Evidence |
|-------|--------|----------|
| Weather-risk awareness | **NOT IMPLEMENTED** | Zero weather code in backend or frontend |
| Weather data feeds | **NOT IMPLEMENTED** | No API calls to weather services, no weather models |
| Weather in selling recommendations | **NOT IMPLEMENTED** | No weather factors in price/demand/window models |
| Presentation claim "Real weather data feeds" | **OVERCLAIMED** | No code whatsoever |

## 6. Supply Chain / Logistics

| Claim | Status | Evidence |
|-------|--------|----------|
| Route optimization | **VERIFIED** | VRP solver in `logistics_optimization.py`, vehicle capacity + time windows |
| Order management | **VERIFIED** | Full CRUD with status transitions, `test_api.py:300-400` |
| Aggregation | **VERIFIED** | `POST /api/procurement/aggregation/{id}/accept` + `/confirm` flow |
| Shipment tracking | **VERIFIED** | Admin can view shipments (`/api/admin/shipments`), 3 seeded |
| B2B procurement | **VERIFIED** | Buyer creates requests, farmer responds, `test_api.py:400-500` |

## 7. Admin Dashboard

| Claim | Status | Evidence |
|-------|--------|----------|
| User/farmer management stats | **VERIFIED** | `/api/admin/stats`: 8 users, 4 farmers, 2 orders |
| ML model registry view | **VERIFIED** | `/api/admin/ml`: 4 baseline models registered |
| RBAC enforcement | **VERIFIED** | Farmer gets 403 on admin endpoints (tested in golden demo) |

## 8. Security

| Claim | Status | Evidence |
|-------|--------|----------|
| No API keys in frontend | **VERIFIED** | Grep found zero `AQ.`, `AIza`, or `sk-` strings in `frontend/src/` |
| `.env` not committed | **VERIFIED** | `.gitignore` includes `.env`, `.env.*`, excludes `.env.example` |
| JWT authentication | **VERIFIED** | OAuth2PasswordRequestForm + python-jose |
| Password hashing | **VERIFIED** | bcrypt via passlib |
| No SQL injection vectors | **VERIFIED** | SQLAlchemy ORM throughout |
| LBRO logging | **VERIFIED** | 2 call sites (login + authz denial), graceful degradation |

## Summary Counts

| Category | Verified | Partial | Demo | Mocked | Not Implemented | Overclaimed |
|----------|----------|---------|------|--------|-----------------|-------------|
| Price Intelligence | 5 | 0 | 1 | 0 | 0 | 0 |
| Selling Strategy | 7 | 0 | 0 | 0 | 0 | 0 |
| Voice Assistant | 3 | 3 | 0 | 0 | 0 | 0 |
| i18n | 0 | 3 | 0 | 0 | 1 | 1 |
| Weather | 0 | 0 | 0 | 0 | 4 | 1 |
| Supply Chain | 5 | 0 | 0 | 0 | 0 | 0 |
| Admin | 3 | 0 | 0 | 0 | 0 | 0 |
| Security | 5 | 0 | 0 | 0 | 0 | 0 |
| **Total** | **28** | **6** | **1** | **0** | **5** | **2** |
