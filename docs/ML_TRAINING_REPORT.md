# ML Training Report

## Overview

This document describes the machine learning models trained for KISANLINK AI's price forecasting system.

## Dataset

- **Source**: Synthetic seed data (`seed_demo`)
- **Period**: 2026-07-08 to 2026-08-21 (45 days)
- **Markets**: 6 (Bengaluru, Mysuru, Hubballi, Chitradurga, Davanagere, Hyderabad)
- **Crops**: 3 (Tomato, Onion, Potato)
- **Total price rows**: ~810
- **Total feature rows** (after 14-day warmup): 576

## Feature Engineering

20 features per sample, built from raw time series:

| Feature Group | Features |
|---|---|
| Lag values | `lag_1`, `lag_3`, `lag_7`, `lag_14` |
| Rolling means | `ma_7`, `ma_14`, `ma_30` |
| Volatility | `volatility_7` (CV of 7-day window) |
| Trend | `trend_pct` (7-day vs prior 7-day % change) |
| Price range | `price_min_7`, `price_max_7`, `price_range_7` |
| Arrivals | `avg_arrivals_7`, `avg_arrivals_14` |
| Calendar | `day_of_week`, `day_of_month`, `month`, `week_of_year` |
| Encoded | `crop_encoded`, `market_encoded` |

## Training

### Split
- **Chronological** (no future leakage)
- Train: 70% (403 rows, up to Aug 12)
- Validation: 15% (86 rows, Aug 12-17)
- Test: 15% (87 rows, Aug 17-21)

### Candidates

| Model | Val MAE | Val RMSE | Val MAPE | vs Naive |
|---|---|---|---|---|
| Ridge (alpha=1.0) | 0.902 | 1.076 | 4.54% | +74.5% |
| **Random Forest (n=100)** | **0.899** | **1.068** | **4.52%** | **+74.6%** |
| Gradient Boosting (n=100) | 0.948 | 1.131 | 4.75% | +73.2% |

### Winner: Random Forest (n=100, max_depth=8)

### Test Set Performance

| Metric | Value |
|---|---|
| MAE | 0.8355 |
| RMSE | 1.0074 |
| MAPE | 4.20% |
| Improvement over naive | 79.0% |

### Baseline Comparison (Naive: predict previous day's price)
| Metric | Naive | RF Model |
|---|---|---|
| MAE | 3.54 | 0.84 |
| RMSE | 4.16 | 1.01 |
| MAPE | 17.9% | 4.2% |

## Model Artifacts

- `backend/ml/models/price_forecast_v1.joblib` — serialized model
- `backend/ml/models/price_forecast_v1_metrics.json` — full metrics + comparison

## Integration

The ML model is integrated into `backend/app/ai/price_forecast.py`:

1. `forecast_price()` attempts ML prediction first
2. If ML model unavailable or features insufficient, falls back to `BaselineMovingAverageModel`
3. Caller never sees which model was used — same `PriceForecast` output
4. `ml/model_loader.py` provides `load_price_model()`, `predict_with_ml()`, `get_model_info()`

## Honest Assessment

### What ML improves
- **Price forecasting**: 79% improvement over naive baseline, MAPE 4.2%

### What stays deterministic (no ML)
- **Net realization**: Arithmetic (price - logistics - fees)
- **Buyer matching**: Score-based ranking (only 1 demo procurement request)
- **Selling window**: Rules using forecast + demand
- **Demand forecasting**: No ground truth data (arrivals_tons is supply, not demand)
- **Logistics optimization**: VRP with OR-Tools (mathematical optimization)
- **Market opportunity**: Weighted composite scoring

### Limitations
- 810 synthetic data rows — real AGMARKNET data would be needed for production
- 45-day history limits seasonal pattern detection
- No external features (weather, festivals, policy) included
- Model should be retrained with fresh data periodically

## Retraining

```bash
cd backend
python -m ml.training.train_price_model
```

Trains on the full database, saves model + metrics to `ml/models/`.
