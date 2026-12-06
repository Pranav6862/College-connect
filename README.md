# College Connect

A campus collaboration platform where students, faculty and administrators work in one shared workspace. Students find project teams and collaborators, faculty publish requirements and run workshops, and admins moderate content and manage accounts.

## Problem

Student projects at a college are usually formed through word of mouth, class group chats and notices on a board. Three things go wrong:

- Students cannot see who has the skills a project actually needs, so teams form by friendship rather than fit.
- Faculty cannot tell which skills are missing across a cohort, or which students would strengthen a given project.
- There is no record of who contributed what, which makes assessment and portfolio building difficult at the end of a project.

## Solution

College Connect puts project discovery, applications, team formation, contribution records and skill-gap reporting into a single application backed by a real relational database. Recommendations are computed on the server from the project text and the student's own profile, so a suggested teammate comes with an explanation of why they match. Role-based access keeps private material, such as uploaded evidence files and faculty reports, visible only to the people entitled to see it.

## Features

**Discovery and matching**
- Searchable project catalog with filters, deterministic ordering and per-role occupancy.
- Teammate recommendations with a compatibility breakdown per factor, never an unexplained percentage.
- Skill-gap analysis for students against a project's requirements, and cohort-level gap reporting for faculty.
- Keyword topics suggested from project text for author review; suggestions are drafts, not automatic profile updates.

**Teams and work**
- Applications with role targets and cross-account accept/reject.
- Team membership, contributions and completion records, reviewed by the author.
- Project exchanges and connection requests between students.
- Portfolios built from actual team participation.

**Community and management**
- Posts, profile reviews and content reporting with moderation.
- Workshops published by faculty, with student registration, attendance and cancellation.
- CSV export and planning views for faculty.
- Notifications, session management and protected file upload/download.

## Roles

| Role | What they can do |
|---|---|
| **Student** | Build a profile and skills, discover projects, apply for roles, form teams, record contributions, request exchanges, register for workshops, report content. |
| **Faculty** | Publish project requirements, review applicant pools, run workshops with attendance, view cohort skill gaps with small-cell suppression to protect individual privacy, export CSV. |
| **Admin** | Manage users and roles, hide or restore reported posts and projects, review reports, and inspect platform state. |

Every API route enforces role and ownership on the server. Hiding a control in the interface is never the only protection.

## Recommendations

Recommendations run in Python on the server. Nothing is sent to an external service.

1. **Keyword extraction.** [KeyBERT](https://github.com/MaartenGr/KeyBERT) pulls candidate topics from the project description.
2. **Embedding.** The project text and each candidate profile are encoded with the SentenceTransformers model `all-MiniLM-L6-v2`, producing a 384-dimension vector for each.
3. **Similarity.** Cosine similarity between the two vectors measures semantic relatedness.
4. **Scoring.** Five factors are combined: semantic similarity (0.35), overlapping skills (0.30), role fit (0.15), availability (0.15) and past experience (0.05).

If a factor has no data — a new student with no completed projects, for example — that factor is dropped and the remaining weights are renormalised rather than scored as zero. Every recommendation returns the factor breakdown that produced it.

These weights are transparent defaults, not empirically calibrated. They are a defensible starting point, not a validated measure of team success.

## Technology

| Layer | Stack |
|---|---|
| Frontend | React 19, React Router 7, Vite 6, Lucide icons, Three.js for two decorative scenes |
| Mobile | Capacitor 8 wrapping the same frontend; Android and iOS source projects included |
| Backend | Python 3.11+, FastAPI, Uvicorn, psycopg 3 |
| Database | PostgreSQL 17 with a SQL schema under `backend/sql/` |
| AI | KeyBERT, SentenceTransformers `all-MiniLM-L6-v2`, scikit-learn, NumPy, CPU-only PyTorch |
| Testing | pytest for the API, Playwright for browser suites |

## Architecture

```
Browser  ──HTTP──►  React SPA  ──/api──►  FastAPI  ──►  PostgreSQL
(Mobile app wraps                       │
 the same SPA via                       ├─► KeyBERT + MiniLM (CPU)
 Capacitor)                             └─► Evidence file storage
```

- The single-page frontend is served as static files. In development, Vite proxies `/api` to the API on port 8000.
- FastAPI owns authentication, authorization, validation and all recommendation work. The browser never holds the model or the database credentials.
- Sessions are server-side records in PostgreSQL, delivered as an `HttpOnly`, `SameSite` cookie. A CSRF token is required on state-changing requests.
- Uploaded evidence files are stored outside the database and served only through an authorization check on each request.
- Production hosting must serve the SPA with a rewrite of unknown paths to `index.html`, and proxy `/api` to the API on the same origin so cookies are first-party.

## Database

The schema in `backend/sql/001_initial.sql` creates 23 tables.

| Area | Tables |
|---|---|
| Identity | `colleges`, `users`, `sessions`, `profiles` |
| Skills | `skills`, `profile_skills` |
| Content | `posts`, `profile_reviews`, `content_reports` |
| Projects | `projects`, `project_roles`, `applications`, `invitations`, `team_members`, `completions`, `contributions` |
| Community | `exchanges`, `connections`, `workshops`, `registrations` |
| Platform | `files`, `notifications`, `embeddings` |

Schema creation is idempotent: the API applies the SQL scripts in `backend/sql/` at startup. This is not a versioned migration system with rollback, which is noted under limitations.

## Setup

Requires PostgreSQL, Python 3.11 or newer, and Node 22 or newer.

**1. Create the databases**

```sql
CREATE ROLE college_connect LOGIN PASSWORD 'CHANGE_ME';
CREATE DATABASE college_connect OWNER college_connect;
CREATE DATABASE college_connect_test OWNER college_connect;
```

The second database is required by the test suite. Tests truncate test users, so it must be dedicated.

**2. Install the backend**

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install torch --index-url https://download.pytorch.org/whl/cpu
python -m pip install -r backend/requirements.txt
```

**3. Configure the environment**

A `.env` file is not loaded automatically; export these in the shell that runs the API.

```sh
export DATABASE_URL='postgresql://college_connect:CHANGE_ME@127.0.0.1:5432/college_connect'
export EVIDENCE_STORAGE="$PWD/evidence-files"
export MODEL_CACHE="$HOME/.cache/college-connect-models"
export HF_HUB_DISABLE_TELEMETRY=1
export TOKENIZERS_PARALLELISM=false
# COOKIE_SECURE is optional. By default the Secure flag follows the request:
# https gets Secure, plain http does not, so the same configuration works on
# localhost, a LAN address and a deployed HTTPS site. Set it only to override:
#   COOKIE_SECURE=true    force Secure (requires https)
#   COOKIE_SECURE=false   force non-Secure (development only)
```

The model downloads on first use. Setting `MODEL_CACHE` keeps it out of the repository.

**4. Create the tables and start the API**

```sh
python -m backend.app.seed --demo
python -m uvicorn backend.app.main:app --host 0.0.0.0 --port 8000
```

`--demo` is optional and creates three development-only accounts. Both the seed and the API apply the schema. Without `--demo`, create your first account through the registration form.

**5. Install and run the frontend**

```sh
npm ci
npm run dev -- --port 5173
```

Open `http://localhost:5173`. For a production-style local run, use `npm run serve`, which builds the frontend and serves it on port 8080 with `/api` proxied to port 8000.

## Testing

```sh
# API tests: 31 tests against a separate database
export TEST_DATABASE_URL='postgresql://college_connect:CHANGE_ME@127.0.0.1:5432/college_connect_test'
python -m pip install -r backend/requirements-dev.txt
python -m pytest backend/tests -q

# Browser suites
npm run build
npm run check              # route, layout, privacy and navigation suites
npm run check:connected    # cross-account flows; requires the API and seeded data
```

The browser suites drive a real Chromium instance through Playwright and need the API running for the connected set. Individual areas can be checked separately: `check:auth`, `check:ui`, `check:depth`.

## Project status

The web application is complete and working: authentication, role-based access, project discovery, recommendations, team workflows, workshops, moderation and file handling are all implemented and covered by tests. The API is tested against a live PostgreSQL instance and real CPU model inference, not mocks.

The mobile projects are generated and buildable in principle, but no signed build has been produced or run on a device. All ten release gates in `mobile/release-evidence.json` are recorded as `not_run`. The Android and iOS application ID is still the placeholder `com.example.collegeconnect` and must be changed before any store build.

## Known limitations

- Schema changes are applied by re-running idempotent SQL scripts. There is no versioned migration or rollback system.
- Listing and feed endpoints are not paginated. Ranking is bounded to 50 projects and 100 students per request, which is adequate for a department but not a whole university.
- Rate limiting is in memory and per process. It resets on restart and does not coordinate across multiple API workers.
- Recommendation weights are hand-chosen defaults. There is no offline evaluation or fairness audit behind them.
- Skill-gap analysis derives from declared profile skills and project requirements. It cannot verify that a student has a skill.
- Upload validation checks file signatures, not authenticity or malware. Run an antivirus scanner in front of any real deployment.
- Mobile release gates are unverified. No APK or IPA has been built, signed or installed on a device.
- There is no email delivery, no push notification and no scheduled background work. Notifications are read in-app only.

## Repository layout

```
src/            React frontend (pages, components, services, styles)
backend/        FastAPI application, SQL schema, tests
checks/         Playwright browser suites
android/        Capacitor Android project
ios/            Capacitor iOS project
mobile/         Mobile build scripts, notes and release evidence
docs/           Architecture, auth, database, hosting and command references
```

## Documentation

| Document | Contents |
|---|---|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | System, AI, ER, use-case and sequence diagrams |
| [docs/API.md](docs/API.md) | Every endpoint with method, path and access level |
| [docs/AI_SYSTEM.md](docs/AI_SYSTEM.md) | How recommendations are scored, and what the system does not do |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Running locally and hosting on a server |
| [docs/CODE_MAP.md](docs/CODE_MAP.md) | Which file to edit for a given change |
| [docs/AUTHENTICATION_AND_AUTHORIZATION.md](docs/AUTHENTICATION_AND_AUTHORIZATION.md) | Sessions, cookies, CSRF and role policy |
| [docs/DATABASE_BACKUP_AND_RESTORE.md](docs/DATABASE_BACKUP_AND_RESTORE.md) | Database structure, backups, restores and safe resets |
| [docs/HOSTING_GUIDE.md](docs/HOSTING_GUIDE.md) | Deploying the API and frontend on a Linux server |
| [docs/COMMANDS_CHEATSHEET.md](docs/COMMANDS_CHEATSHEET.md) | Day-to-day commands after setup |
| [docs/DEMO_CREDENTIALS.md](docs/DEMO_CREDENTIALS.md) | Demo-only accounts and reset commands |
| [backend/README.md](backend/README.md) | API setup in more detail |
| [MOBILE_STATUS.md](MOBILE_STATUS.md) | Mobile build state and release gates |
| [mobile/PERFORMANCE_AND_SCALE.md](mobile/PERFORMANCE_AND_SCALE.md) | Measured load results and scaling limits |

## Security notes

- Credentials live in environment variables. `backend/.env` is excluded from version control.
- Passwords are hashed; sessions are server-side records and can be revoked.
- Every route checks role and ownership on the server.
- Private files are streamed through an authorization check, never linked directly.
- Faculty reporting suppresses small cells so an individual student cannot be de-identified.

The three accounts created by `--demo` use a published password and exist only for demonstration. Never run them against real student data.

## License

Third-party licenses for bundled assets are recorded in `docs/licenses/` and `mobile/third-party-licenses/`.
