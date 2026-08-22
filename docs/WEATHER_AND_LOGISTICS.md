# Weather & Logistics — Current State and Specification

## Weather risk: NOT yet integrated
Honest status: KISANLINK currently does **not** use weather data in any decision. Nothing in the UI shows a weather score, and none is faked.

### Specified design (to implement)
- `WeatherRiskProvider` abstraction; preferred source: **IMD district/subdivision warnings** (heavy rain, thunderstorm, wind, heat wave), normalized to `NONE | LOW | MODERATE | HIGH | SEVERE` with hazard type, warning window, source and issued-at timestamp.
- Farmer dashboard: compact WEATHER RISK card ("Heavy rainfall expected · Mysuru · next 48h · source IMD") with advisory language only (decision support, never auto-instructions to harvest).
- Market intelligence: weather as ONE weighted factor in ranking (`weights` configurable server-side), never an arbitrary override of economics; explanation strings must name hazard + location + window + impact.
- Logistics: if severe warning overlaps route region/window → "WEATHER ROUTE RISK" banner on affected segments. No live road-closure claims.

## Logistics: what IS actually implemented (verified)
Audited `app/logistics/` OR-Tools planner against the live API:
- ✅ pickup locations + quantities per farmer
- ✅ destination/processor location
- ✅ vehicle capacity constraint (fleet utilization reported, 99.9% in golden demo)
- ✅ multi-pickup consolidation (3 pickups → 1 vehicle)
- ✅ total distance minimization + estimated cost
- ✅ deterministic explanation string returned with every plan
- ❌ NOT implemented: pickup time windows, delivery deadline constraints, travel-time estimates, road-condition/weather penalties

Golden-demo verification (2026-08-22): aggregation of 4,995 kg from 3 farmers → 1 vehicle, Bengaluru Hub → Nanjangud → KR Nagar → Hunsur → Mangalore Processor, 369.6 km, est. cost ₹16,042, utilization 99.9%.

## Perishability / urgency
Not implemented. Selling-window recommendation exists (price×demand×freshness baseline model) but no crop-specific shelf-life urgency levels are claimed anywhere.
