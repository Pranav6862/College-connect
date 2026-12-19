# Commands and places to look — after setup

Run project commands from the extracted **College-Connect folder**, not from `backend/app` or `src`. Fresh installation and database creation are covered in the [project README](../README.md#setup); this sheet assumes setup is already complete.

## 1. Prepare a new local Mac terminal

```bash
cd "$HOME/Downloads/College-Connect"
export PATH="$(brew --prefix postgresql@17)/bin:$(brew --prefix node@22)/bin:$PATH"
source .venv/bin/activate
set -a; source ./.env.local; set +a
```

Adjust the folder path if necessary. The private file must already exist. Do not print/copy it into a chat or frontend file.

## 2. Start the three parts

**PostgreSQL background service:**

```bash
brew services start postgresql@17
pg_isready -h 127.0.0.1 -p 5432
```

**Terminal A — backend:**

```bash
python -m uvicorn backend.app.main:app --host 0.0.0.0 --port 8000
```

**Terminal B — built frontend:** activate this project's venv so `python3` exists, then:

```bash
npm run serve
```

Open **http://localhost:8080/account**. API docs: **http://localhost:8000/docs**. Health: **http://localhost:8000/api/health**. Use the matching hostname consistently for cookie sessions.

For frontend editing, use this **instead of** `npm run serve`:

```bash
npm run dev -- --port 5173 --strictPort
```

Then open **http://localhost:5173**. For Python editing only, development autoreload is:

```bash
python -m uvicorn backend.app.main:app --host 0.0.0.0 --port 8000 --reload
```

Do not use development reload/Vite/the Python preview server as production hosting.

## 3. Check, stop and restart

```bash
curl http://127.0.0.1:8000/api/health
curl http://127.0.0.1:8080/api/health
```

Both should return the DB-backed health JSON. This does not prove model readiness; use a real AI request/test for that.

- Stop API/frontend: **Control-C** in their terminal. It doesn't delete records.
- Restart after Python code/environment changes: stop and repeat the API command.
- Rebuild the built frontend: `npm run build`, then refresh the browser. `npm run serve` rebuilds when started.
- Stop the Mac DB only when deliberately done: `brew services stop postgresql@17`.
- View listeners on a Mac: `lsof -nP -iTCP:8000 -sTCP:LISTEN` and similarly 8080/5432. Don't kill unfamiliar services.

## 4. Accounts and roles

```bash
# Explicit development-only creation/verification; not production startup.
python -m backend.app.seed --demo

# Deliberate repair of ONLY the three dedicated demo identities.
python -m backend.app.seed --demo --repair-demo-accounts

# Hidden-prompt password reset for one existing account; sessions revoked.
python -m backend.app.manage reset-password --email student@college.demo

# Trusted operator only; verify an existing person's identity first.
python -m backend.app.manage set-role --email VERIFIED_PERSON_EMAIL --role faculty
```

Replace `VERIFIED_PERSON_EMAIL` with a real registered account. Do not run placeholders literally. Existing administrators can also assign roles through User Management. Public signup always creates students.

## 5. View the database without putting its password in command arguments

With the private environment loaded and PostgreSQL tools on PATH:

```bash
python -c 'import subprocess; from scripts.database_snapshot import database_settings; subprocess.run(["psql"], env=database_settings()[2], check=True)'
```

At the psql prompt, these are **read-only**:

```sql
\conninfo
\dt
\d users
SELECT id, name, email, role, active FROM users ORDER BY id;
SELECT id, title, visibility, moderation_hidden FROM posts ORDER BY id;
SELECT id, title, status, capacity, moderation_hidden FROM projects ORDER BY id;
SELECT id, post_id, original_name, mime, size FROM files ORDER BY id;
SELECT count(*) FROM users;
\q
```

Do not select/share password hashes or session rows. Do not type DROP/TRUNCATE/DELETE to “refresh” a demonstration. You can use pgAdmin/DBeaver instead: host `127.0.0.1`, port `5432`, database `college_connect`, DB user `college_connect`, and your **private database password**. Demo login emails/passwords are not DB connection credentials.

## 6. Backup and restore

Stop the API and other DB/upload writers before the backup:

```bash
python scripts/database_snapshot.py backup \
  --output "backups/manual-$(date +%Y%m%d-%H%M%S)" \
  --confirm-api-stopped
```

Restore only into a newly created empty destination with its private connection loaded:

```bash
python scripts/database_snapshot.py restore \
  --file backups/college-connect.dump --confirm-empty
```

Restore matching uploads too. Read `DATABASE_BACKUP_AND_RESTORE.md` before doing either. Never use a restore command as an automatic overwrite/reset of important data.

## 7. Tests

```bash
# Dedicated _test DB only. This suite truncates its test records.
python -m pip install -r backend/requirements-dev.txt
python -m pytest backend/tests -q

# Build sanity check.
npm run build

# One-time Chromium install, then clean real login/role checks on local 8080.
npx playwright install chromium
DEMO_PASSWORD='CollegeDemo!2026' EXPECT_COOKIE_ONLY=true \
  BASE_URL=http://localhost:8080 node checks/demo-logins.mjs
```

Use `EXPECT_COOKIE_ONLY=true` only with the ordinary local-cookie configuration, not preview-header mode. Custom-reset demo passwords must be supplied accordingly.

Browser checks now default to the built preview on 8080. To test an optional Vite server on 5173, prefix the command with `BASE_URL=http://localhost:5173`. Use a separate test installation for connected suites: they create and modify demonstration records.

```bash
npm run check
npm run check:ui
# ONLY against a separate test installation, never your valuable campus data:
BASE_URL=http://localhost:8081 npm run check:connected
BASE_URL=http://localhost:8081 DEMO_PASSWORD='CollegeDemo!2026' npm run check:ui:connected
```

Local browser tests verify demo UI, not backend persistence. Connected tests require the API/DB/demo setup and create demo records. The additional `npm run check:fixes` targets 8080 and expects explicitly enabled preview-header transport; it isn't a production/local-cookie requirement. `npm run check:auth` runs two scripts: `auth-timeout.mjs` needs only the running API, while `auth-access.mjs` creates real signup records and stops with a guard unless `AUTH_TEST_ISOLATED=true` is set against a dedicated test database and upload folder. See the verification reports for which modes were actually tested.

## 8. Hosted server commands

After following the unexecuted example setup in `HOSTING_GUIDE.md`:

```bash
sudo systemctl status college-connect --no-pager
sudo journalctl -u college-connect -n 100 --no-pager
sudo journalctl -u college-connect -f
sudo systemctl restart college-connect
sudo nginx -t
sudo systemctl reload nginx
sudo tail -n 100 /var/log/nginx/error.log
sudo systemctl status postgresql --no-pager
```

Build frontend updates on your Mac and upload only `dist/` as described in the hosting guide (or build as the app user if Node is deliberately installed on the server); restart the API for Python/environment changes. A database restore is a separate operation, not a normal code update.

## 9. Common errors

| Error | First place to look |
|---|---|
| Website blank | Browser Console/Network, current JS asset loading, correct build/server URL. |
| 401 | Wrong password, missing/expired session, different hostname, revoked session. |
| 403 | Role/ownership/CSRF policy. Don't “fix” it by removing backend checks. |
| 404 | Wrong route, missing/private/hidden/non-owned record; some routes deliberately hide existence. |
| 409 | Existing record or invalid workflow/capacity state. |
| 422 | Invalid request fields/date/type/length; inspect response detail and server schema. |
| 413 / 415 | Oversized or unsupported/invalid upload; check API and proxy limits. |
| 410 file | Metadata exists but bytes are missing; restore matching storage. |
| 502 | Frontend/proxy can't reach FastAPI at its configured upstream. |
| 503 | DB/model unavailable; inspect API logs, DB health, writable model cache/network. |
| 429 | Development rate limit; wait and inspect usage rather than retrying in a tight loop. |

Never paste private environment files, cookies/session tokens, full DB dumps or private uploads into public bug reports.

The example `8081` is not started automatically. It must be a separately configured frontend proxy pointing to an isolated API/database/upload directory. The ordinary app remains on 8080. Run `npm run check` to exercise the browser suites.
