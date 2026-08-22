# LBRO Integration — SDK notes, architecture & report

## ⚠ SECURITY INCIDENT (reported per task rule #3)
The provided SDK snippet contained the **real bearer JWT in plaintext** (`proj_…`). It was never committed: stored only in `backend/.env` (git-ignored, verified). Recommend **rotating this token** since it was shared in chat.

## SDK contract (as provided — not invented)
- Transport: plain HTTP POST to `{LBRO_BASE_URL}/api/v1/events`
- Auth: `Authorization: Bearer <JWT>`
- Body: `{event_type, severity, message, source_ip?, payload?}`
- LBRO **validates** event_type; accepted set includes `apache_log, application_log, auth_failure, brute_force, custom, firewall_event, linux_audit, nginx_log, port_scan, sql_injection`
- Responses: 202 with `{id, project_id, …}` on success · 401 invalid key · 422 unknown type
- No batching/retry/buffering in SDK → implemented in our layer

## Architecture
`KISANLINK backend → app/services/lbro.py (LBROTelemetryService) → LBRO`. Frontend never touches LBRO; no `NEXT_PUBLIC_*` secrets. Events sent from a daemon thread (timeout 2 s); every failure is caught and logged as "LBRO telemetry unavailable" — business operations can never fail due to telemetry.

## Configuration (backend/.env, git-ignored)
`LBRO_ENABLED=true|false` · `LBRO_BASE_URL=…` · `LBRO_JWT=<secret>` (never printed/committed). Missing JWT or disabled flag ⇒ graceful disablement with warning at startup.

## Events wired today
- `AUTH_LOGIN_SUCCESS` / `AUTH_LOGIN_FAILURE` — `POST /api/auth/login` (app/api/auth.py)
- `AUTHZ_DENIED` — every `require_roles` 403 (app/deps.py), incl. user id/role/IP/path

Mapping: login failures → LBRO `auth_failure`; suspicious/rate-limit reserved → `brute_force`; all others → `custom` with semantic name in `payload.event`.

## Not integrated (reason)
PASSWORD_RESET_* (no such flow exists), ADMIN_ACTION/DATA_EXPORT/ORDER_* (not yet instrumented — service API ready, one-line calls), NEW_DEVICE/UNUSUAL_LOGIN (no device detection exists — would be fake).

## Correlation
No request-ID middleware existed; events carry user_id/role/endpoint/source_ip + payload context for investigation. Request-ID propagation listed as follow-up.

## Verification (actual results)
- Backend tests: **90 passed** (incl. 5 new: disabled mode, missing-JWT disable, payload shape, failure-never-raises, non-blocking when disabled; mocked SDK — real LBRO never called from unit tests)
- Live end-to-end: real POST with env-loaded JWT → **HTTP 202**, event id `5714b109-91a6-4bdc-ac4e-80e1b32cb888`, project `d256c2af-…` — **LBRO actually received it**
- Failure handling: unit test proves swallowed exceptions; disabled mode keeps app fully functional
