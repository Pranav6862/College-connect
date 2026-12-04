# College Connect — fresh Mac setup and demonstration

**Start here after extracting `College-Connect.zip`.** Keep the whole extracted folder: backend, frontend, backup and matching uploads are all needed. These instructions preserve existing records. No Docker, new framework, LLM API key or paid service is required.

## Verification boundary — please read

The three documented logins were tested, not inferred from seed output. A clean **Linux** installation was exercised with a newly installed Python 3.11 virtual environment, fresh `npm ci`, a restored database owned by a newly created operator, local HttpOnly-cookie sessions, the backend and built frontend, and clean browser contexts for all roles. Fresh empty-database provisioning was tested too. Both Mac architecture dependency sets were resolved for macOS wheels, and equivalent CPU versions ran real MiniLM/KeyBERT on Linux.

**A physical Mac/Homebrew/macOS browser was not available. Native Mac installation is not claimed as tested.** See `docs/DEMO_SETUP_VERIFICATION.md` for exact results and caveats. The Intel AI path uses an older Torch release because newer native Intel Mac wheels are unavailable; it is a legacy demonstration path, not a production-security recommendation.

## 1. Required software

- macOS 14 or newer recommended, with a Homebrew-supported machine. Older macOS versions may require different compatible wheels and were not validated.
- Xcode Command Line Tools and Homebrew.
- PostgreSQL **17** (the included custom-format backup was made with PostgreSQL 17; old `pg_restore` versions may reject it).
- Python **3.11**, especially for native Intel Mac Torch compatibility. Do not substitute Python 3.13 on Intel for this dependency set.
- Node.js **22 LTS** and npm. The Linux verification used Node 20.20.2; Vite requires Node 20.19+ or a compatible supported newer release.
- Internet for package installation and the first AI model download; allow several GB for dependencies. The model runs locally afterward if its cache is retained.
- Two terminal tabs for API and frontend; PostgreSQL runs as a background service.

Check your Mac architecture:

```bash
uname -m
```

`arm64` means Apple Silicon (M1/M2/M3/M4 or newer); `x86_64` means Intel **or a Rosetta terminal**. On Apple Silicon, use a native terminal/Homebrew installation, not Rosetta, to select the ARM wheels.

## 2. Install Homebrew tools

In Terminal:

```bash
xcode-select --install
```

If the tools are already installed, continue. If Homebrew is missing, install it using the command on **https://brew.sh**, then follow the installer's printed `brew shellenv` instructions for your machine. Open a new terminal if required. Then:

```bash
brew update
brew install postgresql@17 python@3.11 node@22
export PATH="$(brew --prefix postgresql@17)/bin:$(brew --prefix node@22)/bin:$PATH"
brew services start postgresql@17
pg_isready -h 127.0.0.1 -p 5432
psql --version
node --version
npm --version
"$(brew --prefix python@3.11)/bin/python3.11" --version
```

`pg_isready` should say accepting connections. If another PostgreSQL installation already uses 5432, do not delete its data: stop the unused service or deliberately configure another port and update every connection string accordingly. Homebrew normally uses your macOS username for local administrator access; **do not copy Linux `sudo -u postgres` commands onto a fresh Homebrew Mac**.

## 3. Open the extracted project and install dependencies

Adjust the folder path if Finder extracted it elsewhere:

```bash
cd "$HOME/Downloads/College-Connect"
pwd
ls backend src backups evidence-files
chmod 700 backups evidence-files
find backups evidence-files -type f -exec chmod 600 {} \;
"$(brew --prefix python@3.11)/bin/python3.11" -m venv .venv
source .venv/bin/activate
python --version
python -m pip install --upgrade pip
```

Install the locked dependency set for your native architecture:

```bash
case "$(uname -m)" in
  arm64) python -m pip install -r backend/requirements-macos-arm64.lock.txt ;;
  x86_64) python -m pip install -r backend/requirements-macos-intel.lock.txt ;;
  *) echo "Unsupported architecture: stop and check your Python installation" ;;
esac
python -m pip check
npm ci
```

Expected final pip check: `No broken requirements found.` On macOS use normal PyPI wheels in these lock files, **not** the Linux CPU Torch index. `backend/requirements-macos.txt` records the source constraints; architecture lock files pin their resolved transitive dependencies. No `uv` command is needed by the user.

## 4. Create private development database credentials

This block is for a **fresh installation only**. If `college_connect` or the application role already exists, stop and inspect it; do not drop or overwrite it. Use a new database/role name throughout if preserving another installation.

```bash
export CC_DB_PASSWORD="$(openssl rand -hex 24)"
psql -d postgres -v ON_ERROR_STOP=1 --set=cc_password="$CC_DB_PASSWORD" <<'SQL'
CREATE ROLE college_connect LOGIN PASSWORD :'cc_password';
CREATE DATABASE college_connect OWNER college_connect;
CREATE DATABASE college_connect_test OWNER college_connect;
SQL
```

This generates a random private database password instead of shipping a default database credential. The test database is separate and must end in `_test`. Do not use the demo login password as the database password.

Homebrew's default local cluster usually permits the local macOS administrator to run the block. If local `psql` asks for an unknown password or says your macOS role does not exist, follow your actual PostgreSQL administrator's setup; do not weaken another installation's authentication settings.

## 5. Save the backend's local environment

Still in the extracted root and activated virtual environment, create a private `.env.local` file. The Python block quotes paths safely, including spaces:

```bash
python - <<'PY'
import os, shlex
from pathlib import Path
root = Path.cwd()
password = os.environ['CC_DB_PASSWORD']
settings = {
    'DATABASE_URL': f'postgresql://college_connect:{password}@127.0.0.1:5432/college_connect',
    'TEST_DATABASE_URL': f'postgresql://college_connect:{password}@127.0.0.1:5432/college_connect_test',
    'EVIDENCE_STORAGE': str(root / 'evidence-files'),
    'MODEL_CACHE': str(Path.home() / '.cache' / 'college-connect-models'),
    'HF_HUB_DISABLE_TELEMETRY': '1',
    'TOKENIZERS_PARALLELISM': 'false',
    'COOKIE_SECURE': 'false',
    'COOKIE_SAMESITE': 'lax',
    'COOKIE_PARTITIONED': 'false',
    'ALLOW_PREVIEW_SESSION': 'false',
}
path = root / '.env.local'
if path.exists():
    raise SystemExit('Existing .env.local found: refusing to overwrite it')
path.touch(mode=0o600)
path.write_text(''.join(f'{key}={shlex.quote(value)}\n' for key,value in settings.items()))
path.chmod(0o600)
print('Private .env.local created; do not share or commit it')
PY
unset CC_DB_PASSWORD
set -a
source ./.env.local
set +a
```

The application **does not automatically load environment files**. Run the three `set -a / source / set +a` lines in every new API/operator terminal. `.env.local` is ignored by Git and deliberately excluded from the ZIP. Passwords/DB credentials do not go into frontend source, Vite environment variables or browser storage.

## 6. Choose ONE database path

### A. Restore included records — recommended for the existing demonstration

Restore into the **empty** database just created:

```bash
python scripts/database_snapshot.py restore --file backups/college-connect.dump --confirm-empty
```

The helper passes credentials through private libpq environment variables, not process arguments, refuses a destination with existing user tables, and never runs `--clean`. The helper's exact restore path was tested on Linux under a different database owner. It requires the activated virtual environment and `pg_restore` on PATH.

**Do not restore twice.** An “already exists” error means inspect the destination, not add `--clean` blindly.

The bundled `evidence-files/` already contains the matching opaque upload filenames. Keep it in place:

```bash
chmod 700 evidence-files
find evidence-files -type f -exec chmod 600 {} \;
python -m backend.app.seed --demo
```

The seed verifies the three known development logins and adds missing demo accounts only; it preserves existing IDs, profiles, posts, teams and uploads. Incompatible existing demo passwords/roles are not silently overwritten. See the explicit repair procedure in `DEMO_CREDENTIALS.md`.

### B. Fresh empty demonstration database

Skip restoration completely. In the empty DB:

```bash
python -m backend.app.seed --demo
```

This creates schema plus the three demo accounts. It does **not** generate fake projects, posts, workshop attendance or AI scores. The existing upload directory can be left unused or moved aside; there are no file metadata rows in an empty DB until you create posts/uploads.

### C. Fresh installation WITHOUT known demo accounts

For a non-demo deployment, do **not** run the seed. API startup initializes the schema without default accounts. Public registration creates students only. See `AUTHENTICATION_AND_AUTHORIZATION.md` for administrator bootstrapping and production caveats.

## 7. Start the FastAPI backend — Terminal 1

```bash
cd "$HOME/Downloads/College-Connect"
source .venv/bin/activate
set -a; source ./.env.local; set +a
python -m uvicorn backend.app.main:app --host 0.0.0.0 --port 8000
```

Keep this terminal running. In another terminal/browser verify:

```bash
curl http://127.0.0.1:8000/api/health
```

Expect `"status":"ok"` and `"database":"PostgreSQL"`. Health verifies DB connectivity, **not model readiness**.

API documentation: **http://localhost:8000/docs**. Authentication is required for domain endpoints; the browser handles sessions/CSRF. See the auth document before trying mutating API requests manually.

## 8. Start the React frontend — Terminal 2

```bash
cd "$HOME/Downloads/College-Connect"
source .venv/bin/activate
npm run serve
```

This builds React and starts the included Python demonstration proxy on **8080**, forwarding browser-relative `/api` requests to FastAPI **8000**. Open:

**http://localhost:8080/account**

These `localhost` links work on the computer where you run the commands; they are not public websites. Inside Arena use **College Connect — fresh preview (8080)** instead of a raw sandbox URL.

For source development, an alternative frontend command is `npm run dev -- --port 5173`; use **http://localhost:5173/account** on your own Mac. Do not run both unless intentionally testing both. The Python preview server is for demonstrations, not production hosting/TLS. If changing preview ports, `PORT` and `API_PORT` configure that server; keep the API command's port consistent.

## 9. Sign in and demonstrate the roles

See **DEMO_CREDENTIALS.md** for the tested credentials. Use three separate browser profiles/private windows for simultaneous independent accounts, or sign out before switching roles. For a clean verification, open a fresh private window with no old cookies.

The preserved login UI confirms the account and role on the Account screen. Click the **collegeconnect logo** to open the role-aware dashboard:

- Student: student dashboard, “Welcome back, Alex”.
- Faculty: “Project Requirements”.
- Admin: “User Management”.

These dashboard routes use the authenticated server role; the local “Preview as” control cannot grant connected permissions. Backend tests also verify direct unauthorized API requests receive 403.

AI: open projects/your requirement and click **Find matches**. First use downloads `all-MiniLM-L6-v2`; allow time and internet. KeyBERT and 384D embeddings run locally. An empty database may have no eligible candidates and correctly returns no matches. Adding real student/project records is necessary for meaningful recommendations.

## 10. Stop, restart, backup or reset safely

- Stop frontend/API with **Control-C** in their respective terminals. This does not delete database records or uploads.
- Start them again with steps 7–8; start PostgreSQL with `brew services start postgresql@17` if needed.
- Back up the **database and uploads together** using `DATABASE_BACKUP_AND_RESTORE.md`.
- To try a clean demo, create another empty database and point a **new private environment file** to it; do not truncate/drop the original.
- To reset only dedicated demo credentials, use the explicit repair procedure. It revokes their sessions and preserves their content.

## 11. Optional automated checks

Tests intentionally modify test/demo records. Never target production.

```bash
source .venv/bin/activate
set -a; source ./.env.local; set +a
python -m pip install -r backend/requirements-dev.txt
python -m pytest backend/tests -q
npx playwright install chromium
DEMO_PASSWORD='CollegeDemo!2026' BASE_URL=http://localhost:8080 node checks/demo-logins.mjs
npm run build
```

The role-login check reads its password only from the test process environment, starts clean browser contexts and exercises real backend role/CSRF checks, reload and logout. The dedicated `_test` DB is truncated by pytest; it must not be your real campus DB. On Intel, keep the installed locked Torch/Transformers/NumPy constraints when adding test dependencies; do not use `--upgrade` indiscriminately.

The older suites use Vite on 5173: `npm run check` and `npm run check:connected`. `npm run check:fixes` expects the explicitly enabled Arena preview-header transport; ordinary Mac local-cookie setup intentionally disables it. For the detailed actual results and exact scope, read `docs/DEMO_SETUP_VERIFICATION.md`.

## Troubleshooting

| Symptom | Check / action |
|---|---|
| `brew`, `psql` or Node not found | Apply Homebrew's printed shellenv instructions; export the versioned PostgreSQL/Node PATH from step 2 in that terminal. |
| `role ... does not exist` | Distinguish your local Mac PostgreSQL administrator from the application's `college_connect` role. Create the latter in step 4; don't assume a `postgres` OS user exists on Mac. |
| Database password/authentication failed | Load the correct private `.env.local`; ensure role/database/host/port/password match. Do not overwrite an existing environment to “fix” it. |
| `permission denied for schema public` | The destination DB must be owned by the application role; restore with `--no-owner --no-privileges` as that role. Do not restore into someone else's DB. |
| `No module named ...` | Activate this project's `.venv`; verify `which python`, then install the correct architecture lock file. |
| Torch has no matching wheel | Use Python 3.11; check native `uname -m`; avoid Rosetta/mixed Intel/ARM Homebrew. Do not use the Linux CPU index on macOS. |
| Demo seed refuses to proceed | It found an existing incompatible demo account. Read `DEMO_CREDENTIALS.md`; repair only a dedicated demo copy, not real user accounts. |
| Login returns 401 | Use the exact email/password; verify demo provisioning against the same DB the API uses. Check Caps Lock. A prior changed password requires an explicit reset. |
| Login succeeds then session is lost on local HTTP | Local settings must have `COOKIE_SECURE=false`, `COOKIE_SAMESITE=lax`, `COOKIE_PARTITIONED=false`, `ALLOW_PREVIEW_SESSION=false`; use the same frontend hostname consistently. |
| “Cannot reach API” / 502 | Keep API terminal running on 8000; check `/api/health`; check no other application owns the ports. |
| Files are missing / HTTP 410 | Restore the matching `evidence-files/` snapshot and correct `EVIDENCE_STORAGE`, not just the database. |
| Model download/503/timeout | First AI use needs internet and writable `MODEL_CACHE`; retain the cache. No fake score is substituted on failure. |
| Port already in use | Stop only the duplicate process you recognize or deliberately choose different ports. Do not kill unrelated services/data. |

Full account/security explanation: `AUTHENTICATION_AND_AUTHORIZATION.md`. Backup procedures: `DATABASE_BACKUP_AND_RESTORE.md`. This remains a supervised demonstration application, not a production-certified institutional system.

## Understanding, editing and hosting

After local setup, use [PROJECT_GUIDE.md](PROJECT_GUIDE.md), [CODE_MAP.md](CODE_MAP.md) and [COMMANDS_CHEATSHEET.md](COMMANDS_CHEATSHEET.md). For a private online demonstration, read [HOSTING_GUIDE.md](HOSTING_GUIDE.md); its VM/domain/TLS recipe is guidance, not a deployed or cloud-tested installation. [START_HERE.md](START_HERE.md) indexes all documents.


## If sign-in or signup appears stuck

Open `/account` after reloading the built preview once. Both the API and PostgreSQL must be running: check `http://localhost:8000/api/health` on the computer running the app. The account screen also displays a server connection check and a retry action. A static HTML host alone cannot authenticate users.

Passwords require at least **12 characters**; the form now shows field-level guidance instead of relying only on browser validation. Duplicate emails should sign in, not create another account. After success, choose **Open workspace**. If the account was created but workspace loading failed, use **Retry loading workspace** rather than resubmitting signup.

In Arena, use the existing **8080 live preview**, not a downloaded screenshot comparison HTML file. For an embedded-cookie issue, open the live preview in a new tab and read the displayed error. Do not disable CSRF or authentication to work around browser policy. See `ACCOUNT_AUTH_REPORT.md` for actual verified scope and limitations.
