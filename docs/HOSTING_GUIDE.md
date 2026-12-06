# Simple hosting guide — private College Connect demonstration

## Read this first

**This is an example deployment recipe, not an already deployed service. It has not been executed against a rented VM, domain or real TLS certificate.** The local app/clean Linux setup were tested; cloud provisioning, DNS, Nginx/systemd/TLS in this recipe were not. Have someone comfortable with Linux review/run it with you.

This project is suitable for a supervised demo, **not a public production campus rollout**. Known demo credentials must not be exposed as the only protection on the open internet. The recipe adds a separate private HTTPS access gate, while retaining the app's own login/roles. For real deployment, finish institutional identity/recovery, security review, malware scanning, scale/backup/operational work and remove shared demo credentials.

## 1. What should I use?

**Simplest architecture for this existing code: one dedicated Ubuntu server.**

- Rent a VM from a provider you trust (for example DigitalOcean, AWS Lightsail or Hetzner), or use a college-managed Linux server. No provider account, purchase or domain is configured for you.
- Example OS: **Ubuntu 24.04 LTS**.
- Starting sizing recommendation for a small CPU demo: **2 vCPU, 4 GB RAM, at least 20 GB disk**. This is a recommendation, not a measured concurrency guarantee. AI dependencies/model cache need disk and memory; increase sizing based on measurements.
- Use persistent storage, a domain/subdomain you control and off-server private backups. A VM/disk can be lost when deleted; a provider snapshot alone isn't a tested restore plan.
- PostgreSQL 17, Python/FastAPI and Nginx run on the VM. React is built on your Mac and Nginx serves `dist/`. No Docker/Kubernetes/new application framework is needed.

```text
https://YOUR_DOMAIN
      │ HTTPS + separate private demo access gate
      ▼
Nginx on 443
      ├── / and page routes → React dist/ files
      └── /api/... → FastAPI on 127.0.0.1:8000
                            ├── PostgreSQL on localhost:5432
                            ├── persistent protected uploads
                            └── persistent model cache / CPU inference
```

### Why not just Vercel, Netlify or GitHub Pages?

A static frontend alone cannot run this FastAPI/PostgreSQL/file-storage/CPU-model system. Managed platforms can be used only if you separately provide a compatible long-running Python runtime, persistent DB, persistent upload/model storage, same-origin proxy and correct authentication. Verify the provider's current limits/pricing/persistence; don't assume free ephemeral storage keeps uploads. Splitting frontend/API across domains adds cookie/CORS complexity. The single-server approach avoids that extra redesign.

The included `npm run serve` Python proxy and `npm run dev` Vite server are **not the hosted production HTTP/TLS server**. Use Nginx for this example.

## 2. Prepare the domain, SSH and firewall

Use a **fresh dedicated VM**, not a shared machine with valuable existing services. Replace `HOST_USER`, `SERVER_IP` and `YOUR_DOMAIN` throughout with your real values. Do not literally run placeholders.

1. Add a DNS **A record** for your domain/subdomain pointing to the VM's IPv4 address. Add AAAA only if IPv6 is correctly configured too.
2. Set up SSH keys and a non-root sudo-capable operator account using the provider's instructions.
3. In the provider firewall permit your SSH access and public TCP 80/443. Do not expose 5432 or 8000.
4. On your Mac upload the private delivered ZIP over SSH:

```bash
scp College-Connect.zip HOST_USER@SERVER_IP:~/
ssh HOST_USER@SERVER_IP
```

On the VM, after confirming SSH access, enable its firewall:

```bash
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
sudo ufw status
```

Do not lock yourself out of SSH. Use the provider console/recovery procedure if unsure. DNS must resolve correctly before certificate issuance.

## 3. Install server software

On the Ubuntu VM:

```bash
sudo apt update
sudo apt install -y python3 python3-venv python3-pip nginx unzip curl ca-certificates gnupg apache2-utils certbot
```

Ubuntu 24.04 normally uses Python 3.12. The recipe uses compatible declared requirements, but this exact Ubuntu/Python combination has not been deployed in this task; clean-runtime tests used Python 3.11 and 3.13 on Linux. Check package availability before committing to a deployment.

Install PostgreSQL **17**, not an older `pg_restore` that cannot read the bundled dump. For a fresh Ubuntu server, the official PostgreSQL Apt repository can be configured as follows; review the repository instructions for your OS before executing third-party repository setup:

```bash
sudo install -d /usr/share/postgresql-common/pgdg
sudo curl -fsSL https://www.postgresql.org/media/keys/ACCC4CF8.asc \
  -o /usr/share/postgresql-common/pgdg/apt.postgresql.org.asc
. /etc/os-release
printf 'deb [signed-by=/usr/share/postgresql-common/pgdg/apt.postgresql.org.asc] https://apt.postgresql.org/pub/repos/apt %s-pgdg main\n' "$VERSION_CODENAME" \
  | sudo tee /etc/apt/sources.list.d/pgdg.list
sudo apt update
sudo apt install -y postgresql-17 postgresql-client-17
sudo systemctl enable --now postgresql
pg_isready -h 127.0.0.1 -p 5432
pg_restore --version
```

Keep PostgreSQL listening only locally; do not change `listen_addresses` to `*` or open 5432 to everyone. Confirm the OS/provider firewalls as well.

## 4. Put the code and durable data in the right places

Example layout:

```text
/srv/college-connect/app/                 code + dist + Python venv
/srv/college-connect/data/evidence-files/ protected uploaded bytes
/srv/college-connect/data/model-cache/    retained model weights
/etc/college-connect.env                 root-only private backend environment
PostgreSQL's own data directory          live DB; not inside dist/
```

The delivered ZIP includes a prebuilt `dist/`. Node is not needed on this VM if you build frontend updates on your Mac and upload the resulting `dist/`.

```bash
unzip -q "$HOME/College-Connect.zip" -d "$HOME/college-connect-upload"
sudo adduser --system --group --home /srv/college-connect --shell /usr/sbin/nologin collegeconnect
sudo mkdir -p /srv/college-connect/app /srv/college-connect/data/model-cache
sudo cp -a "$HOME/college-connect-upload/College-Connect/." /srv/college-connect/app/
sudo cp -a /srv/college-connect/app/evidence-files /srv/college-connect/data/
sudo chown -R collegeconnect:collegeconnect /srv/college-connect
sudo chmod 755 /srv/college-connect /srv/college-connect/app
sudo chmod 700 /srv/college-connect/data /srv/college-connect/data/evidence-files /srv/college-connect/app/backups
sudo find /srv/college-connect/data/evidence-files -type f -exec chmod 600 {} \;
# Nginx needs read access ONLY to the built public frontend.
sudo find /srv/college-connect/app/dist -type d -exec chmod 755 {} \;
sudo find /srv/college-connect/app/dist -type f -exec chmod 644 {} \;
```

Do not put `.env`, backups, source folders or uploads under the Nginx document root. Remove the extra uploaded ZIP/staging folder from the operator home after confirming a separate private backup; don't publish it as a downloadable web asset.

Install backend dependencies as the application user:

```bash
sudo -u collegeconnect python3 -m venv /srv/college-connect/app/.venv
sudo -u collegeconnect /srv/college-connect/app/.venv/bin/python -m pip install --upgrade pip
sudo -u collegeconnect /srv/college-connect/app/.venv/bin/python -m pip install \
  torch==2.11.0 --index-url https://download.pytorch.org/whl/cpu
sudo -u collegeconnect /srv/college-connect/app/.venv/bin/python -m pip install \
  -r /srv/college-connect/app/backend/requirements.txt \
  transformers==4.49.0 'numpy>=1.26.4,<2' scikit-learn==1.6.1
sudo -u collegeconnect /srv/college-connect/app/.venv/bin/python -m pip check
```

This preserves the tested demonstration model-family versions; it isn't a declaration that these pinned versions are a security-audited production baseline. The Mac Torch lock files are for native Macs, not the Linux server.

## 5. Create a private DB and backend environment

Fresh dedicated database only; if the names already exist, stop and inspect instead of dropping them.

```bash
export SERVER_DB_PASSWORD="$(openssl rand -hex 24)"
sudo -u postgres psql -v ON_ERROR_STOP=1 <<SQL
CREATE ROLE college_connect LOGIN PASSWORD '$SERVER_DB_PASSWORD';
CREATE DATABASE college_connect OWNER college_connect;
SQL
sudo install -m 600 /dev/null /etc/college-connect.env
sudo tee /etc/college-connect.env >/dev/null <<EOF
DATABASE_URL=postgresql://college_connect:$SERVER_DB_PASSWORD@127.0.0.1:5432/college_connect
EVIDENCE_STORAGE=/srv/college-connect/data/evidence-files
MODEL_CACHE=/srv/college-connect/data/model-cache
HF_HUB_DISABLE_TELEMETRY=1
TOKENIZERS_PARALLELISM=false
# COOKIE_SECURE is not required: it follows the request scheme automatically.
# Set COOKIE_SECURE=true only if you want to pin it.
COOKIE_SAMESITE=lax
COOKIE_PARTITIONED=false
ALLOW_PREVIEW_SESSION=false
EOF
unset SERVER_DB_PASSWORD
```

The password is random; never reuse the known demonstration login password. Protect the environment file and do not put it in frontend source, public Git or screenshots. systemd will load it; FastAPI itself doesn't auto-load env files.

Restore the private snapshot, as a trusted operator (connection credentials come from the root-only environment):

```bash
sudo bash -c 'set -a; . /etc/college-connect.env; set +a; cd /srv/college-connect/app; .venv/bin/python scripts/database_snapshot.py restore --file backups/college-connect.dump --confirm-empty'
```

For a **private supervised demo only**, verify the existing dedicated accounts:

```bash
sudo bash -c 'set -a; . /etc/college-connect.env; set +a; cd /srv/college-connect/app; .venv/bin/python -m backend.app.seed --demo'
```

Do not seed shared known passwords for real public production. Use an empty non-demo database, verified accounts and trusted first-admin provisioning instead. A private restored demo snapshot still contains its demo accounts; a seed command isn't needed to make those already existing passwords present.

## 6. Run FastAPI as a managed service

Create `/etc/systemd/system/college-connect.service` with `sudo nano`:

```ini
[Unit]
Description=College Connect FastAPI
After=network-online.target postgresql.service
Wants=network-online.target

[Service]
Type=simple
User=collegeconnect
Group=collegeconnect
WorkingDirectory=/srv/college-connect/app
EnvironmentFile=/etc/college-connect.env
ExecStart=/srv/college-connect/app/.venv/bin/python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000 --proxy-headers --forwarded-allow-ips=127.0.0.1
Restart=on-failure
RestartSec=5
UMask=0077
NoNewPrivileges=true

[Install]
WantedBy=multi-user.target
```

Then:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now college-connect
sudo systemctl status college-connect --no-pager
curl http://127.0.0.1:8000/api/health
```

One worker is intentional for a small demo: model memory and in-memory rate limits aren't magically shared by multiple workers. `/api/health` checks DB access, not AI readiness. The first actual model request needs internet/time and writable persistent cache.

## 7. Get HTTPS before exposing the application

Use `sudo nano /etc/nginx/sites-available/college-connect` to create this **temporary certificate-only** HTTP site. Replace `YOUR_DOMAIN`:

```nginx
server {
    listen 80;
    server_name YOUR_DOMAIN;
    location ^~ /.well-known/acme-challenge/ {
        root /var/www/letsencrypt;
    }
    location / { return 404; }
}
```

Enable it on this fresh VM:

```bash
sudo mkdir -p /var/www/letsencrypt
sudo ln -s /etc/nginx/sites-available/college-connect /etc/nginx/sites-enabled/college-connect
# Fresh dedicated VM only: remove the unused default site link.
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl reload nginx
sudo certbot certonly --webroot -w /var/www/letsencrypt -d YOUR_DOMAIN
```

The certificate challenge must be reachable on port 80 and DNS must point to this VM. Don't expose/login to the demo over plain HTTP. Don't remove sites on a shared existing server.

## 8. Add a separate private access gate and the final proxy

Create a **new strong private gate password**, different from all application demo credentials. It is prompted, not placed in arguments:

```bash
sudo htpasswd -c /etc/nginx/college-connect-demo.htpasswd demo-viewer
sudo chown root:www-data /etc/nginx/college-connect-demo.htpasswd
sudo chmod 640 /etc/nginx/college-connect-demo.htpasswd
```

Use `-c` only for the first creation; it overwrites an existing password file. Share this gate password privately only with authorized demonstrators.

Replace the temporary Nginx site with the following, substituting `YOUR_DOMAIN` in all places:

```nginx
server {
    listen 80;
    server_name YOUR_DOMAIN;
    location ^~ /.well-known/acme-challenge/ {
        root /var/www/letsencrypt;
    }
    location / { return 301 https://$host$request_uri; }
}

server {
    listen 443 ssl;
    server_name YOUR_DOMAIN;
    ssl_certificate /etc/letsencrypt/live/YOUR_DOMAIN/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/YOUR_DOMAIN/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;

    root /srv/college-connect/app/dist;
    index index.html;
    client_max_body_size 11m;

    auth_basic "Private College Connect demonstration";
    auth_basic_user_file /etc/nginx/college-connect-demo.htpasswd;

    location /api/ {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_connect_timeout 5s;
        proxy_read_timeout 180s;
    }
    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

The API proxy **preserves `/api/`**; don't append a slash/rewrite that removes the prefix. `try_files` allows direct React routes/reload to work. The document root is **dist only**, not the project root.

```bash
sudo nginx -t
sudo systemctl reload nginx
sudo certbot renew --dry-run
```

Arrange a reload after renewed certificates. For this example create a deploy hook, then check its path/permissions:

```bash
sudo install -d /etc/letsencrypt/renewal-hooks/deploy
printf '#!/bin/sh\nsystemctl reload nginx\n' | sudo tee /etc/letsencrypt/renewal-hooks/deploy/reload-nginx >/dev/null
sudo chmod 755 /etc/letsencrypt/renewal-hooks/deploy/reload-nginx
systemctl list-timers --all | grep certbot
```

Verify your installation actually has a functioning renewal timer; do not assume the certificate renews forever just because issuance succeeded.

## 9. Test the real hosted site

Open **https://YOUR_DOMAIN/account** in a fresh private browser window. First pass the separate private Nginx gate, then sign into College Connect with the documented demo account. Repeat with separate contexts for student/faculty/admin.

Check all of these, not only the homepage:

- Correct role dashboard and backend-denied unauthorized actions.
- Create/edit/reload a harmless record; confirm shared visibility with a second account.
- Upload and download actual permitted bytes; unauthorized/private/hidden access remains blocked.
- Actual AI request and model cache readiness; empty candidates can correctly produce no matches.
- Direct reload of `/projects` and `/account` works.
- Restart the API and confirm records/bytes persist.
- Database/API ports aren't accessible publicly.
- Private backup and a tested restore on another destination.

For a protected health check, curl prompts for the gate password:

```bash
curl -u demo-viewer https://YOUR_DOMAIN/api/health
```

This example deliberately doesn't proxy public `/docs` or `/openapi.json`. To view backend docs securely from your Mac, use an SSH tunnel:

```bash
ssh -L 8001:127.0.0.1:8000 HOST_USER@SERVER_IP
```

While the tunnel is open, read **http://localhost:8001/docs**. This is an operator inspection path, not a new public API hostname or automatic authenticated Swagger session.

## 10. Updates, logs, backups and recovery

**Frontend update:** edit/build on the Mac (`npm ci` if needed, then `npm run build`). Keep a copy of the previous dist. Upload to a staging folder:

```bash
rsync -avz dist/ HOST_USER@SERVER_IP:~/college-connect-dist-update/
```

On the VM, replace **only dist**, not data/environment/database:

```bash
sudo cp -a /srv/college-connect/app/dist "/srv/college-connect/app/dist-before-$(date +%Y%m%d-%H%M%S)"
sudo rsync -a --delete "$HOME/college-connect-dist-update/" /srv/college-connect/app/dist/
sudo chown -R collegeconnect:collegeconnect /srv/college-connect/app/dist
sudo find /srv/college-connect/app/dist -type d -exec chmod 755 {} \;
sudo find /srv/college-connect/app/dist -type f -exec chmod 644 {} \;
```

Install `rsync` on the VM if unavailable (`sudo apt install rsync`). `--delete` here is limited to dist, never the project/data root. Existing open browser tabs may need a refresh after hashed assets change.

**Backend update:** back up source and DB/uploads first, stop `college-connect`, upload reviewed backend/script changes without deleting `/data` or `/etc/college-connect.env`, install any reviewed dependency changes into its venv, then restart. SQL scripts run on startup; test schema changes on a restored copy before touching the live demo. Don't restore an old DB just to update code.

**Logs/operations:**

```bash
sudo journalctl -u college-connect -n 100 --no-pager
sudo journalctl -u college-connect -f
sudo tail -n 100 /var/log/nginx/error.log
sudo systemctl restart college-connect
```

**Private backup:** stop the API/all writers, load the root-only environment and invoke the existing helper. Keep output outside the web root and transfer a copy privately off the VM:

```bash
sudo systemctl stop college-connect
sudo bash -c 'set -a; . /etc/college-connect.env; set +a; cd /srv/college-connect/app; .venv/bin/python scripts/database_snapshot.py backup --output "/srv/college-connect/data/backups/manual-$(date +%Y%m%d-%H%M%S)" --confirm-api-stopped'
sudo systemctl start college-connect
```

If backup fails, inspect it and restart the API deliberately; don't leave a partial snapshot labeled successful. Review `DATABASE_BACKUP_AND_RESTORE.md` for matching uploads, hashes and guarded restore. Keep a separate source/release backup (including your Checkpoint 1 download). Code rollback and data rollback are different operations; save newer records before either.

**Before real public/campus production:** remove shared demo credentials/data, replace the demo gate with approved institutional access, implement identity/recovery/lifecycle and operational protections, security-test the whole system and validate capacity/fairness/accessibility. This guide does not remove those remaining limitations.
