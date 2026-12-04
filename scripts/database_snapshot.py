"""Private PostgreSQL/upload snapshots using the existing psycopg dependency.

Restore refuses a nonempty public schema. Backup requires operator confirmation
that all application writes have stopped. Credentials are never command args.
"""
import argparse
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import subprocess
import tarfile

import psycopg
from psycopg.conninfo import conninfo_to_dict

ROOT = Path(__file__).resolve().parents[1]


def database_settings():
    url = os.environ.get("DATABASE_URL")
    if not url:
        raise ValueError("Load private DATABASE_URL first")
    parameters = conninfo_to_dict(url)
    if not parameters.get("dbname"):
        raise ValueError("DATABASE_URL must specify a database name")
    mapping = {
        "dbname": "PGDATABASE", "user": "PGUSER", "password": "PGPASSWORD",
        "host": "PGHOST", "port": "PGPORT", "sslmode": "PGSSLMODE",
        "sslrootcert": "PGSSLROOTCERT", "sslcert": "PGSSLCERT", "sslkey": "PGSSLKEY",
        "connect_timeout": "PGCONNECT_TIMEOUT", "options": "PGOPTIONS",
        "target_session_attrs": "PGTARGETSESSIONATTRS", "application_name": "PGAPPNAME",
    }
    unknown = parameters.keys() - mapping.keys()
    if unknown:
        raise ValueError("Unsupported connection option(s): " + ", ".join(sorted(unknown)))
    environment = dict(os.environ)
    for key, value in parameters.items():
        environment[mapping[key]] = value
    return url, parameters["dbname"], environment


def restore(path, confirmed):
    if not confirmed:
        raise ValueError("Pass --confirm-empty only for a new, empty destination database")
    if not path.is_file():
        raise ValueError("Snapshot file not found")
    url, database, environment = database_settings()
    with psycopg.connect(url) as db:
        tables = db.execute(
            "SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace "
            "WHERE n.nspname='public' AND c.relkind IN ('r','p') LIMIT 1"
        ).fetchone()
    if tables:
        raise ValueError("Destination has existing tables. Refusing to overwrite or clean it; create a new database instead.")
    subprocess.run(
        ["pg_restore", "--dbname", database, "--no-owner", "--no-privileges", "--exit-on-error", str(path)],
        env=environment, check=True,
    )
    print("Database restored. Keep/restore the matching evidence-files directory, then verify demo logins.")


def backup(destination, confirmed):
    if not confirmed:
        raise ValueError("Stop the API and all other writers first, then pass --confirm-api-stopped")
    url, database, environment = database_settings()
    uploads = Path(os.environ.get("EVIDENCE_STORAGE", str(ROOT / "evidence-files"))).resolve()
    with psycopg.connect(url) as db:
        keys = [row[0] for row in db.execute("SELECT storage_key FROM files").fetchall()]
    if any(not (uploads / key).is_file() for key in keys):
        raise ValueError("A referenced upload is missing. Repair storage before taking a snapshot.")
    destination.mkdir(mode=0o700, parents=True, exist_ok=False)
    dump = destination / "college-connect.dump"
    subprocess.run(
        ["pg_dump", "--dbname", database, "--format=custom", "--no-owner", "--no-privileges",
         "--exclude-table-data=public.sessions", "--file", str(dump)],
        env=environment, check=True,
    )
    dump.chmod(0o600)
    archive = destination / "uploads.tar.gz"
    with tarfile.open(archive, "w:gz") as output:
        if uploads.exists():
            output.add(uploads, arcname="evidence-files")
    archive.chmod(0o600)
    manifest = {
        "created_utc": datetime.now(timezone.utc).isoformat(),
        "session_records_included": False,
        "referenced_uploads": len(keys),
        "files": {path.name: hashlib.sha256(path.read_bytes()).hexdigest() for path in (dump, archive)},
    }
    target = destination / "manifest.json"
    target.write_text(json.dumps(manifest, indent=2) + "\n")
    target.chmod(0o600)
    print("Private database/upload snapshot written. Keep all three files together; no saved sessions were included.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    read = commands.add_parser("restore")
    read.add_argument("--file", type=Path, required=True)
    read.add_argument("--confirm-empty", action="store_true")
    write = commands.add_parser("backup")
    write.add_argument("--output", type=Path, required=True)
    write.add_argument("--confirm-api-stopped", action="store_true")
    args = parser.parse_args()
    try:
        if args.command == "restore":
            restore(args.file, args.confirm_empty)
        else:
            backup(args.output, args.confirm_api_stopped)
    except (ValueError, FileExistsError, FileNotFoundError) as error:
        parser.exit(1, f"Snapshot operation refused: {error}\n")


if __name__ == "__main__":
    main()
