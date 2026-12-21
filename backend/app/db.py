"""
Database access.

Creates the connection pool, applies the idempotent schema migration, and exposes
the `connection()` context manager that every router uses for one transaction.
Pool sizing and the per-request statement timeout are configured here; see
mobile/PERFORMANCE_AND_SCALE.md for the deployment budget.
"""
import os
import threading
from contextlib import contextmanager
from pathlib import Path

from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

_pool = None
_pool_key = None
_lock = threading.Lock()


def pool():
    """Bound connections/queue per worker; never create an unbounded pool."""
    global _pool, _pool_key
    url = os.environ.get("DATABASE_URL")
    if not url:
        raise RuntimeError("Set DATABASE_URL to a PostgreSQL connection string")
    key = (os.getpid(), url)
    with _lock:
        if _pool is None or _pool_key != key:
            if _pool is not None:
                _pool.close()
            maximum = int(os.getenv("DB_POOL_MAX", "8"))
            if not 1 <= maximum <= 64:
                raise RuntimeError("DB_POOL_MAX must be between 1 and 64; budget across workers/replicas")
            candidate = ConnectionPool(
                url, min_size=1, max_size=maximum, max_waiting=32,
                timeout=5, open=False,
                kwargs={"row_factory": dict_row, "connect_timeout": 5},
                check=ConnectionPool.check_connection,
            )
            try:
                candidate.open(wait=True, timeout=10)
            except Exception:
                candidate.close()
                raise
            _pool, _pool_key = candidate, key
        return _pool


def close_pool():
    global _pool, _pool_key
    with _lock:
        if _pool is not None:
            _pool.close()
        _pool, _pool_key = None, None


@contextmanager
def connection():
    # pool.connection commits or rolls back before returning the lease. SET LOCAL
    # prevents one student's transaction timeout leaking into another lease.
    with pool().connection() as db:
        db.execute("SET LOCAL statement_timeout='10s'")
        yield db


def migrate():
    """Apply each SQL file once, tracked in schema_migrations.

    Files are named NNN_name.sql and run in order. A file that has already been
    recorded is skipped, so startup cost stays flat as migrations accumulate. The
    statements themselves remain idempotent, which is what makes an existing
    database safe to upgrade: the first run on old data simply re-applies what is
    already there and records it.
    """
    directory = Path(__file__).resolve().parents[1] / "sql"
    with connection() as db:
        db.execute(
            "CREATE TABLE IF NOT EXISTS schema_migrations("
            "version TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())"
        )
        applied = {
            row["version"]
            for row in db.execute("SELECT version FROM schema_migrations").fetchall()
        }
        for script in sorted(directory.glob("*.sql")):
            if script.name in applied:
                continue
            db.execute(script.read_text())
            db.execute(
                "INSERT INTO schema_migrations(version) VALUES(%s) ON CONFLICT DO NOTHING",
                (script.name,),
            )
