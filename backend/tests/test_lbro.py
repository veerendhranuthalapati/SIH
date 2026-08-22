"""LBRO telemetry integration tests — SDK mocked, never calls real LBRO."""

from unittest.mock import MagicMock, patch

from app.services import lbro as lbro_mod
from app.services.lbro import LBROTelemetryService


def _svc(enabled=True, jwt="test-token"):
    s = LBROTelemetryService()
    with patch.dict("os.environ", {"LBRO_ENABLED": "true" if enabled else "false", "LBRO_JWT": jwt, "LBRO_BASE_URL": "http://unit-test"}):
        s.configure()
    return s


def test_disabled_when_env_false():
    assert _svc(enabled=False).enabled is False


def test_graceful_disable_without_jwt():
    assert _svc(jwt="").enabled is False


def test_event_posted_with_correct_shape():
    s = _svc()
    body = {
        "event_type": "AUTH_LOGIN_FAILURE", "severity": "warning",
        "message": "bad login", "source_ip": "10.0.0.1",
    }
    with patch.object(s.session, "post", return_value=MagicMock(status_code=200, raise_for_status=lambda: None)) as post:
        s._post({**body, "payload": {"application": "KISANLINK", "user_id": 1}})
    _, kwargs = post.call_args
    sent = kwargs["json"]
    assert sent["event_type"] == "AUTH_LOGIN_FAILURE"
    assert sent["payload"]["application"] == "KISANLINK"
    assert "password" not in str(sent)


def test_lbro_failure_never_raises():
    s = _svc()
    with patch.object(s.session, "post", side_effect=Exception("connection refused")):
        s._post({"event_type": "x", "severity": "info", "message": "m", "payload": {}})  # must not raise


def test_record_is_nonblocking_when_disabled():
    s = _svc(enabled=False)
    s.record_security_event("AUTH_LOGIN_SUCCESS", "info", "ok")  # no session, no crash
