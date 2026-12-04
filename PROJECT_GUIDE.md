# How College Connect works — plain-English guide

## 1. The complete picture

```text
Your browser
    │ HTML/CSS/JavaScript screens, buttons and forms
    ▼
React frontend (src/)
    │ relative /api requests; cookie/session + CSRF header
    ▼
Same-origin proxy
    │ local demo: Python preview on 8080
    │ development: Vite on 5173
    │ hosting example: Nginx on HTTPS 443
    ▼
FastAPI backend (usually port 8000)
    ├── PostgreSQL (usually private port 5432): structured records
    ├── evidence storage: protected uploaded file bytes
    └── CPU MiniLM + KeyBERT: real recommendations/topic suggestions
```

**Same-origin** means the browser uses one website address for both screens and `/api` requests. The proxy sends only the API traffic to FastAPI. This avoids inventing a separate cross-site login/CORS setup. Browser code must not point to a server's `127.0.0.1`: that would mean the visitor's computer, not your server.

## 2. What the frontend does

React renders pages and manages the current in-memory workspace. `src/main.jsx` mounts the app, and `src/App.jsx` connects pages, navigation, session restoration, shared state and save operations.

Main files:

- `src/pages/`: page contents and user interactions.
- `src/components/`: reusable forms/cards/navigation/evidence/AI controls.
- `src/styles.css`: shared colours, green design, fonts, spacing and responsive rules.
- `src/data/navigation.js`: the existing student/faculty/admin navigation groupings.
- `src/services/api.js`: HTTP calls, session transport, CSRF and error handling.
- `src/services/workspaceApi.js`: loads backend resources, maps database-style responses into UI objects, and persists supported edits.

### Local prototype versus connected account

Without signing in, the app can show sample people/projects/activity and save local demonstration changes in browser localStorage (`college-connect-v1`). Those sample files are `src/data/mock.js` and `src/data/community.js`.

After real sign-in, the workspace reads **CONNECTED · POSTGRESQL**. The server supplies records and roles; demo examples are not imported into the account. Changing a mock file does not change the live database. A local preview-role selector is not an authorization mechanism.

Connected records live in the server database; clearing browser localStorage is not a connected-database reset. Clearing cookies/sessionStorage can sign you out. Other users normally refresh/reload to see newer records; no realtime push/chat system is implied.

### What happens when you save a profile?

1. Profile form gathers the fields.
2. The frontend's API layer sends `PUT /api/profile` with session and CSRF information.
3. FastAPI checks the logged-in user and validates the body.
4. PostgreSQL is updated transactionally.
5. The server returns the canonical saved profile.
6. The frontend applies that response and updates affected cached names/details.

That profile save uses one API request, not a whole-workspace refresh. Other complex saves can still refresh multiple resources to preserve consistency. Do not bypass this process by changing only a displayed value and showing a false success toast.

## 3. What the backend does

`backend/app/main.py` creates FastAPI, registers routers, applies additive SQL setup at startup, handles certain DB errors and adds safety/cache headers.

| File | Responsibility |
|---|---|
| `auth.py` | Registration/login, password hashes, sessions, CSRF and role checks. |
| `schemas.py` | Allowed request fields/types, lengths, date formats and input constraints. |
| `db.py` | Reads `DATABASE_URL`, opens psycopg connections, runs ordered SQL setup. |
| `profiles.py` | Profiles, student directory, posts, source reviews and featured status. |
| `projects.py` | Requirements/roles, applications, invitations, memberships and completion. |
| `learning.py` | Skill Exchange, connection requests, workshops, registrations and attendance. |
| `files.py` | Validates/stores uploaded bytes and authorizes downloads/deletion. |
| `reports.py` | Faculty aggregates, admin user roles, reports and moderation actions. |
| `ai.py` | Builds inputs from saved records, checks eligibility and exposes AI/gap routes. |
| `recommendations.py` | Actual model loading, keywords, cosine similarity and hybrid ranking. |
| `rate_limit.py` | Bounded in-process development throttling, not distributed protection. |
| `seed.py` | Explicit development-only demo account provisioning/verification. |
| `manage.py` | Trusted operator password reset and role assignment. |

Open `http://localhost:8000/docs` while the API is running to inspect current endpoints and request schemas. Reading docs is easy; executing protected writes still needs a real session and CSRF token. The website manages these automatically.

## 4. What the database stores

PostgreSQL is a separate running service, not a JSON file in `src/`. Its actual data directory is managed by PostgreSQL/Homebrew/the server. The ZIP's `.dump` file is a **backup**, not the live database and not a file to edit in VS Code.

| Tables | Meaning |
|---|---|
| `colleges`, `users` | Campus scope, identities, password hashes, active status and roles. |
| `sessions` | Hashed opaque sessions/CSRF and expiration; excluded from downloadable backups. |
| `profiles`, `skills`, `profile_skills` | Profile details and self-declared skill relations. |
| `posts`, `profile_reviews` | Activity, private/campus visibility and author-reviewed signals. |
| `projects`, `project_roles` | Requirement details, required/desirable skills, capacities and vacancies. |
| `applications`, `invitations`, `team_members` | Recruitment decisions and actual memberships. |
| `completions`, `contributions` | Explicit completion dates and actual members' recorded work. |
| `exchanges`, `connections` | Peer-learning offers/requests and connection states. |
| `workshops`, `registrations` | Workshop metadata and registration/attendance status. |
| `files` | Owner/post, opaque storage key, original name, MIME and byte size. |
| `notifications` | In-app notifications, not sent email. |
| `content_reports`, `moderation_actions` | Reports, separate resolution and audited hide/restore operations. |
| `embeddings` | Schema support for 384D vectors; do not assume every request persists embeddings here. |

Some flexible details are JSONB fields; stable identifiers and relationships are regular SQL columns/foreign keys. Relationships matter: deleting a user/project directly can break or erase dependent records. Use application workflows/operator tools and a backup rather than arbitrary SQL deletes.

### Schema changes

`backend/sql/001_initial.sql` creates the base schema. `002_content_moderation.sql` adds moderation state/history without dropping records. Startup runs ordered SQL scripts; they must remain safe to rerun. This is not a full migration-version/rollback framework.

For a later DB change, add a reviewed additive script such as `003_your_change.sql`, make it rerunnable where appropriate, and test against a restored copy first. Don't edit only the CREATE TABLE in 001 and assume an existing table gains the new column. Don't drop/recreate the real database to add one field.

## 5. Files and AI models are separate storage

### Uploads

The API stores real bytes in `EVIDENCE_STORAGE`, with metadata in PostgreSQL. Files use opaque names to avoid trusting uploaded filenames. A download checks the session, campus/visibility and moderation state. Uploads are not served as a public static folder.

Restoring only the DB can leave file links pointing to nonexistent bytes. Keep the matching database snapshot and upload directory together. Do not rename storage keys manually.

### AI model cache

The model's downloaded weights live under `MODEL_CACHE`, defaulting to a user-home cache. The model executes locally on CPU. The first request needs internet and time; later requests reuse the cache. Back up/retain the cache separately for an offline demonstration. The cache is not a substitute for the database.

## 6. How the AI and skill reports differ

- Actual matching uses SentenceTransformers **all-MiniLM-L6-v2**, 384-dimensional embeddings, sklearn cosine similarity, KeyBERT and transparent hybrid factors.
- Base ranking weights: semantic 0.35, skills 0.30, role 0.15, availability 0.15, experience 0.05. Missing factors are renormalized; these are not empirically certified suitability percentages.
- Existing members/full teams/filled roles and private/hidden content are handled by backend eligibility/privacy rules. Do not remove those checks to make a score appear.
- Connected student skill gaps come from the backend endpoint, including required/desirable distinctions and self-declared/learning/activity evidence. The frontend does not silently substitute demo gaps if the endpoint fails.
- Faculty demand counts each recruiting, non-full project once per requested skill, combining global tags and required skills of unfilled roles. Desirable-only role skills are not required demand. Supply is active students' self-declared skills, with small-cell/complement privacy suppression.
- Activity tags, mentions, reviewed learning, completion and attendance are not verified proficiency. Do not relabel them “certified skills” or invent performance scores.

## 7. Where to see what is happening

- **Website:** account/dashboard/domain screens.
- **Browser developer tools → Network:** `/api` requests, status codes, response bodies and timing. Never publish screenshots of cookies/session tokens.
- **Browser developer tools → Console:** runtime errors/warnings.
- **API terminal:** startup, request errors and backend exceptions.
- **Database viewer:** pgAdmin/DBeaver or psql, connected with the DB role/password—not the demo login email. Prefer read-only queries while learning.
- **Hosted service:** `journalctl -u college-connect -f`; Nginx logs show proxy/static/TLS issues. Hosting examples are in `HOSTING_GUIDE.md`.
- **Tests:** `backend/tests/` for the API and `checks/` for the browser suites.

## 8. Safe change routine

1. Save a source copy/branch and matching DB/upload backup.
2. Use a development/restored DB, not important college records.
3. Find the correct files using `CODE_MAP.md`.
4. Change one behavior. Validate on the server, not only in the form.
5. Run the relevant backend and browser checks.
6. Run `npm run build`; restart/rebuild the appropriate process.
7. Test with a new browser context and at least two distinct accounts for shared workflows.
8. Recheck original permissions, private files and persistence.

Changing a Python file needs an API restart unless using development reload. Vite automatically reloads many frontend changes in dev mode. The built 8080/hosted frontend needs a rebuild; editing `dist/` directly is temporary and is overwritten by the next build.

## UI refinement and catalog reliability

The base stylesheet is kept intact. `src/main.jsx` loads `src/workspace.css` after `src/styles.css`, so edit the refinement layer for the current shared workspace appearance. The new small notification, confirmation and admin-user components reuse existing API/state modules rather than creating another state system. Discovery filtering is a pure service function.

Login and session restoration reuse the session response they already received, removing a duplicate session request. Related multi-record updates still refresh the workspace for consistency; profile edits still apply the canonical saved response directly. The project catalog now loads roles in one batched query and returns each role’s real occupancy as `filled`. Existing routes and response fields remain; no tables or migrations changed.
