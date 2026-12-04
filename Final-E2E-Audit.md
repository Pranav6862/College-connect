# College Connect — final end-to-end audit

> Historical baseline: the six audit findings were subsequently addressed. See [docs/FIXES_VERIFICATION.md](docs/FIXES_VERIFICATION.md) for the current implementation and executed verification results.

Audit date: 4 November 2026. Scope: the current workspace application, not a new implementation. **Verdict: suitable for a supervised college demonstration of the tested workflows, with disclosed limitations; not complete against every stated feature and not production-ready.**

## Change control

No application source, configuration, documentation, or test implementation was edited. Browser checks overwrite existing screenshots; the originals were restored. All 93 files in the before-audit SHA-256 manifest match afterward. Tests intentionally created accounts, domain records and uploaded evidence in the development database/storage. Those audit records remain for inspection. This report and scratch audit artifacts are new audit outputs, not application changes.

## Executed evidence

- Backend: **16 tests passed in 25.14 seconds**, using the separate PostgreSQL test database, including actual model tests.
- Frontend: production build passed; 1,623 modules; JS 414.61 kB, 122.16 kB gzip.
- **11 local browser suites passed.** These establish local-mode UI behavior only; they are not counted as backend persistence proof.
- **Both connected browser suites passed**, using distinct accounts against the running API/PostgreSQL: profiles/posts, protected file bytes, source reviews, project role requirements, real MiniLM recommendations, application acceptance, team contributions, exchange requests, workshop registrations/attendance/completion, faculty isolation, admin role changes and session revocation.
- Additional live API/SQL checks used two newly registered students, plus independently authenticated faculty and admin sessions. Real invitations became a two-member team; files and rows were inspected directly.
- **87 connected route/viewport checks** across student/faculty/admin and widths 390, 768 and 1440 px: no horizontal overflow or uncaught JavaScript exceptions. This is browser emulation, not a physical-device/browser compatibility certification.
- Fresh authentication checks passed with **all session cookies stripped**, and separately inside a real cross-site **HTTPS iframe with partitioned HttpOnly cookies**. Both exercised sign-in, authenticated access, reload and sign-out.
- **PostgreSQL, API and frontend were all stopped and restarted**, without reseeding or recreating the database. All four saved pre-restart sessions remained valid. Marker post/project/team, exact uploaded bytes, access restrictions, and counts in all 11 audited domain tables survived. Database counts after restart: users 8; posts 2; projects 2; applications 1; invitations 1; team members 4; contributions 2; connections 1; workshops 1; registrations 1; files 2. Real member recommendations worked after restart.
- Frontend/API/PostgreSQL process logs were inspected. No application exception stack trace was observed in the inspected logs. API logging was warning-level, so this is not a complete request-access-log audit. PostgreSQL reported clean shutdown/startup. Browser logs contained expected pre-login 401s and a React list-key warning in Teammates. Model loading emitted an unauthenticated Hugging Face download warning.

## Required status table

Statuses apply to the scope actually tested, not to an assertion that every production scenario is covered.

| Feature | Status | Evidence or Problem |
|---|---|---|
| Frontend | Working | Build and local/connected navigation checks passed; 87 extra connected page/viewport checks had no uncaught JS exceptions or overflow. Teammates emits a list-key warning. |
| Backend | Partially working | Core FastAPI CRUD/state/authorization workflows passed, backed by SQL. Invalid post date `not-a-date` was nevertheless accepted with HTTP 201. Reporting/gap inconsistencies remain. |
| PostgreSQL | Working | Independently inspected committed rows; DB/API/frontend restart preserved sessions, records, memberships, and all audited table counts. This does not prove survival of sandbox deletion. |
| Authentication | Working | Separate real accounts, sign-in/reload/logout, CSRF, role enforcement/revocation, HTTPS iframe cookies and cookie-free preview transport passed. Institutional identity/recovery is not established. |
| Student features | Partially working | Real profiles, posts, evidence, reviews, projects, applications, invitations, teams and contributions passed. Profile suggestions rely on author-supplied activity tags; this is not automatic, verified expertise extraction. Gap analysis has the inconsistency below. |
| Faculty features | Partially working | Faculty-only reports, privacy suppression, workshops and attendance passed. Demand report counts project-wide skill tags but omits skills appearing only in role requirements. |
| Admin features | Partially working | User-role changes, server enforcement, session revocation and report resolution passed. Resolving a report does not remove content; no content-removal/account-deactivation workflow was found. |
| AI recommendations | Working | Actual all-MiniLM-L6-v2 384D encoding, KeyBERT and cosine/hybrid scoring executed. Live saved-record score was independently reproduced. Recommendation quality/fairness and scale are not validated. |
| Skill-gap analysis | Partially working | UI displays selected-role required/desirable gaps with self-declared/activity distinctions and learning actions. Separate API returns required-only; faculty demand also misses role-only skills. |
| Skill Exchange | Working | Distinct-account requests/acceptance and persisted connections passed the connected suite. |
| Workshops | Working | Faculty creation, student registration, organizer attendance/completion and authorization passed. Attendance is recorded as learning evidence, not verified proficiency. |
| File uploads | Working | Actual bytes plus SQL metadata; owner access, private-file denial, filename sanitation, invalid signature/type and oversized upload rejection tested. Exact bytes survived restart. Malware scanning is not established. |
| Security | Partially working | Tested CSRF, ownership, private files, role restrictions, unsafe URL rejection and session revocation. No penetration-test/production-security certification; preview token is JS-readable; development credentials and process-local throttling require hardening. |
| Mobile responsiveness | Working | Automated mobile/tablet/desktop layout, drawer/navigation/sidebar checks and extra connected checks passed. Physical devices, Safari/Firefox and comprehensive screen-reader testing were not performed. |

## Six direct answers

### 1. Is it ready for a complete college-level demonstration?

**For a supervised demonstration of the tested core workflows: yes. For an unqualified claim that the entire specification is complete: no.** Demonstrate connected mode with separate accounts and disclose the faculty-demand, gap-consistency and moderation limitations. This is not approval for campus-wide production deployment.

### 2. Can multiple distinct students and faculty use a shared database?

**Yes.** Separate accounts/sessions were exercised against the same running PostgreSQL database, including cross-account applications, invitations, exchanges, workshop registrations and role changes. A two-member team was directly verified in SQL and after restart. This was a small-account functional audit, not a many-user concurrency/load test.

### 3. Is the AI genuinely running or mock?

**Genuinely running in the connected recommendation workflows tested.** Actual model output had shape `(3,384)`; identical-text cosine was 1.0 and an unrelated-text example was approximately -0.001578 before ranking clipping. A live recommendation score of **0.778412** was independently reproduced from saved database records. Its five components were semantic 0.745464, skills 0.666667, role 1.0, availability 1.0, experience 0.35, with weights 0.35/0.30/0.15/0.15/0.05. KeyBERT returned actual phrases. Recommendations also executed after restart.

The frontend still contains an explicitly separate local/demo data mode; passing that mode is not evidence of backend AI. The explicit client-content compatibility endpoint is not saved-record verification. Activity-tag-derived profile suggestions are not automatic proof of expertise. No claim is made that embeddings are durably persisted in PostgreSQL: the inspected embedding table was empty at the sampled point and the exercised model caches are in memory.

### 4. What are the important outstanding issues?

1. **Faculty demand correctness:** a project with global React and a role requiring Python reported React demand but omitted Python. This can mislead training planning.
2. **Two gap definitions:** the browser included desirable JavaScript for the tested role, while the separate API returned required Python only. The UI currently computes its own gaps rather than consuming that endpoint.
3. **Incomplete moderation:** admin report resolution leaves the reported post public. Admin deletion through the author's delete route returned 404. Report resolution must not be presented as content removal.
4. **Input validation:** an invalid post date was accepted with 201; the audit probe was deleted afterward.
5. **Scalability:** saving one student profile caused **15 API requests**: one update plus a full workspace reload. On this small dataset it took approximately **875 ms**; connected page loads ranged 399–1,066 ms, median 457 ms. These are local browser observations, not production performance guarantees. Inspection also found per-candidate/per-role SQL work, new DB connections per context, recommendation candidate caps of 50 projects/100 students and no proven large-campus pagination/load behavior. SQL query-count benchmarks were not performed.
6. **Production/security gaps:** optional preview tokens are JavaScript-readable; seeded credentials are development-only; identity verification/recovery/SSO, shared rate limiting, durable backups/deployment, malware scanning and operational monitoring need production work.
7. **Frontend warning:** missing React list keys on Teammates; no crash was observed.

No tested core workflow exhibited data loss after an ordinary restart, and the executed authorization probes did not demonstrate a bypass. Neither observation rules out untested vulnerabilities. An earlier sandbox reset had erased the temporary database; the successful normal restart test does not change that environmental limitation.

### 5. What exact commands run the entire application?

The following are development commands. The example password below matches this audit workspace and must not be used for production. Run from the project root, `/home/user` here. Python 3.11+ is recommended for the current CPU Torch dependency set.

#### One-time dependencies/database setup on Debian/Ubuntu

```bash
cd /home/user
sudo apt-get update
sudo apt-get install -y postgresql python3-venv nodejs npm
sudo service postgresql start

# Fresh installation only: do not recreate an existing database.
sudo -u postgres psql -v ON_ERROR_STOP=1 <<'SQL'
CREATE ROLE college_connect LOGIN PASSWORD 'local-college-only';
CREATE DATABASE college_connect OWNER college_connect;
CREATE DATABASE college_connect_test OWNER college_connect;
SQL

python3 -m venv .venv
. .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install torch --index-url https://download.pytorch.org/whl/cpu
python -m pip install -r backend/requirements.txt
npm ci

# Optional DEVELOPMENT seed; initializes schema and public demonstration accounts.
DATABASE_URL='postgresql://college_connect:local-college-only@127.0.0.1/college_connect' \
  python -m backend.app.seed --demo
```

Node must satisfy the project's Vite engine requirements; use a current supported Node LTS if the distribution package is too old. First AI use requires internet to obtain the MiniLM model unless its cache already exists.

#### Terminal 1 — PostgreSQL

On a normal service-managed machine:

```bash
sudo service postgresql start
```

The exact foreground PostgreSQL command used in this sandbox instead of a service manager is:

```bash
sudo -u postgres /usr/lib/postgresql/17/bin/postgres \
  -D /var/lib/postgresql/17/main \
  -c config_file=/etc/postgresql/17/main/postgresql.conf \
  -c listen_addresses=127.0.0.1
```

Use one DB startup method, not both. The foreground command assumes this sandbox's existing PostgreSQL 17 installation/cluster.

#### Terminal 2 — API for ordinary local HTTP development

```bash
cd /home/user
. .venv/bin/activate
export DATABASE_URL='postgresql://college_connect:local-college-only@127.0.0.1/college_connect'
export EVIDENCE_STORAGE="$PWD/evidence-files"
export HF_HUB_DISABLE_TELEMETRY=1
export TOKENIZERS_PARALLELISM=false
export COOKIE_SECURE=false
export COOKIE_SAMESITE=lax
export COOKIE_PARTITIONED=false
export ALLOW_PREVIEW_SESSION=false
python -m uvicorn backend.app.main:app --host 0.0.0.0 --port 8000
```

For **this Arena HTTPS embedded preview**, the actual audited API command is instead:

```bash
cd /home/user
DATABASE_URL=postgresql://college_connect:local-college-only@127.0.0.1/college_connect \
ALLOW_PREVIEW_SESSION=true \
COOKIE_SECURE=true COOKIE_SAMESITE=none COOKIE_PARTITIONED=true \
HF_HUB_DISABLE_TELEMETRY=1 TOKENIZERS_PARALLELISM=false \
python3 -m uvicorn backend.app.main:app --host 0.0.0.0 --port 8000 --log-level warning
```

That exact sandbox command uses the already installed Python dependencies. Do not enable the JS-readable preview session transport for normal production use. A `.env` file is not automatically loaded by this application.

#### Terminal 3 — frontend

```bash
cd /home/user
npm run dev -- --port 5173 --strictPort
```

Open `http://localhost:5173` on a local machine, or Arena's port-5173 live preview here. Backend interactive docs: `http://localhost:8000/docs`. Vite proxies relative `/api` calls to the backend. The current preview was restored after the restart test and left running.

Development seed logins: `student@college.demo`, `faculty@college.demo`, `admin@college.demo`; password for all three: `CollegeDemo!2026`. Newly registered users are students; faculty/admin privileges need an existing administrator or the explicit development seed.

#### Repeat the automated checks

```bash
cd /home/user
. .venv/bin/activate
python -m pip install -r backend/requirements-dev.txt
TEST_DATABASE_URL='postgresql://college_connect:local-college-only@127.0.0.1/college_connect_test' \
HF_HUB_DISABLE_TELEMETRY=1 TOKENIZERS_PARALLELISM=false \
python -m pytest backend/tests -q
npm run build
npx playwright install chromium
npm run check
node checks/connected-workspace.mjs
node checks/connected-community.mjs
node checks/embedded-auth.mjs
```

Connected checks require the services/preview configuration above. The repository's cookie-free check hardcodes port 5174; during this no-source-change audit a scratch copy substituted 5173. Backend tests truncate the dedicated `_test` database; browser suites create development records and overwrite screenshots. Do not point them at production.

### 6. What remains before production?

- Correct faculty demand and reconcile UI/API gap rules; define/implement real moderation and account lifecycle controls; validate post dates.
- Establish institutional identity/provisioning, verification, password recovery and appropriate SSO; remove public seed credentials.
- Use first-party HTTPS HttpOnly sessions, disable preview transport, and run an independent security assessment covering XSS/CSRF/authorization/abuse/file handling.
- Add upload malware scanning, quotas, retention/deletion policies and operational audit logging.
- Add versioned migrations, connection pooling, suitable indexing/pagination, incremental client refresh, and representative concurrent/load tests; reconsider candidate caps and profile query work.
- Validate AI ranking quality, privacy, fairness/cold starts and explanations on representative college data; do not imply tags/attendance certify competence. Provide a reproducible retained model cache/readiness strategy.
- Deploy with durable PostgreSQL and file storage; test backups/restores and disaster recovery; manage secrets, monitoring, alerts, health/model readiness and failure recovery.
- Run actual mobile/browser compatibility, accessibility and institution-specific acceptance testing.

## Evidence location and limitations

Scratch logs/results are under `.cache/final-audit/`: `pytest.log`, `build.log`, `browser-local.log`, `browser-connected-student.log`, `browser-connected-community.log`, `browser-audit.json`, `deep-api-results.json`, `cookie-free.log`, `embedded-auth.log`, `restart-results.json`, and `source-integrity.log`. This cache directory may not survive workspace snapshots. **Do not publish `restart-state.json`: it contains live session secrets.**

Not performed: exhaustive endpoint/path coverage, a production deployment test, institution-scale concurrency/load benchmark, independent penetration test, physical mobile-device tests, Safari/Firefox validation, comprehensive assistive-technology testing, model-quality/fairness evaluation, backup restoration or disaster recovery. Passed test suites do not establish those properties.
