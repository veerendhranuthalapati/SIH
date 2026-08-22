"""LBRO security telemetry integration (non-blocking, fail-open).

Contract (from provided SDK snippet — docs/LBRO_INTEGRATION.md):
    POST {LBRO_BASE_URL}/api/v1/events
    Headers: Authorization: Bearer <JWT>, Content-Type: application/json
    Body: {event_type, severity, message, source_ip?, payload?}

The JWT is NEVER hardcoded; it is read from the LBRO_JWT environment variable.
Telemetry failures are swallowed and logged — KISANLINK must never fail
because LBRO is unavailable.
"""

import logging
import threading
from typing import Any, Optional

import requests

logger = logging.getLogger("kisanlink.lbro")

APP_NAME = "KISANLINK"

# LBRO validates event_type against its own vocabulary
# (apache_log, application_log, auth_failure, brute_force, custom,
#  firewall_event, linux_audit, nginx_log, port_scan, sql_injection, ...).
# We keep KISANLINK's semantic name in payload.event and map onto LBRO's.
LBRO_EVENT_MAP = {
    "AUTH_LOGIN_FAILURE": "auth_failure",
    "AUTH_TOKEN_REJECTED": "auth_failure",
    "SUSPICIOUS_ACTIVITY": "brute_force",
    "RATE_LIMIT_TRIGGERED": "brute_force",
}


class LBROTelemetryService:
    def __init__(self) -> None:
        self.enabled = False
        self.base_url = ""
        self.session: Optional[requests.Session] = None

    def configure(self) -> None:
        import os

        enabled = os.getenv("LBRO_ENABLED", "false").lower() == "true"
        jwt = os.getenv("LBRO_JWT", "").strip()
        self.base_url = os.getenv("LBRO_BASE_URL", "http://13.203.164.225").rstrip("/")
        if not enabled:
            logger.warning("LBRO telemetry disabled (LBRO_ENABLED != true).")
            return
        if not jwt:
            logger.warning("LBRO_ENABLED but LBRO_JWT missing — telemetry gracefully disabled.")
            return
        self.session = requests.Session()
        self.session.headers.update(
            {"Authorization": f"Bearer {jwt}", "Content-Type": "application/json"}
        )
        self.enabled = True
        logger.info("LBRO telemetry enabled -> %s", self.base_url)

    def record_security_event(
        self,
        event_type: str,
        severity: str,
        message: str,
        *,
        user_id: Optional[int] = None,
        user_role: Optional[str] = None,
        source_ip: Optional[str] = None,
        request_path: Optional[str] = None,
        payload: Optional[dict[str, Any]] = None,
        environment: Optional[str] = None,
    ) -> None:
        if not self.enabled or self.session is None:
            return

        import os
        import time

        body = {
            "event_type": LBRO_EVENT_MAP.get(event_type, "custom"),
            "severity": severity,
            "message": message,
            "source_ip": source_ip,
            "payload": {
                "application": APP_NAME,
                "environment": environment or os.getenv("ENVIRONMENT", "development"),
                "event": event_type,
                "user_id": user_id,
                "user_role": user_role,
                "endpoint": request_path,
                **(payload or {}),
            },
        }
        # Fire-and-forget with hard timeout; never blocks or fails the caller.
        thread = threading.Thread(target=self._post, args=(body,), daemon=True)
        thread.start()

    def _post(self, body: dict) -> None:
        assert self.session is not None
        try:
            resp = self.session.post(f"{self.base_url}/api/v1/events", json=body, timeout=2)
            resp.raise_for_status()
            logger.info("LBRO telemetry event published (%s)", body["event_type"])
        except Exception as exc:  # noqa: BLE001 — deliberately broad: fail-open
            logger.warning("LBRO telemetry unavailable; event deferred/dropped (%s)", exc)


service = LBROTelemetryService()


def client_ip(request: Any) -> Optional[str]:
    try:
        fwd = request.headers.get("x-forwarded-for")
        if fwd:
            return fwd.split(",")[0].strip()
        return request.client.host if request.client else None
    except Exception:  # noqa: BLE001
        return None


def user_context(user: Any) -> dict:
    try:
        return {"user_id": getattr(user, "id", None), "user_role": getattr(getattr(user, "role", None), "value", getattr(user, "role", None))}
    except Exception:  # noqa: BLE001
        return {}
