# PostgreSQL, uploads, private backups and safe demo resets

## Connection and storage layout

- Backend reads private `DATABASE_URL` and connects using psycopg. The database role/password is separate from application user emails/passwords.
- PostgreSQL stores users, salted password hashes, hashed sessions, profiles, posts, projects, roles/memberships, learning records, moderation history and file metadata.
- Actual uploaded bytes live under `EVIDENCE_STORAGE` (the extracted root's `evidence-files/` in the Mac guide). SQL `files.storage_key` identifies opaque filenames; no public static upload directory is served. Downloads pass through authenticated ownership/visibility/moderation checks.
- Models are cached separately under `MODEL_CACHE`. They are not user records or uploaded evidence and are not included in the source ZIP; retain or download the model cache separately for offline demonstrations.
- A source-only download cannot capture a running PostgreSQL data directory. The included custom-format `backups/college-connect.dump` and matching root `evidence-files/` are the portable demonstration snapshot.

The delivered `backups/SNAPSHOT_METADATA.json` records the dump hash and each matching root upload hash. Checksum files such as `DOWNLOAD_MANIFEST.sha256` belong to a packaged download, not to the repository; regenerate them from a release archive when one is built.

## Privacy

The snapshot contains account password hashes and application records, and uploads can be private. Keep the ZIP/backups on private storage with access restrictions; do not commit them to a public repository or share them as a public website. `.gitignore` excludes `backups/`, `evidence-files/` and private `.env.local`, but deliberate ZIP creation includes the private snapshot for its owner.

Included dumps exclude saved `sessions` rows. Restored users must sign in again, rather than inheriting another browser's live sessions. This does not anonymize account records or remove their password hashes. Demo passwords remain public development credentials by design; use a fresh non-demo DB for production.

## Restore the included ZIP snapshot on a fresh Mac

First complete the setup steps in the [project README](../README.md#setup): install PostgreSQL 17, Python and Node, create an **empty DB owned by the application role**, install dependencies and load the private configuration:

```bash
cd "$HOME/Downloads/College-Connect"
source .venv/bin/activate
set -a; source ./.env.local; set +a
python scripts/database_snapshot.py restore --file backups/college-connect.dump --confirm-empty
```

The helper uses `pg_restore --no-owner --no-privileges --exit-on-error` and a password-free database-name argument. It passes host/user/password through libpq environment variables, not command arguments. It refuses an existing nonempty public schema and never drops/truncates it. The new owner need not match the source's role name; that path was actually tested.

The ZIP already contains matching physical uploads. Keep `evidence-files/` with the project and set `EVIDENCE_STORAGE` to it:

```bash
chmod 700 evidence-files
find evidence-files -type f -exec chmod 600 {} \;
python -m backend.app.seed --demo
```

The explicit seed verifies/provisions the demo identities without erasing restored records. Start the API/frontend using the Mac guide, then test fresh logins and open an actual uploaded file. A successful `pg_restore` alone is not evidence that uploaded bytes were restored.

If the helper refuses existing tables, **stop**. Create a different empty database and update a separate private configuration. Do not bypass the safeguard or add `--clean` to overwrite the destination.

## Create a new matching backup

A database dump is transactionally consistent for PostgreSQL, but not automatically synchronized with filesystem writes. Stop the API (Control-C) and all other writers first; do not make profile/post/upload edits during the snapshot. You can leave PostgreSQL running.

In an operator terminal:

```bash
cd "$HOME/Downloads/College-Connect"
source .venv/bin/activate
export PATH="$(brew --prefix postgresql@17)/bin:$PATH"
set -a; source ./.env.local; set +a
python scripts/database_snapshot.py backup \
  --output "backups/manual-$(date +%Y%m%d-%H%M%S)" \
  --confirm-api-stopped
```

The new output directory must not already exist, so an earlier snapshot is not silently overwritten. It contains:

1. `college-connect.dump` — PostgreSQL custom-format database, excluding saved sessions and original ownership/ACLs.
2. `uploads.tar.gz` — matching `evidence-files/` directory.
3. `manifest.json` — UTC time, referenced upload count and SHA-256 hashes of the two files.

Before dumping, the helper verifies that every referenced storage key has a physical file. New directories/files are private (0700/0600 on Unix). The confirmation flag is your assertion that writers are stopped; the tool cannot prevent an unrelated SQL client or a second API process from writing. This is a demonstration/operator workflow, not a production backup scheduler or disaster-recovery system.

Keep all three files together on private, preferably encrypted backup storage. Restart API/frontend afterward. Test restores periodically into **new isolated databases**, not over your working installation.

## Verify backup hashes

Set the path to one of your generated snapshot folders:

```bash
export SNAPSHOT="$PWD/backups/manual-REPLACE_WITH_TIMESTAMP"
python - <<'PY'
import hashlib, json, os
from pathlib import Path
root = Path(os.environ['SNAPSHOT'])
manifest = json.loads((root / 'manifest.json').read_text())
for name, expected in manifest['files'].items():
    actual = hashlib.sha256((root / name).read_bytes()).hexdigest()
    if actual != expected:
        raise SystemExit(f'Hash mismatch: {name}; do not restore')
print('Both snapshot file hashes match')
PY
```

Only restore trusted private archives. A checksum detects accidental changes, not a malicious party who can replace both files and the manifest.

## Restore a generated snapshot pair

Create a **new empty destination database**, configure its connection in a separate private environment and load it. Then:

```bash
python scripts/database_snapshot.py restore \
  --file "$SNAPSHOT/college-connect.dump" --confirm-empty
```

In a new extracted project directory with no valuable existing upload directory, restore the bytes:

```bash
# Inspect the trusted archive before extracting it.
tar -tzf "$SNAPSHOT/uploads.tar.gz"
# Run from the NEW project root. Do not overwrite valuable existing uploads.
tar -xzf "$SNAPSHOT/uploads.tar.gz"
chmod 700 evidence-files
find evidence-files -type f -exec chmod 600 {} \;
```

Set `EVIDENCE_STORAGE` to that extracted directory, then start the API and test login/records/download access. For the included ZIP snapshot, do **not** look for `uploads.tar.gz`: the matching files are already extracted under root `evidence-files/`.

## Reset demonstration data without deleting important records

### Only a login is broken

Reset one password interactively:

```bash
python -m backend.app.manage reset-password --email student@college.demo
```

Or deliberately restore the three dedicated demo identities:

```bash
python -m backend.app.seed --demo --repair-demo-accounts
```

These preserve IDs/content and revoke affected sessions; they do not clear projects/posts/files. Repair changes the three demo emails' roles/active status as well as their known password, so never run it on repurposed real identities.

### You want a completely clean demo

Do not truncate/drop your current DB. Stop the API you intend to replace, take a private snapshot, then create another DB:

```bash
export PATH="$(brew --prefix postgresql@17)/bin:$PATH"
createdb --owner=college_connect college_connect_scratch
```

In a dedicated new terminal with the virtual environment and original `.env.local` loaded:

```bash
# This changes only THIS terminal's target; it does not erase the original DB.
export DATABASE_URL="${DATABASE_URL%/*}/college_connect_scratch"
export EVIDENCE_STORAGE="$PWD/evidence-files-scratch"
python -m backend.app.seed --demo
python -m uvicorn backend.app.main:app --host 0.0.0.0 --port 8000
```

This URI substitution assumes the local guide's URL has no query string. Keep a separate private config if using other connection options. Use the normal frontend on 8080 after the intended API is running. The original DB/uploads remain intact; switch back by stopping the scratch API and restarting with the original private `.env.local`.

### Test automation is not a reset command

Pytest truncates the explicitly separate database ending in `_test`. Connected browser tests add demonstration records. Never aim either at an important or production DB. No destructive DROP/TRUNCATE recipe is provided here for the working installation.

## What was verified

- The included snapshot was restored under a different, randomly credentialed operator role.
- Account IDs/records and every referenced uploaded byte hash matched the source snapshot.
- Saved sessions were absent before new logins.
- Both restored and freshly initialized databases supported all three actual demo logins and role checks.
- The snapshot helper was tested for backup, clean restore, and refusal to restore over a populated destination.
- These were Linux/PostgreSQL 17 tests, not a native Homebrew/macOS execution or production disaster-recovery certification.

Re-run `npm run check` and `npm run check:connected` to reproduce the executed evidence on your own instance.
