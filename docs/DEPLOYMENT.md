# Deploying College Connect

Two situations, two answers.

- **Showing it to an examiner or a class?** Run it locally. It is reliable, fast, and needs no hosting account. See [Local setup](#local-setup).
- **Need a URL other people can open?** Use a virtual machine. Almost every free application host is too small for this app. See [Hosting](#hosting).

## What the application needs

| Resource | Requirement | Why |
|---|---|---|
| Python | 3.11 or newer | The pinned torch and sentence-transformers wheels need it |
| PostgreSQL | 14 or newer, 17 tested | Application data lives here |
| Node | 22 or newer | Builds the frontend; Capacitor also requires it |
| Disk | About 2 GB | 1.5 GB of Python packages, 157 MB node_modules, 88 MB model |
| RAM | **546 MB** once the model loads | 129 MB before the AI is touched |

The RAM figure is the one that decides hosting. Measure it yourself if you want to confirm:

```sh
python -c "
import resource
from keybert import KeyBERT
from sentence_transformers import SentenceTransformer as S
m = S('sentence-transformers/all-MiniLM-L6-v2', device='cpu')
m.encode(['test'])
print(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss // 1024, 'MB')
"
```

## Local setup

### 1. PostgreSQL

```sh
sudo -u postgres psql -c "CREATE ROLE college_connect LOGIN PASSWORD 'CHANGE_ME';"
sudo -u postgres psql -c "CREATE DATABASE college_connect OWNER college_connect;"
sudo -u postgres psql -c "CREATE DATABASE college_connect_test OWNER college_connect;"
```

The second database is required by the test suite, which truncates tables. Never point the tests at the database you care about.

### 2. Python and the AI stack

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install torch --index-url https://download.pytorch.org/whl/cpu
python -m pip install -r backend/requirements.txt
```

The `--index-url` matters. Without it pip installs the CUDA build of torch, which is several gigabytes and useless on a CPU-only machine.

Expect this step to take 10 to 20 minutes on a typical home connection. It downloads roughly 1.5 GB.

### 3. Environment

A `.env` file is **not** loaded automatically. Export these in the shell that will run the API:

```sh
export DATABASE_URL='postgresql://college_connect:CHANGE_ME@127.0.0.1:5432/college_connect'
export EVIDENCE_STORAGE="$PWD/evidence-files"
export MODEL_CACHE="$HOME/.cache/college-connect-models"
export HF_HUB_DISABLE_TELEMETRY=1
export TOKENIZERS_PARALLELISM=false
# COOKIE_SECURE is optional: the Secure flag follows the request scheme, so
# https deployments get Secure automatically and http never does. Override only
# if a proxy setup needs it.
```

`MODEL_CACHE` keeps the 88 MB of model weights out of the repository.

`GITHUB_TOKEN` is optional. Without it, GitHub allows 60 repository lookups per hour per
address, which the 24-hour cache makes sufficient for normal use. Setting it raises the
limit; leaving it unset means no credential exists to leak.

### 4. Start the API

```sh
python -m backend.app.seed --demo
python -m uvicorn backend.app.main:app --host 0.0.0.0 --port 8000
```

The schema is created automatically on startup from `backend/sql/`. Each file is applied
once and recorded in a `schema_migrations` table, so restarting does not re-run work that
has already been done. The statements are idempotent as well, which is what makes an
existing database safe to upgrade.

### 5. Start the frontend

In a second terminal:

```sh
npm ci
npm run dev -- --port 5173
```

Open `http://localhost:5173`.

For a production-style local run, use `npm run serve` instead. It builds the frontend and serves it on port 8080, proxying `/api` to port 8000, so everything is on one origin.

### 6. Confirm it works

```sh
curl -s localhost:8000/api/health
```

Expected:

```json
{"status":"ok","database":"PostgreSQL","recommendations":"Python hybrid; all-MiniLM-L6-v2, 384 dimensions"}
```

Sign in at `/account` with a demo account. The sidebar should read **Connected to PostgreSQL**. If it says **LOCAL PROTOTYPE**, the frontend cannot reach the API.

## Hosting

### Why most free tiers fail

| Platform | Free RAM | Result |
|---|---|---|
| Render | 512 MB | Killed on the first recommendation request, which needs 546 MB |
| Fly.io | none for new accounts | No free tier since October 2024 |
| Railway, Koyeb | 128 to 512 MB | Too small for the model |
| Vercel, Netlify, Cloudflare Pages, GitHub Pages | static files only | Cannot run FastAPI or PostgreSQL |
| Hugging Face Spaces, Docker | 16 GB available | Creating a Docker Space now requires a paid plan |

Static hosts are still useful for the frontend alone. The API has to live somewhere with at least 1 GB of memory.

### Option: a virtual machine

Oracle Cloud's Always Free tier provides a real VM: 2 OCPUs, 12 GB RAM, 200 GB storage, no expiry. That is comfortable for an application needing 546 MB.

Sign-up requires a payment card for identity verification. It is not charged unless the account is explicitly upgraded.

**Steps**

1. Create an Ubuntu 24.04 VM, shape `VM.Standard.A1.Flex`, 2 OCPU / 12 GB.
   If creation fails with "out of host capacity", try another availability domain or retry later. Free ARM capacity is often busy.
2. Open ports 80 and 443 in the security list. Leave 5432 and 8000 closed.
3. Install the dependencies:

   ```sh
   sudo apt update
   sudo apt install -y python3-venv python3-pip postgresql nginx git
   curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
   sudo apt install -y nodejs
   ```

4. Clone the repository and follow [Local setup](#local-setup) steps 1 to 5 on the VM.
5. Put Nginx in front:

   ```nginx
   server {
     listen 80;
     server_name your.domain.example;

     root /srv/college-connect/dist;
     index index.html;

     location /api/ {
       proxy_pass http://127.0.0.1:8000;
       proxy_set_header Host $host;
       proxy_set_header X-Forwarded-For $remote_addr;
     }

     location / {
       try_files $uri $uri/ /index.html;
     }
   }
   ```

   `try_files` is required. Without it, any route other than the root returns 404, because the frontend is a single-page application.

6. Run the API as a service so it survives logout:

   ```ini
   # /etc/systemd/system/college-connect.service
   [Unit]
   Description=College Connect API
   After=network.target postgresql.service

   [Service]
   User=college-connect
   WorkingDirectory=/srv/college-connect
   EnvironmentFile=/etc/college-connect.env
   ExecStart=/srv/college-connect/.venv/bin/python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
   Restart=on-failure

   [Install]
   WantedBy=multi-user.target
   ```

   ```sh
   sudo systemctl daemon-reload
   sudo systemctl enable --now college-connect
   ```

7. Get TLS before exposing the service:

   ```sh
   sudo apt install -y certbot python3-certbot-nginx
   sudo certbot --nginx -d your.domain.example
   ```

   Session cookies become `HttpOnly` and `Secure` automatically once requests arrive over HTTPS (directly or via `X-Forwarded-Proto`), so no extra setting is needed. `COOKIE_SECURE=true` remains available to pin the flag explicitly.

### Before any public deployment

- Change the demo account passwords, or do not run `--demo` at all. Those accounts have a published password.
- Set a real database password. Nothing in the repository should contain production credentials.
- Add backups. `DATABASE_BACKUP_AND_RESTORE.md` covers this, including matching uploads to database snapshots.
- Understand the limits. Rate limiting is in memory and per process. Listing endpoints are not paginated. There is no malware scanning on uploads. See [docs/../README.md](../README.md#known-limitations).

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `No module named keybert` | AI packages not installed | Install `backend/requirements.txt` |
| `No space left on device` during pip | Installing into a small partition | Move the venv to a larger filesystem; the AI stack needs about 2 GB |
| Sidebar says LOCAL PROTOTYPE | Frontend cannot reach the API | Check the API is on port 8000 and the proxy is running |
| API returns 500 on recommendations | Model failed to load | Check `MODEL_CACHE` is writable and the first download succeeded |
| Login returns 429 | Rate limit, 60 attempts per 900 seconds per IP | Wait, or restart the API |
| `undefined symbol` importing torch | Wrong torch build | Reinstall using the CPU index URL above |
| Routes 404 after refresh when hosted | Missing SPA rewrite | Add `try_files $uri $uri/ /index.html` |
