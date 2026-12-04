# What to edit when you want to change something

**These are instructions for future changes, not changes made to the app by this guide.** Keep the existing green design unless you intentionally decide otherwise. First make a source copy/branch and a database/upload backup. Use VS Code's global search (Cmd+Shift+F on Mac) to find exact text/functions; one label can appear in several contexts.

## 1. Frontend file map

**Where the screens are.** `src/AppRoutes.jsx` lists every URL and the page component it renders, in one place. Screens are grouped by area: `src/pages/discover/` (finding projects and people), `src/pages/workspace/` (your own posts, profile, teams, portfolio, Skill Exchange), `src/pages/manage/` (faculty and admin). Shared layout parts are in `src/components/layout/`.


| I want to change… | Start here | What else to check |
|---|---|---|
| Browser-tab title / HTML metadata | `index.html` | This does not change the navbar branding. |
| App shell, sidebar, header, mobile tab bar | `src/App.jsx` and `src/components/layout/` | `WorkspaceSidebar.jsx` (menu), `WorkspaceTopbar.jsx` (header), `MobileBottomNav.jsx`, `NativeSignInGate.jsx`, `Toast.jsx`. The sample landing page is `src/pages/manage/LandingPage.jsx`. |
| Colours, green accent, fonts, borders, spacing, breakpoints | `src/styles.css` (base), `src/workspace.css` (current refinements, loaded afterward) | Shared root tokens include `--green`, `--green-dark`, `--green-light`, `--bg`, `--surface`, `--ink`, `--muted`, `--border`, `--radius`. Some rules also use literal colours. Change deliberately, not a blind global replacement. |
| Menu labels/grouping | `src/data/navigation.js` | Actual route definitions are in `App.jsx`; changing a link alone doesn't create a working route or grant access. |
| Student home screen | `src/pages/Dashboard.jsx` | Real connected data comes from workspace/API services. |
| Login/create-account form | `src/pages/Account.jsx` | Backend validation/auth is `backend/app/auth.py`; don't put demo passwords in the form source. |
| Explore projects, project details, teammates, person page | `src/pages/discover/` — `ExploreProjects.jsx`, `ProjectDetail.jsx`, `FindTeammates.jsx`, `PersonProfile.jsx` | Cards/helpers are in `src/components/UI.jsx`; real data mapping is in `src/services/workspaceApi.js`. |
| Profile, own posts, applications, teams, portfolio, Skill Exchange | `src/pages/workspace/` — `MyProfile.jsx`, `MyPosts.jsx`, `MyApplications.jsx`, `MyTeams.jsx`, `MyPortfolio.jsx`, `SkillExchange.jsx` | Shared create/edit dialogs are in `src/components/Forms.jsx`; backend endpoints differ by resource. |
| Student community feed | `src/pages/StudentPosts.jsx` | Use campus/private/hidden visibility rules; do not replace connected data with samples. |
| Recruitment views | `src/pages/Recruitment.jsx` | Server decisions/capacity are in `projects.py`; member recommendations use dedicated components. |
| Faculty aggregate screen | `src/pages/SkillGaps.jsx` | Report calculation/privacy is in `backend/app/reports.py`, not just the table. |
| Student role-specific gaps screen | `src/pages/StudentSkillGaps.jsx` | Connected calculation is the `/my-skill-gaps` endpoint in `backend/app/ai.py`. `src/services/studentGapAnalysis.js` supports the separate local demo mode. |
| Faculty/admin screens and moderation controls | `src/pages/manage/FacultyWorkspace.jsx`, `src/pages/manage/AdminConsole.jsx` | Permissions and actual hide/restore enforcement must remain in the backend (`reports.py`). |
| Workshops | `src/pages/Workshops.jsx` | `backend/app/learning.py` enforces host, dates, attendance and workflow state. |
| Shared buttons/cards/modal/avatar/tags | `src/components/UI.jsx` | Recheck every page using a shared component. |
| Upload controls/download buttons | `src/components/EvidenceFiles.jsx` | Bytes, validation and permission checks are in `backend/app/files.py`; authenticated fetch is in `src/services/api.js`. |
| Visible live AI matches/explanations | `src/components/LiveRecommendations.jsx`, `RecommendedMembers.jsx` | Model/ranking logic is backend-side; changing displayed text does not change model behavior. |
| Topic suggestions | `src/components/TopicSuggestions.jsx` | KeyBERT endpoint is in `ai.py`; author review must remain explicit. |
| Source review and profile suggestions | `ProfileSuggestions.jsx`, `ActivityProfile.jsx`, `src/services/profileSignals.js` | Source edits invalidate reviews; don't silently turn tags into verified skills. |
| Connection/attendance/completion controls | `ConnectionRequests.jsx`, `TeamCompletion.jsx`, corresponding page | Maintain actual identities and server workflow constraints. |
| HTTP errors, timeouts, cookie/header transport, CSRF | `src/services/api.js` | Any change here affects all connected features and authentication; test both transport modes. |
| How API rows become UI objects / saving fields | `src/services/workspaceApi.js` | Server uses keys such as `owner_id`, while UI often uses `ownerId`. Keep mappings consistent. |
| Local sample people/projects/activity | `src/data/mock.js`, `src/data/community.js` | These change only demo data, not PostgreSQL records. Browser localStorage may already override an initial sample. |
| Local browser demo persistence | `src/services/localWorkspaceStore.js` | Don't copy connected private records into the demo store. |

## 2. Backend/database file map

| I want to change… | Files / considerations |
|---|---|
| Add/change an API endpoint | Its domain router in `backend/app/`; register a new router in `main.py` only if genuinely needed. Keep authentication/CSRF/college/ownership checks. |
| Request fields, required values, lengths or date validation | `schemas.py` plus domain-specific validation. HTML `required` alone is insufficient. |
| Authentication/password verification | `auth.py`; update auth tests. Stored hashes/sessions must remain compatible or require a carefully planned migration. |
| Account roles/password reset as an operator | Use `manage.py` CLI, not hardcoded IDs/SQL from React. See account documentation. |
| Demo account provisioning | `seed.py`; explicit `--demo`, mismatch detection and safe repair must remain. Never auto-seed known passwords at production startup. |
| Profile/post behavior | `profiles.py`; check frontend form/body mapping and review invalidation. |
| Project roles, applications, invitations, members/completion | `projects.py`; preserve transaction locks, capacity/role eligibility and current state transitions. |
| Exchanges/workshops/attendance | `learning.py`; preserve owner/organizer and role restrictions. |
| Faculty demand/supply/privacy | `reports.py`; keep one-project/one-student counting semantics and suppression. Use tests, not visual inspection alone. |
| Admin reports/hide/restore | `reports.py`; hidden visibility must also be enforced in `profiles.py`, `projects.py`, `files.py`, `ai.py` and report queries. A button alone isn't moderation. |
| Upload types/size/content validation | `files.py`, global body limit in `main.py`, and any proxy body limit. Keep these compatible. Validate bytes, not only extensions. |
| Where files/models are stored | Environment `EVIDENCE_STORAGE` / `MODEL_CACHE`; don't change opaque file keys in SQL or rename existing files. Migrate bytes with matching metadata. |
| DB host/name/password | Private `.env.local` / hosted service environment. Not `src/` and not `vite.config.js`. Restart the API after changes. |
| DB column/table/index | Add a reviewed additive SQL file in `backend/sql/`, update affected queries and schemas/mapping/tests. Preserve existing records and test restore/migration on a copy. |
| Model/ranking factors/weights | `recommendations.py`; saved-record assembly/eligibility in `ai.py`; tests in `test_recommendations.py`/API tests. Keep 384D/model compatibility and transparent explanations. |
| API rate limits | `rate_limit.py` and checks in auth/AI routes. Current mechanism is per-process; adding workers does not create shared rate limiting. |
| Static demo proxy | `scripts/serve-preview.py`; configurable `PORT` and `API_PORT`. For hosted service use a real reverse proxy/TLS, not this script. |

## 3. Example: add a new profile field safely

Suppose you later want an optional `department` field. Do not edit only a text box.

1. Back up and work on a copied DB/source branch.
2. Decide whether it belongs in existing profile JSONB details or needs a separate indexed/relational column. JSONB can hold flexible details without a new table, but schema/validation still matters.
3. Add a bounded optional field to `Profile` in `backend/app/schemas.py`.
4. Check `profiles.py` includes it in saved details and returns it. Existing code uses model dumps for details, but inspect what is excluded.
5. Add it to the profile form in `src/pages/workspace/MyProfile.jsx`.
6. Add it to the profile request body in `workspaceApi.js`; otherwise the field can appear in the form but never reach the server.
7. Check initial profile mapping and `applySavedProfile` preserve/update it and any related views.
8. Add tests for missing/valid/invalid values and create/edit/reload persistence.
9. Test old profiles without the field and inspect the committed DB record.
10. Build, restart the API, and check a clean browser. Never claim persistence just because a label changed onscreen.

This is a checklist/example; the field has not been implemented by this documentation update.

## 4. Example: change a required project skill

If you mean **one existing requirement**, edit it through its owner UI. Do not modify sample data or ranking weights.

If you mean the **skill requirement rules**:

- Role definitions/required/desirable fields: project form and `Project`/`Role` schemas.
- Saving/loading: `projects.py` and `workspaceApi.js`.
- Connected student gap semantics: `ai.py` endpoint, consumed by `StudentSkillGaps.jsx`.
- Faculty demand: `reports.py` counts global tags and required skills of unfilled roles once per project.
- Ranking: `recommendations.py` must still use explicit declarations/activity appropriately.
- Tests: duplicate/case variants, required+desirable overlap, role changes, full roles/teams, small cohorts and private/hidden evidence.

Do not “fix” connected gaps by independently calculating another version only in React.

## 5. Example: change an API URL or port

- Local Vite proxy target: `vite.config.js` (default API `127.0.0.1:8000`).
- Built Python preview: `API_PORT=8001 PORT=8081 npm run serve` after starting FastAPI on 8001.
- Hosted site: Nginx `/api/` proxy and systemd API port must agree.
- Browser service code should continue using relative `/api`. Do not hardcode the server's localhost address into browser fetch calls.
- Recheck cookies/HTTPS and actual file downloads; a successful homepage alone does not verify the API.

## 6. What not to edit as your source

- **`dist/`:** generated build. Edit `src/`, then rebuild.
- **`node_modules/` / `.venv/`:** installed dependencies. Change reviewed requirement/lock files, not random package files.
- **`.dump`:** binary backup. Restore privately into a separate DB; don't edit it as text.
- **Opaque upload filenames:** referenced by SQL metadata; arbitrary renaming breaks files.
- **Password hashes/session rows:** use trusted account tools; do not paste plaintext or fabricate sessions.
- **Old audit logs:** historical evidence. Add a new test report when behavior changes; don't rewrite an old pass to conceal a later failure.

## 7. Minimum tests after a change

- UI-only text/layout: relevant route/browser checks and `npm run build`; check mobile and keyboard behavior.
- Backend field/validation: relevant pytest module, malformed inputs, ownership/CSRF and actual saved records.
- Shared workflows: separate accounts, decision states and reload/persistence.
- Login/roles: clean contexts with `checks/demo-logins.mjs`, direct backend denial checks.
- Upload/privacy/moderation: actual bytes before/after hide/restore/restart; unauthorized access tests.
- AI: actual model tests and saved-record recommendations; not only sample cards.
- Database/schema: first backup, test against a restored copy, then verify all original data and bytes remain.

For exact commands see `COMMANDS_CHEATSHEET.md`. Tests create/modify data, so use the dedicated `_test` DB and disposable demo accounts.

## Latest workspace components

- `src/components/Notifications.jsx`: notification popup and read/dismiss/empty behaviour.
- `src/components/AdminUsers.jsx`: admin search/user table and confirmed role changes.
- `src/components/ConfirmationDialog.jsx`: small reusable async confirmation dialog.
- `src/services/focusTrap.js`: shared keyboard focus boundaries for dialogs and the mobile drawer.
- `src/services/projectSearch.js`: pure project filtering and deterministic ordering; unit checks in `checks/project-discovery.mjs`.
- `backend/tests/test_project_catalog.py`: actual role occupancy and batched catalog-query regression checks. No migration/schema changes were needed.

See [UI_UX_CHANGE_REPORT.md](UI_UX_CHANGE_REPORT.md) and [the detailed file inventory](docs/UI_UX_MODIFIED_FILES.md).

### Dashboard composition in the latest redesign

`src/components/DashboardHero.jsx` owns the welcome/search area and direct workflow shortcuts. `src/pages/Dashboard.jsx` still owns its data-driven team/recommendation/activity sections. `src/workspace.css` is now the visibly distinct forest-green workspace layer; edit this file for the current shell/cards/responsive appearance. No extra style library or third stylesheet was added. See [VISUAL_REDESIGN_REPORT.md](VISUAL_REDESIGN_REPORT.md).


## Selective premium depth (5 November 2026)

The approved green workspace remains in `workspace.css`. Additive depth styles live in `src/premium-depth.css`, loaded afterward. Main 3D is only on `/welcome`; `/` is still the role-aware dashboard.

- Landing composition: `Landing` in `src/pages/manage/LandingPage.jsx`.
- Policy/lazy loading/static CSS fallback: `src/components/experience/CollaborationVisual.jsx`.
- Object shapes/green materials: `collaborationGeometry.js` in that folder.
- Camera, light, shadows, DPR and disposal: `collaborationScene.js`.
- Coalesced on-demand rendering: `demandLoop.js`; do not replace it with an always-running frame loop.
- Lightweight account/dashboard mark: `DepthMark.jsx` (CSS only).
- Real compatibility badge: `MatchExplanation` in `src/components/LiveRecommendations.jsx`; use the existing returned score, never invented percentages.
- Checks: `npm run check:depth`; real score comparison: `check:depth:connected` with private test credentials and a restored isolated demo instance.
- Actual before/after and measured results: `Premium-3D-Before-and-After.html` / `PREMIUM_3D_REPORT.md`.

Do not import Three.js into forms, dashboard, shared UI or the application entry point. Keep geometry decorative, and preserve reduced-motion/Save-Data/low-memory/static fallback and all resource cleanup.


## Account reliability and friendly 3D design

- Account composition/connected confirmation: `src/pages/Account.jsx`.
- Form presentation and password visibility: `src/components/account/AccountForm.jsx`.
- Validation, connection check and auth/workspace recovery: `src/hooks/useAccountAccess.js`.
- Decorative CSS 3D object/interaction lifecycle: `src/components/experience/AccountArtwork.jsx`.
- Account-scoped styling/motion/responsiveness: `src/account.css`.
- Full-response timeout and transport errors: `src/services/api.js`; preserve cookies, CSRF and opt-in preview sessions.
- Focused tests: `checks/auth-timeout.mjs` and `checks/auth-access.mjs` (isolated database required for signup).
- Actual report/comparison: `ACCOUNT_AUTH_REPORT.md` and `Account-Before-and-After.html`.

No backend auth API or role policy changed. Do not duplicate registration when only workspace loading failed.
