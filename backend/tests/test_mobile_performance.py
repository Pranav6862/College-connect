from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager

import pytest
from psycopg.errors import DivisionByZero

from backend.app import profiles
from backend.app.db import connection, pool


def test_bounded_pool_reuses_and_resets_transactions():
    def read(_):
        with connection() as db:
            row = db.execute("SELECT pg_backend_pid() AS pid, pg_sleep(0.01)").fetchone()
            return row["pid"]
    with ThreadPoolExecutor(max_workers=12) as executor:
        pids = set(executor.map(read, range(36)))
    assert len(pids) <= pool().get_stats()["pool_max"]
    with pytest.raises(DivisionByZero):
        with connection() as db:
            db.execute("SELECT 1/0")
    with connection() as db:
        assert db.execute("SELECT 1 AS value").fetchone()["value"] == 1
        assert db.execute("SHOW statement_timeout").fetchone()["statement_timeout"] == "10s"
    with pool().connection() as db:
        assert db.execute("SHOW statement_timeout").fetchone()["statement_timeout"] != "10s"


def test_posts_use_one_authorized_attachment_batch(account, monkeypatch):
    client, _ = account("mobile-performance@example.test")
    for index in range(5):
        response = client.post("/api/posts", json={
            "title": f"Batch test {index}", "description": "Isolated attachment query test",
            "category": "Personal experiment", "skills": ["Python"],
        })
        assert response.status_code == 201
    original = profiles.connection
    queries = []
    class Tracked:
        def __init__(self, db): self.db = db
        def execute(self, statement, params=None):
            queries.append(str(statement))
            return self.db.execute(statement, params)
    @contextmanager
    def tracked():
        with original() as db:
            yield Tracked(db)
    monkeypatch.setattr(profiles, "connection", tracked)
    response = client.get("/api/posts")
    assert response.status_code == 200
    assert len(response.json()) == 5
    assert all(post["files"] == [] for post in response.json())
    assert len(queries) == 2
    assert "post_id=ANY" in queries[1]
