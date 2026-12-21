# College Connect API — local setup

> For the complete setup sequence, see [the project README](../README.md#setup). Demo provisioning requires `--demo`; exact tested logins and reset/role commands are documented in [DEMO_CREDENTIALS.md](../docs/DEMO_CREDENTIALS.md) and [AUTHENTICATION_AND_AUTHORIZATION.md](../docs/AUTHENTICATION_AND_AUTHORIZATION.md). Test scope is summarised in [the project README](../README.md#testing).

Tested here with Python 3.13, PostgreSQL 17, CPU torch 2.15, MiniLM-L6-v2, FastAPI, psycopg and the versions in `requirements.txt`. Python modules target 3.10+, but the tested torch 2.15 wheel requires Python 3.11+; for Python 3.10 choose a compatible CPU torch release and rerun tests. Python 3.11+ is recommended for this dependency set.

No Docker, vector database or external LLM service is required.

## 1. PostgreSQL

Install/start PostgreSQL using your operating system’s package/service tools. For example on Debian/Ubuntu:

```sh
sudo apt-get install postgresql
sudo service postgresql start
sudo -u postgres psql
```

In `psql`, create a development-only role/database. Replace the example password:

```sql
CREATE ROLE college_connect LOGIN PASSWORD 'CHANGE_ME';
CREATE DATABASE college_connect OWNER college_connect;
CREATE DATABASE college_connect_test OWNER college_connect;
```

Keep PostgreSQL private. Tests require their own database ending in `_test` and truncate test users and dependent records.

## 2. Python and environment

From the project root:

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install torch --index-url https://download.pytorch.org/whl/cpu
python -m pip install -r backend/requirements.txt
```

Export environment variables (a `.env` file is **not** automatically loaded):

```sh
export DATABASE_URL='postgresql://college_connect:CHANGE_ME@127.0.0.1:5432/college_connect'
export EVIDENCE_STORAGE="$PWD/evidence-files"
export MODEL_CACHE="$HOME/.cache/college-connect-models"
export HF_HUB_DISABLE_TELEMETRY=1
export TOKENIZERS_PARALLELISM=false
export COOKIE_SECURE=false  # local HTTP only; true for HTTPS deployment
```

`backend/.env.example` lists settings. Never commit private credentials. Both the storage directory and database require persistent volumes/backups outside a temporary sandbox.

## 3. Initialize and run

```sh
python -m backend.app.seed --demo   # optional public DEVELOPMENT accounts only
python -m uvicorn backend.app.main:app --host 0.0.0.0 --port 8000
```

Startup executes `sql/001_initial.sql` idempotently; seed also initializes the schema. Seeded accounts are `student@college.demo`, `faculty@college.demo`, `admin@college.demo`, each using `CollegeDemo!2026`. Signup always creates a student. Faculty/admin roles require an existing administrator or explicit development seed; a frontend role picker cannot grant them.

In another terminal, run `npm ci && npm run dev -- --port 5173`. Open the frontend and `/account`. Interactive API docs are at backend `/docs`; health is `/api/health`. Health checks PostgreSQL connectivity, **not** model readiness. First AI use downloads `sentence-transformers/all-MiniLM-L6-v2` into `MODEL_CACHE`; download requires internet. Profile/project text is processed locally, not sent to an LLM API. Offline AI requires the model cache to be retained.

For a reverse-proxy deployment serve UI and `/api` on the same origin, set secure cookies for HTTPS, keep PostgreSQL private and apply proxy/body/time limits. CORS is intentionally not opened to arbitrary websites.

## API groups

All domain endpoints require a session; modifying requests require the `X-CSRF-Token` returned by `/api/auth/session`, login or signup.

| Area | Endpoints |
|---|---|
| Sessions | `/api/auth/register`, `/login`, `/session`, `/logout` |
| Profile/activity | `/api/profile`, `/students`, `/posts`, `/posts/{id}/review`, `/profile/reviews` |
| Evidence bytes | `/api/posts/{id}/files`, `/api/files/{id}` |
| Recruitment/teams | `/api/projects`, `/projects/{id}`, `/applications`, `/invitations`, `/teams`, `/projects/{id}/completion`, `/projects/{id}/updates` |
| Learning | `/api/exchanges`, `/connections`, `/workshops`, `/registrations`; registration, status and attendance subroutes |
| Matching | `/api/recommendations/projects`, `/projects/{id}/recommended-members`, `/projects/{id}/my-skill-gaps`, `/ai/keywords` |
| Explicit analysis | `/api/ai/compatibility` accepts supplied content; does not save or verify it. Connected UI uses saved-record matching instead. |
| Faculty/admin | `/api/faculty/skill-gaps`, `/api/admin/users`, `/api/admin/users/{id}/role`, `/api/admin/reports`, `/api/reports` |
| Notifications | `/api/notifications`, `/api/notifications/read` |

See `/docs` for exact HTTP methods and schemas. College scoping, organizer/project ownership, decision state transitions, vacancy/capacity checks and current role authorization are enforced server-side. Team decisions lock the project before membership changes. Actual file bytes use opaque filesystem keys and metadata in PostgreSQL; download access follows post visibility and forces attachment delivery. Supported file types are PDF, PNG, JPEG, WebP, MP4 and UTF-8 text, up to 10 MB each.

Passwords use salted PBKDF2-SHA256; session/CSRF tokens are stored hashed. The development limiter throttles auth and AI calls in one process, not across multiple workers. Do not treat this as a finished institutional identity or production security system.

## Tests

```sh
python -m pip install -r backend/requirements-dev.txt
export TEST_DATABASE_URL='postgresql://college_connect:CHANGE_ME@127.0.0.1:5432/college_connect_test'
HF_HUB_DISABLE_TELEMETRY=1 TOKENIZERS_PARALLELISM=false python -m pytest backend/tests -q
```

Tests enforce the `_test` database suffix and isolate file bytes under the test cache. The real-model tests require the model/download; they do not replace embeddings with random fixtures. Coverage includes authorization/CSRF, campus/private-post isolation, byte uploads/deletion, source review invalidation, occupied roles, decisions/completion, attendance/date checks, report privacy, admin session revocation, throttling, 384D embeddings, keyword extraction and ranking eligibility/cold starts.

For fuller limitations and frontend verification, read the root README.

## Malware scanning (ClamAV)

Uploaded evidence files are scanned with ClamAV **before the bytes are written to disk**. An infected upload is refused with `400` and never stored; a file already marked infected is refused with `403` on download.

**ClamAV is optional.** Without configuration nothing is scanned, uploads behave exactly as before, and local development needs no daemon and no extra package. This is what `backend/app/scanner.py` reports as `skipped`.

To enable it for deployment, run `clamd` and set:

```sh
CLAMAV_HOST=127.0.0.1   # unset = scanning disabled
CLAMAV_PORT=3310        # default
CLAMAV_TIMEOUT=10       # seconds
```

Debian/Ubuntu:

```sh
sudo apt-get install clamav-daemon
sudo freshclam          # download signatures
sudo systemctl enable --now clamav-daemon
```

The result is stored in `files.scan_status`:

| value | meaning | download |
|---|---|---|
| `skipped` | ClamAV not configured (local dev) | allowed |
| `clean` | scanned, no threat | allowed |
| `infected` | scanned, threat found | **blocked (403)** |
| `error` | daemon configured but unreachable/timed out | allowed, failure logged |

`error` fails open on purpose: a scanner outage must not lock students out of their own evidence or take the application down. Infected files are always blocked.

## Embedded preview session cookies

When the HTTPS app is embedded on another site's page, `SameSite=Lax` cookies are not sent in that iframe. Run the API with `COOKIE_SECURE=true COOKIE_SAMESITE=none COOKIE_PARTITIONED=true` for that environment. The partitioned HttpOnly cookie retains CSRF protection and is cleared with matching flags at logout. Ordinary first-party/local HTTP development should retain the default Lax configuration. If a browser does not support embedded partitioned storage, open the preview in a new tab instead.

With those API flags and Vite on 5173, `node checks/embedded-auth.mjs` verifies actual cross-site HTTPS iframe login, CHIPS partition retention, reload and logout under third-party-cookie restrictions. It uses a temporary self-signed test proxy/certificate, requires OpenSSL, and does not change the app's production TLS configuration. Set `FRONTEND_PORT` if Vite uses another port.

### Preview hosts that block cookies completely

`ALLOW_PREVIEW_SESSION=true` enables an optional, preview-only transport for the same opaque server session: login/signup returns an eight-hour token, kept in this tab's sessionStorage and sent in `X-CC-Preview-Session`. CSRF checks, PostgreSQL session hashes, current role/college/ownership checks and server logout/revocation remain enforced. Evidence downloads use authenticated fetch in this mode. The app labels it “Preview session · this browser tab · expires after 8 hours.” It survives reload in that tab, not sign-out or another independent tab.

This opt-in makes the token JavaScript-accessible and therefore has different XSS exposure from HttpOnly cookies. **Leave ALLOW_PREVIEW_SESSION unset/false for ordinary production deployment** and use first-party HttpOnly sessions instead. Cookie flags are not a universal solution for sandboxed previews. `node checks/cookie-free-auth.mjs` verifies login/profile access/reload/logout with all auth cookies removed (current preview on 5174; opt-in required).
