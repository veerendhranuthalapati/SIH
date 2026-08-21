import os
import tempfile

import pytest

_TMP_DIR = tempfile.mkdtemp(prefix="kisanlink_test_")
os.environ["USE_SQLITE"] = "true"
os.environ["SQLITE_PATH"] = os.path.join(_TMP_DIR, "test_kisanlink.db")
os.environ["SECRET_KEY"] = "test-secret-key"

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as c:
        yield c


@pytest.fixture()
def db_session(client):
    """Function-scoped DB session (client fixture ensures app/seed started)."""
    from app.database import SessionLocal

    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()


def login(client: TestClient, email: str, password: str = "demo123") -> str:
    res = client.post("/api/auth/login", data={"username": email, "password": password})
    assert res.status_code == 200, res.text
    return res.json()["access_token"]


@pytest.fixture(scope="session")
def farmer_token(client):
    return login(client, "ravi@kisanlink.demo")


@pytest.fixture(scope="session")
def consumer_token(client):
    return login(client, "consumer@kisanlink.demo")


@pytest.fixture(scope="session")
def admin_token(client):
    return login(client, "admin@kisanlink.demo")
