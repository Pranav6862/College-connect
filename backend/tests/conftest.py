import os
from pathlib import Path

os.environ["DATABASE_URL"] = os.environ.get(
    "TEST_DATABASE_URL",
    "postgresql://college_connect:local-college-only@127.0.0.1/college_connect_test",
)
os.environ["EVIDENCE_STORAGE"] = str(Path(__file__).resolve().parents[2] / ".cache" / "test-evidence")
import pytest
from fastapi.testclient import TestClient

from backend.app.db import connection, migrate
from backend.app.main import app


@pytest.fixture(autouse=True)
def clean_database():
    from backend.app.rate_limit import _buckets, _lock

    with _lock:
        _buckets.clear()
    assert os.environ["DATABASE_URL"].endswith(
        "_test"
    ), "Tests require a dedicated _test database"
    migrate()
    with connection() as db:
        db.execute("TRUNCATE users CASCADE")


@pytest.fixture
def account():
    def create(email, role="student"):
        client = TestClient(app)
        response = client.post(
            "/api/auth/register",
            json={
                "email": email,
                "password": "TestPassword!2026",
                "name": email.split("@")[0],
            },
        )
        assert response.status_code == 201, response.text
        record = response.json()
        client.headers["X-CSRF-Token"] = record["csrf"]
        if role != "student":
            with connection() as db:
                db.execute(
                    "UPDATE users SET role=%s WHERE id=%s", (role, record["user"]["id"])
                )
        return client, record["user"]["id"]

    return create
