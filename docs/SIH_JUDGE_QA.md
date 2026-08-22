# SIH Judge Q&A — Anticipated Questions

**Q: How is this different from eNAM/AgmarkNet?**
Those are price information portals / auction platforms. KISANLINK is decision
intelligence on top of that data layer: it ranks *where and when to sell* by net
realization (price − logistics − fees), matches bulk supply across farmers,
optimizes multi-stop pickup routes, and explains every number. We consume the
same government price feeds (schema-ready AgmarkNet connector).

**Q: Is the AI a black box?**
No — every recommendation ships confidence, component breakdown, reasons[], and
the ranking formula verbatim. Judges can recompute any row from displayed inputs.

**Q: What if market data is missing or stale?**
Graceful degradation is implemented and tested: >10-day-old data flags
`data_stale` and de-weights confidence ×0.6; missing history produces an explicit
`default_estimate` with low confidence rather than an error or silent guess.

**Q: Why baseline ML instead of deep learning?**
Deterministic, auditable, fast, and accurate enough at demo scale; the model
interface contract (`model_interfaces.py`) lets a real model replace baselines
without API changes. For SIH, explainability beats leaderboard accuracy.

**Q: How does route optimization work?**
Google OR-Tools VRP: capacity-constrained, multi-vehicle, deadline time-windows.
4 pickups solve in <1s; per-vehicle stop order, utilization, ETA, deadline_met.

**Q: Is farmer data secure?**
JWT + role-based access control on every endpoint; ownership checks (verified by
tests: one farmer cannot accept another's invitation, foreign shipments rejected);
bcrypt-hashed passwords; CORS allow-list; no secrets in repo.

**Q: What happens on the buyer side if a farmer declines mid-aggregation?**
The plan re-prices server-side (quantity + weighted average + explanation update)
and continues with remaining farmers; emptying the plan cancels it.

**Q: Voice really works?**
Working mock provider end-to-end today (EN/HI/KN intents → same AI engines),
BHASHINI-compatible abstraction behind `VOICE_PROVIDER` env — swap without
frontend changes.

**Q: Scale path?**
Postgres+PostGIS via docker-compose already supported; OR-Tools scales to fleet
problems; engines are stateless pure functions → horizontal scaling trivial.

**Q: What's not built yet? (honesty list)**
Buyer reliability scoring (fixed prior now), surplus-risk alerts, voice intents
for the newest flows, live AgmarkNet/eNAM ingestion (schema-ready stubs).
All documented in FINAL_SYSTEM_AUDIT.md.

**Q: Demo reproducibility?**
Fresh `kisanlink.db` seeds identically every time; 85 backend tests pass;
step-by-step script in DEMO_RUNBOOK.md with fallbacks table.
