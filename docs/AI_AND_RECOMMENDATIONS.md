# AI & Recommendation Engines

All engines are pure functions over typed inputs, unit-tested, and return payloads
with **confidence + explanation**. No external ML service calls; deterministic
baselines chosen deliberately for judge-verifiable behavior.

## 1. Price Forecasting (`ai/price_forecast.py`)
Baseline = trailing moving average + linear trend on recent modal prices.
Outputs expected price, min/max band, trend label, confidence from sample depth.

## 2. Demand Forecasting (`ai/demand_forecast.py`)
Arrivals-based moving average with trend adjustment → demand score (0–100).

## 3. Net Realization (`ai/net_realization.py`)
```
net = price − logistics(distance, qty, rate) − platform_fee(2%)
logistics/kg = distance_km × RATE × bulk_factor ; bulk_factor = clamp(1000/qty, .5, 1)
```
Grade multipliers A=1.0 B=0.9 C=0.8; freshness penalty ≥7d ×0.95, ≥14d ×0.85.
B2B contracts add +₹1.50/kg premium over quoted open-market price.

## 4. Selling Window (`ai/selling_window.py`) & Strategy (`selling_strategy.py`)
Scores sell-now vs hold using price trend × demand × freshness decay; strategy
endpoint returns channel + market + window with narrative.

## 5. Buyer Matching (`ai/buyer_matching.py`)
Ranked by crop/quality fit, quantity coverage, distance, price headroom vs
`max_price_per_kg`, deadline feasibility. Reliability prior fixed at 0.85
(documented limitation).

## 6. Supply Aggregation (`ai/supply_aggregation.py`)
Greedy fill of procurement quantity from matching listings sorted by
distance-adjusted price; produces per-farmer items + weighted avg price +
human-readable plan explanation. Farmer declines re-price the plan server-side.

## 7. Logistics Optimization (`ai/logistics_optimization.py`)
Google OR-Tools VRP: depot → N farm pickups → destination, capacity-constrained,
multi-vehicle, time-window aware (delivery deadline). Returns per-vehicle stop
order, load/utilization, distance, cost, ETA, deadline_met, plus warnings.
Solves <1s for demo scale.

## 8. Regional Market Opportunity Ranking (`ai/market_opportunity.py`) — NEW

**Ranking formula (exposed verbatim in API/UI):**
```
score = w_net·norm(net_realization) + w_demand·demand/100
      + w_logistics·inverted_logistics + w_confidence·confidence
      + w_timing·(trend_factor × reachability_factor)
```
- Weights default `{net:.40, demand:.20, logistics:.15, confidence:.15, timing:.10}`.
  Caller-supplied weights fully replace defaults; zero-total weights → HTTP 422.
- `staleness_factor`: data older than 10 days multiplies confidence by 0.6 and flags.
- Missing price history → synthetic estimate flagged `default_estimate=true`.
- Risk score blends price volatility, staleness, distance; labeled low/medium/high.

**What-If Simulator (`simulate_scenario`)** mirrors net_realization economics:
channel ∈ {b2c, b2b}, optional logistics override, quantity bulk discount,
freshness/grade effects — identical constants shipped to the frontend in
`lib/simulator.ts`.

## Explainability Layer (`ai/explain.py`)
Template narratives assembled from component values ("Highest predicted price…
", "Lowest transport cost…", "Low estimated market risk…") — every ranked item
ships reasons[].

## Evaluation (`ai/evaluation.py`)
Backtest harness computing MAE/MAPE-style metrics for forecasters against held-out
seed history; used in tests to assert baseline accuracy bounds.

## Model Governance
`model_registry.py` versions engine params; `model_interfaces.py` defines the
contract each engine implements so a real ML backend can replace baselines
without touching API code.
