# AI System Architecture

## Overview

KISANLINK AI's artificial intelligence system combines **trained ML models** with **deterministic algorithms** to provide market intelligence for farmers. The system is designed for honest, transparent decision support.

## Architecture Principles

1. **ML where it helps, deterministic where it's correct** — don't force ML on arithmetic
2. **Always have a fallback** — ML model fails → baseline; Gemini fails → regex
3. **No false confidence** — uncertainty is communicated, not hidden
4. **Time-aware validation** — no future leakage in train/val/test splits
5. **Transparent explanations** — every recommendation includes reasoning

## Component Map

```
┌─────────────────────────────────────────────────────────────┐
│                     KISANLINK AI Engine                       │
├─────────────┬──────────────┬──────────────┬─────────────────┤
│  ML Models  │ Deterministic│    Voice     │   Evaluation    │
│  (trained)  │  Algorithms  │   (Gemini)   │   Framework     │
├─────────────┼──────────────┼──────────────┼─────────────────┤
│ Price RF    │ Net Real.    │ Func Calling │ Rolling Origin  │
│ (v1)        │ (arithmetic) │ (tools)      │ Backtest        │
├─────────────┼──────────────┼──────────────┼─────────────────┤
│ Features:   │ Demand       │ Multi-lang   │ MAE/RMSE/MAPE   │
│ 20 lags/    │ (arrivals    │ (EN/HI/KN/   │ vs Naive        │
│ rolling/    │  proxy)      │  TE)         │ Baseline        │
│ calendar    │              │              │                 │
│             ├──────────────┼──────────────┤                 │
│             │ Buyer Match  │ Regex        │                 │
│             │ (weighted    │ Fallback     │                 │
│             │  scoring)    │              │                 │
│             ├──────────────┤              │                 │
│             │ Selling Win  │              │                 │
│             │ (rules ×     │              │                 │
│             │  forecast)   │              │                 │
│             ├──────────────┤              │                 │
│             │ Logistics    │              │                 │
│             │ (VRP/        │              │                 │
│             │  OR-Tools)   │              │                 │
├─────────────┴──────────────┴──────────────┴─────────────────┤
│                    Recommendation Engine                      │
│         (orchestrates all modules into advice)                │
├─────────────────────────────────────────────────────────────┤
│                    Model Registry + Evaluation                 │
│         (version tracking, metrics, comparison)               │
└─────────────────────────────────────────────────────────────┘
```

## ML Models

### Price Forecasting (Trained)

**Model**: Random Forest Regressor (n=100, max_depth=8)
**Performance**: MAE=0.84, MAPE=4.2%, 79% improvement over naive
**Features**: 20 (lags, rolling means, volatility, trend, arrivals, calendar, encoded)
**Validation**: Chronological split (70/15/15), no future leakage

**Pipeline**:
```
Raw prices → Feature engineering → Model prediction → Seasonal adjustment → PriceForecast
```

**Fallback**: `BaselineMovingAverageModel` (7-day MA + trend + seasonal)

### Model Registry

All models tracked in `MLModel` table:
- Version, training date, dataset description
- Hyperparameters, metrics (MAE/RMSE/MAPE)
- Active/inactive status
- Prediction logs in `MLPredictionLog`

## Deterministic Modules

### Net Realization
Arithmetic: `gross_price - logistics_cost - platform_fee`
No ML needed — this is financial calculation.

### Buyer Matching
Weighted scoring: proximity (40%) + quantity fit (30%) + quality match (20%) + price (10%)
Insufficient data for ML (only 1 demo procurement request).

### Selling Window
Time-based scoring: `price_forecast × demand_score × freshness_penalty`
Rules on top of forecast outputs — not a candidate for standalone ML.

### Demand Forecasting
Arrivals ratio: `arrivals_today / avg_arrivals_7day`
Proxy only — no ground truth demand data exists in the system.

### Logistics Optimization
Vehicle Routing Problem solved with Google OR-Tools.
Mathematical optimization, not ML.

## Voice Assistant

**Gemini** acts as the language interface with function calling:
- Understands farmer intent in 4 languages
- Calls KISANLINK backend tools (read-only)
- Formulates natural language responses
- Falls back to regex on API failure

**Security**: All tool execution goes through KISANLINK auth + RBAC.

## Data Flow

```
Seed Data (SQLite)
    ↓
Market Price API (/market-prices/summary)
    ↓
AI Modules (price_forecast, demand, buyer_match, selling_window, net_realization)
    ↓
Recommendation Engine (generate_recommendation)
    ↓
Voice API (/voice/interact) ← Gemini ← Farmer speech
    ↓
Response (text + structured recommendation)
```

## Evaluation Framework

### Rolling-Origin Backtest
- Sliding window: 14-day train, 7-day forecast
- Multiple folds across the dataset
- Aggregated metrics across folds

### Metrics
- **MAE**: Mean Absolute Error (₹/kg)
- **RMSE**: Root Mean Squared Error (penalizes large errors)
- **MAPE**: Mean Absolute Percentage Error (relative)
- **vs Naive**: Improvement over predicting previous day's price

### Files
- `backend/app/ai/evaluation.py` — backtest functions
- `backend/ml/evaluation/` — additional evaluation scripts

## Model Training

```bash
cd backend
python -m ml.training.train_price_model
```

Produces:
- `ml/models/price_forecast_v1.joblib`
- `ml/models/price_forecast_v1_metrics.json`

## Directory Structure

```
backend/
├── app/
│   ├── ai/
│   │   ├── price_forecast.py      # ML + baseline forecasting
│   │   ├── demand_forecast.py     # Arrivals ratio heuristic
│   │   ├── buyer_matching.py      # Weighted scoring
│   │   ├── selling_window.py      # Time-based scoring
│   │   ├── net_realization.py     # Arithmetic calculation
│   │   ├── logistics_optimization.py  # VRP with OR-Tools
│   │   ├── market_opportunity.py  # Composite ranking
│   │   ├── recommendation_engine.py   # Orchestrator
│   │   ├── model_interfaces.py    # ABCs for pluggable models
│   │   ├── model_registry.py      # Version tracking
│   │   └── evaluation.py          # Backtest framework
│   └── voice/
│       ├── provider.py            # VoiceProvider ABC
│       ├── gemini_provider.py     # Gemini + function calling
│       ├── mock_provider.py       # Regex fallback
│       └── __init__.py            # Provider factory
├── ml/
│   ├── features.py                # Feature engineering
│   ├── model_loader.py            # Safe model loading
│   ├── models/                    # Serialized model artifacts
│   ├── training/                  # Training scripts
│   └── evaluation/                # Evaluation scripts
└── tests/
    ├── test_ai_modules.py         # AI module tests
    ├── test_intelligence.py       # Registry/evaluation tests
    └── test_market_opportunity.py # Opportunity API tests
```

## Honest Assessment

### What AI genuinely improves
- **Price forecasting**: ML model 79% better than naive baseline
- **Market ranking**: Transparent weighted scoring
- **Logistics**: OR-Tools VRP optimization
- **Voice**: Natural language interface in 4 languages

### What AI does NOT do
- Predict exact future prices (4.2% MAPE still means error)
- Know real demand (only supply proxy via arrivals)
- Replace farmer judgment (provides data + reasoning)
- Work with real-world data yet (synthetic only)

### Production requirements
1. Real AGMARKNET price feed (not synthetic)
2. Actual demand data (procurement volumes, buyer inquiries)
3. Weather API integration (price driver)
4. Model retraining pipeline (weekly/monthly)
5. A/B testing framework (ML vs baseline in production)
6. Monitoring (drift detection, metric degradation)
