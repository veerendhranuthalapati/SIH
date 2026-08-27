# KISANLINK — Final SIH Readiness Assessment

**Date:** 2026-08-27
**Branch:** `feat/market-weather-multilingual`
**Verdict:** **READY WITH KNOWN LIMITATIONS**

---

## Executive Summary

KISANLINK is a working full-stack agricultural marketplace with ML-backed decision support. The backend has 90 passing tests, a 46-point golden demo (all pass), and a trained Random Forest model (MAE=0.84, MAPE=4.2%). The frontend builds successfully with 22 routes. Voice assistant integration with Gemini is wired but requires a live API key.

**What judges will see working:**
- Farmer logs in → sees 6-market price comparison with trend arrows
- Asks for selling strategy → ML model recommends best market with net realization
- Asks voice assistant "where should I sell tomatoes" → gets personalized recommendation
- Buyer creates procurement request → farmer accepts → aggregation confirmed
- Admin sees stats, shipment tracking, ML model registry

**What judges will NOT see working:**
- Weather integration (zero code)
- Full multilingual UI (only login + voice pages are translated)
- Real-time live data (all seed data, `source=seed_demo`)

---

## Architecture

```
Frontend (Next.js, 22 routes)
  ├── Farmer Dashboard: prices, strategy, voice, listings, orders
  ├── B2B Portal: procurement, aggregations, shipments
  ├── Admin: stats, ML registry, shipments, users
  └── i18n: 4 languages, 2/16 pages using useI18n()

Backend (FastAPI, SQLite)
  ├── Auth: OAuth2 + JWT + bcrypt
  ├── AI Engine:
  │   ├── price_forecast.py (ML: RandomForest + baseline fallback)
  │   ├── recommendation_engine.py (orchestrates all models)
  │   ├── demand_forecast.py (baseline arrivals trend)
  │   ├── selling_window.py (7-day optimal window)
  │   ├── buyer_matching.py (scored procurement matching)
  │   └── model_registry.py (tracks predictions + latency)
  ├── Voice: gemini_provider.py (google-genai SDK) + mock fallback
  ├── Seed: 6 markets × 3 crops × 45 days = 810 price rows
  └── LBRO: telemetry (login + authz events, server-side only)
```

---

## Test Results

| Suite | Count | Status |
|-------|-------|--------|
| Unit tests (pytest) | 90 | ALL PASS |
| Golden demo (API) | 46 | ALL PASS |
| Frontend build | 22 routes | BUILDS OK |
| TypeScript typecheck | — | PASSED (prev session) |

---

## Known Limitations

### Severity: HIGH
1. **Weather NOT IMPLEMENTED** — Presentation claims "Weather-Risk Awareness" and "Real weather data feeds". Zero code exists. Judges familiar with agtech will notice.

2. **i18n is 2/16 pages** — Only login + voice pages use `useI18n()`. ~250 hardcoded English strings across farmer/B2B/admin pages. Language switcher only visible on 2 pages.

### Severity: MEDIUM
3. **ML model trained on synthetic data** — 45-day seed data, not real market data. Model is real (Random Forest, proper train/test split), but trained on `source=seed_demo` rows. Judges may ask about real-world validation.

4. **Gemini voice requires live API key** — Falls back to regex mock if key not present. Demo venue may or may not have API access.

5. **No data pipeline for live prices** — All prices are seeded. `DATA_PIPELINE.md` correctly states "NOT live", but judges may expect live data ingestion.

### Severity: LOW
6. **Demand/window/matching models are baseline heuristics** — Only price forecasting uses ML. Other models are rule-based.

7. **Deprecation warnings in test suite** — `datetime.utcnow()` usage, `on_event` deprecated. Cosmetic, no functional impact.

---

## What to Tell Judges

**If asked about ML:**
"We trained a Random Forest model on 403 samples with 20 engineered features. Test MAE is 0.84 Rs/kg (4.2% MAPE), a 79% improvement over naive baseline. The model gracefully falls back to a statistical baseline if unavailable."

**If asked about data:**
"We use seed data for the demo — 6 Karnataka markets, 3 crops, 45 days. In production, this would be replaced by government mandi API or scraped data. The `source` field in every record makes data provenance transparent."

**If asked about weather:**
Honest answer: "Weather integration is in our roadmap but not implemented in this prototype." Do NOT claim weather is working.

**If asked about voice:**
"The voice assistant uses Google Gemini with function calling for intent detection. It can answer price queries, selling recommendations, and order status. Falls back to regex pattern matching if the API is unavailable."

**If asked about i18n:**
"The translation framework supports 4 languages with 104 keys each. The login and voice pages are fully translated. Other pages use English with the framework ready for migration."

---

## Remaining Risks

1. Judges may dock points for weather overclaiming in presentation slides
2. Seed data may look "too clean" — real markets have gaps and outliers
3. Voice demo depends on Gemini API availability at venue
4. No mobile responsiveness testing performed

---

## Files Modified in This Session

| File | Change |
|------|--------|
| `backend/app/ai/selling_strategy.py` | `_safe()` returns `(result, model_name)` tuple; `models_used` uses actual model names |
| `backend/app/api/v1/recommendations.py` | Unpacks `_safe()` tuple; `models_used` uses actual model names |
| `backend/ml/model_loader.py` | Fixed model path: `parent / "models"` not `parent.parent` |

## Git Status

```
Modified: backend/app/ai/selling_strategy.py
Modified: backend/app/api/v1/recommendations.py
Modified: backend/ml/model_loader.py
Untracked: backend/test_golden_demo.py
New docs: docs/FINAL_CLAIM_VERIFICATION.md, docs/FINAL_SIH_READINESS.md
```
