> **Mobile branch — current implementation:** see [MOBILE_STATUS.md](MOBILE_STATUS.md). Android/iOS native source projects now exist, but signed builds/device/scale verification are pending. The original website and checkpoints are unchanged. This branch requires Node 22+ for Capacitor; the baseline documentation below is retained for reference.

# College Connect

**Latest account update:** [before/after screenshots](Account-Before-and-After.html) · [auth fixes and executed tests](ACCOUNT_AUTH_REPORT.md). Reload the 8080 preview and open `/account` for the redesigned sign-in/sign-up page and lightweight 3D animation. Both saved checkpoints remain untouched.

**Current premium-depth update:** [actual before/after screenshots](Premium-3D-Before-and-After.html) · [implementation, performance and verification](PREMIUM_3D_REPORT.md). Open `/welcome` in the 8080 preview for the main 3D experience; the normal dashboard stays primarily 2D. Checkpoints 1 and 2 are untouched.

**Approved visual redesign (historical):** [actual before/after comparison](UI-Before-and-After.html) · [change report and executed checks](VISUAL_REDESIGN_REPORT.md). The current port 8080 preview uses the new forest-green workspace; Checkpoint 1 is untouched.

**New here? Open [START_HERE.md](START_HERE.md)** for the plain-English code, commands, editing and hosting guide index.

Responsive React campus collaboration app with a real FastAPI/PostgreSQL backend and local Python hybrid recommendations. The existing green design, layout tokens, desktop sidebar toggle, mobile drawer and five-section student navigation are preserved.

## UI/UX workspace refinement (4 November 2026)

The current package includes the refined green workspace UI and targeted workflow/performance fixes. Read [UI_UX_CHANGE_REPORT.md](UI_UX_CHANGE_REPORT.md) for actual verification results and limits. **Checkpoint 1 remains the unchanged pre-redesign rollback baseline.**

## Final audit fixes (4 November 2026)

The six outstanding demonstration-audit findings have been addressed. See
[fixes and actual verification results](docs/FIXES_VERIFICATION.md). The original
[final audit](docs/FINAL_E2E_AUDIT.md) is retained as a historical baseline.
For downloading/restoring this workspace's database and uploads, see
[download and restore instructions](DOWNLOAD_AND_RUN.md).

## Fresh Mac setup and verified demo logins

Start with [DOWNLOAD_AND_RUN.md](DOWNLOAD_AND_RUN.md). Exact tested development
credentials and safe reset commands are in [DEMO_CREDENTIALS.md](DEMO_CREDENTIALS.md).
Read [AUTHENTICATION_AND_AUTHORIZATION.md](AUTHENTICATION_AND_AUTHORIZATION.md)
and [DATABASE_BACKUP_AND_RESTORE.md](DATABASE_BACKUP_AND_RESTORE.md) for private
DB configuration, roles, sessions and preserving records/uploads.

Demo provisioning now requires an explicit `python -m backend.app.seed --demo`.
The API never auto-creates known production credentials. Fresh Linux setup and
clean-browser role checks passed; native Mac/Homebrew execution was unavailable.
See [latest setup verification](docs/DEMO_SETUP_VERIFICATION.md) for precise scope.

## Choose a mode

- **Local prototype:** available without signing in. Sample people, projects and curated recommendation previews stay in browser storage. Files store names only. “Preview as” changes presentation, not authorization.
- **Connected account:** open **Sign in to save campus records** in the sidebar, or `/account`. Sign in/create a student account to load real campus records from PostgreSQL. The sidebar reads **CONNECTED · POSTGRESQL**. Roles come from the authenticated server account; preview switching is disabled. Demo data is **not** imported into an account or mixed into live recommendations.

A saved HttpOnly session is checked before interactive screens render, including in new tabs. Sign out returns to the separate browser demo. Connected data is held in memory, not copied into the browser’s demo store. Other users’ changes appear when revisiting/reloading a page or using **Account → Refresh workspace**; this is not a real-time/push application.

## Run

Frontend-only demo:

```sh
npm ci
npm run dev -- --port 5173
```

Connected mode also needs Python, PostgreSQL and the model. Follow [backend/README.md](backend/README.md) for database creation, CPU dependencies, environment variables and seed accounts, then start:

```sh
python -m uvicorn backend.app.main:app --host 0.0.0.0 --port 8000
```

Vite proxies browser-relative `/api` requests to the API. Browsers never call sandbox `localhost` directly. For the working Arena preview, use **College Connect — fresh preview (port 8080)**, not the old port-5173 preview. Start it with `npm run serve` after the API is running. This builds the frontend and uses the included standard-library Python preview server to proxy `/api` to port 8000. `npm run dev -- --port 5173` remains available for ordinary local development; port 8000 is the API, not the frontend. `npm run build` creates `dist/`; production hosting must rewrite frontend routes to `index.html` and proxy `/api` to FastAPI on the same origin.

### Explicit local-development accounts

Run `python -m backend.app.seed --demo` against a **development** database first:

| Account | Password |
|---|---|
| `student@college.demo` | `CollegeDemo!2026` |
| `faculty@college.demo` | `CollegeDemo!2026` |
| `admin@college.demo` | `CollegeDemo!2026` |

These are public demo credentials, not production secrets. The seed creates accounts/profiles, not fabricated activity or team records. New connected accounts can legitimately have empty dashboards.

## Implemented workflows

- Posts: create/edit/delete, learning/teaching intent, campus/private visibility, recommendation-use control, optional evidence files and optional GitHub/demo URL.
- Profiles: activity timeline and source-linked topic suggestions; review/edit/dismiss suggestions without silently declaring expertise. Source edits invalidate old reviews. Self-declared skills remain separate.
- Author-assisted topic extraction: optional **Suggest topics with KeyBERT** in connected post/requirement drafts. Candidates are applied only when the author selects them.
- Recruitment: separate project requirements, role-specific required/desirable skills and vacancy limits, owner editing/status management, applications and invitations with server-authorized decisions.
- Teams: accepted memberships are created transactionally; completion records every actual member’s role and individual contribution. Only the owner can record completion. Participation is not a performance rating.
- Student skill gaps: connected mode uses the backend as the authoritative calculation for required/desirable skills, self-declarations, reviewed learning and activity evidence; link relevant exchanges and workshops.
- Skill Exchange: owned offers/requests and cross-account pending/accepted/declined/withdrawn connection requests.
- Workshops: authorized organizer publishing/editing/cancellation/completion, registration/cancellation and organizer-recorded attendance. Future attendance/completion is rejected; attendance never creates proficiency.
- Portfolio: explicit featured personal work plus completed project participation, referencing source records.
- Faculty: actual owned requirements/applicants and campus aggregate planning reports. Minimum cell size 5 and complementary suppression; no individual student drilldown. Separate suppressed applicant-gap counts and CSV export.
- Admin: real campus user-role changes, session revocation after role changes, project records and content reports. Separate hide/restore actions enforce content/file visibility and retain moderation history; report resolution alone does not change visibility. Students can submit reports from campus posts/project details.
- In-app notifications for recruitment and exchange decisions. This does not include email delivery or a chat-thread service.

## Real recommendation stack

`KeyBERT` + Sentence Transformers **all-MiniLM-L6-v2 (384D)** + scikit-learn cosine similarity + custom Python ranking. No external LLM API, vector database, GNN or collaborative filtering.

```
S_hybrid = .35*S_semantic + .30*S_skills + .15*S_role
         + .15*S_availability + .05*S_experience
```

Each active factor is on a 0–1 scale. Missing factors are omitted and remaining weights renormalized to sum to 1. The UI exposes factors, effective weights, source links, reasons and limitations under **How this ordering was calculated**. Scores are compatibility signals, not ability/performance percentages.

Connected **Projects for you → Find matches** ranks eligible open project roles from saved campus data. Requirement owners use **Recommended Members → Find matches**. Existing members, full teams and filled roles are excluded. Private candidate activity is excluded from owner-visible matching. Learning requests do not count as implementation experience; repeated activity is deduplicated and experience contributions are capped. Newcomers are not required to have prior project records. Availability compares stated upper-hour estimates and explicitly requires confirmation.

Models download once when first used. Inference runs locally on CPU. Bounded in-process caches avoid recomputing identical texts; the PostgreSQL `embeddings` table is reserved, **not** a claimed persistent embedding cache. Model failures show an error; no curated scores are substituted in connected mode.

## Structure

- `src/App.jsx`: existing shell, route grouping, session restoration, save feedback and mode boundary.
- `src/services/api.js`, `workspaceApi.js`, `catalog.js`: same-origin API client, explicit domain writes and server-to-view mapping. No whole-state database overwrite.
- `src/services/profileSignals.js`, `studentGaps.js`, `participation.js`: source-aware profile/gap/participation logic.
- `src/components/`: shared UI and focused review, completion, recommendation and evidence workflows.
- `backend/app/`: domain routers, authentication, protected byte storage, aggregate reporting and Python AI.
- `backend/sql/001_initial.sql`: idempotent PostgreSQL initialization schema.
- `backend/tests/`, `checks/`: real database/API/model tests and browser regressions.

## Navigation and routes

Student: **Home · Discover · Teams · Activity · Profile**. Faculty: **Projects · Applicants · Skill Gaps · Workshops**. Admin navigation remains separate. Account access is in the sidebar.

Existing routes remain: `/projects`, `/projects/:id`, `/teammates`, `/people/:id`, `/student-posts`, `/posts`, `/recruitment`, `/teams`, `/applications`, `/profile`, `/portfolio`, `/skills`, `/workshops`, `/faculty`, `/faculty/applicants`, `/faculty/skill-gaps`, `/admin`, `/admin/projects`, `/admin/reports`, `/welcome`. Added: `/account` and `/projects/:id/skill-gaps`.

## Verification

```sh
npm run build
npx playwright install chromium
npm run check                  # 11 local-demo/navigation/privacy suites
npm run check:connected        # 2 cross-account suites; API + demo seed required
python -m pip install -r backend/requirements-dev.txt
python -m pytest backend/tests -q  # dedicated _test PostgreSQL database required
```

Connected browser checks create clearly prefixed development records and use the public seed accounts. Run them only against a disposable development campus, never production. Backend tests truncate their dedicated `_test` database, not the app database.

## Remaining production work and boundaries

This is a working development implementation, **not a production-readiness claim**:

- Institutional email verification/SSO, approved campus onboarding, password recovery and multi-campus enrollment policies are not implemented. Public signup currently creates a student in the demo campus.
- Configure HTTPS/secure cookies, private secrets, request/proxy limits, durable PostgreSQL/file volumes, backups, monitoring and malware scanning before real use. The rate limiter is single-process/in-memory; file checks validate supported signatures, not authenticity or malware safety.
- Schema initialization is idempotent, not a full versioned upgrade/rollback migration system. Server packages, model caches and runtime PostgreSQL data are not included in the source ZIP/workspace snapshot.
- Directory/feed APIs are not paginated; ranking bounds candidates to 50 projects / 100 students. Larger campuses need pagination, load testing and operational tuning.
- Ranking weights are transparent defaults, not empirically calibrated or validated fairness/accuracy claims. Synonym normalization/skill-ontology expansion and persistent revision-keyed embedding storage remain future work.
- Extracted topics are draft suggestions, not automatic expertise updates. Completion and attendance are declared participation records, not certification. Admins can manually hide/restore reported posts and projects, separately from report resolution; there is no automated content-removal system.
- Demo browser data is not automatically migrated to accounts. There are no push updates, email delivery, chat threads or GitHub/CV ingestion.

The historical design audit remains in `docs/SYSTEM_DESIGN_AUDIT.md`; its old implementation-status table is superseded by this README and `docs/IMPLEMENTATION_STATUS.md`.

### Embedded-preview sign-in fallback

The running Arena preview opts into a tab-scoped preview session because some embedded browsers block cookies entirely. It still uses real PostgreSQL sessions, CSRF and role/ownership checks; no account authorization is bypassed. Its short-lived token is stored in sessionStorage, not the demo data store. It is explicitly labelled on Account. This is a development-preview fallback, disabled by default in the backend and not recommended instead of first-party HttpOnly cookies in production. See backend setup documentation for `ALLOW_PREVIEW_SESSION`. A separate tab may require sign-in again in this mode.
