# KISANLINK Data Pipeline

## Market data source (current)
- **Provider:** DemoSeedProvider only. Prices in the demo database are **synthetic seeded values**, generated at seed time.
- **Status:** NOT live. The UI never labels demo prices as real-time.
- **Planned abstraction (specified, not yet implemented):** `MarketDataProvider` interface with `AgmarknetProvider` (data.gov.in AGMARKNET daily mandi prices: min/max/modal price by commodity+market+date) and `DemoSeedProvider` fallback, selected via env (`MARKET_DATA_MODE=live|demo`). Ingestion flow: fetch → validate → normalize to the existing market-price model (+source, source timestamp, retrieval timestamp) → dedupe → serve latest.

## Terminology used
- Demo data is labeled **"Demo market data"** / "estimated" everywhere it appears.
- Correct phrases: "Latest available market price", "Today's mandi price", "Forecast", "Estimated". The product never claims "real-time market price".

## Price freshness fields available today
Recommendation responses include `price_trend`, `confidence`, `data_stale` (>10 days old flag) and `default_estimate` flags from the forecasting layer; the UI surfaces these transparently.

## Forecasting
Deterministic baseline models (`baseline_ma_trend_seasonal@1.0` for price, `baseline_arrivals_trend@1.0` for demand, `baseline_price_demand_freshness@1.0` for selling windows) — model IDs are shown in the market intelligence transparency panel.

## Net realization
`net = expected_price − logistics_cost − transaction_fees`, computed server-side (`app/ai/net_realization.py`). The B2C/B2B channel simulator mirrors the same formula client-side for instant what-if recalculation and labels results as estimates.

## Logistics
OR-Tools routing over depot → pickups → destination with vehicle capacity, multi-pickup consolidation, distance minimization, estimated cost and fleet utilization. Distances are straight-line estimates ("no live tracking"). Not implemented: pickup time windows, delivery deadlines, travel-time modeling, live road conditions.

## Weather
Not yet integrated (see WEATHER_AND_LOGISTICS.md).
