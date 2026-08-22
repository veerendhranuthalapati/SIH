# Data Sources & Provenance

## Current (demo) Sources

| Dataset | Source | Provenance flag |
|---|---|---|
| Market prices (6 APMC markets × crops × 30d) | `services/seed.py` demo generator, realistic seasonal patterns | `source=seed_demo` on every row |
| Farms / users / listings | deterministic seed | n/a |
| Distances | haversine (SQLite) / PostGIS `ST_Distance` (prod) | computed |
| Demand arrivals | seeded synthetic arrivals | computed scores |

Every market price row carries `source`, `latest_price_date`; recommendation
payloads expose `data_stale` and `default_estimate` flags so judges can see
exactly how much of an answer is observed vs estimated.

## Production Connectors (schema-ready, stubbed)

- **AgmarkNet / agmarknet.gov.in** — daily modal/min/max prices per APMC.
  Maps 1:1 onto the existing `MarketPrice` table; ingestion only needs to set
  `source="agmarknet"` and real dates. Staleness + fallback logic already handles
  gaps, late uploads, and missing mandis.
- **eNAM** — live auction references; same schema.
- **BHASHINI** — voice ASR/MT/TTS. Provider abstraction in `app/voice/`;
  `VOICE_PROVIDER=mock` today, `bhashini` + `BHASHINI_API_KEY` switches provider
  without frontend changes.

## Why this design

Judges can audit every number: seed data is deterministic, provenance travels
with each record, and degraded-data behavior (staleness de-weighting, fallback
estimation with low confidence) is exercised by tests rather than promised
in slides.
