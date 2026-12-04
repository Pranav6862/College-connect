# College Connect — account reliability and design update

## What was found and fixed

The user reported that sign-in/sign-up buttons appeared to do nothing. On inspection the current sandbox had no running application servers, PostgreSQL runtime, installed dependencies or built frontend. The included source and saved database/upload artifacts were present. The runtime was restored into a **new, empty PostgreSQL database**, using the existing saved dump, without reseeding or overwriting another database. The live frontend remains on **8080**, with the API on **8000**.

That runtime observation does not prove the cause of every earlier browser failure. Two concrete frontend reliability/usability problems were also addressed:

1. **Response-body timeout gap:** the shared request timer was cleared after response headers, before `response.json()` completed. A server that sent headers but stalled its body could leave a form loading indefinitely. The existing deadline now covers both fetch and body reading. Auth timeout/network/malformed-response errors are visible and distinguishable. The 15-second ordinary / 180-second recommendation request limits remain; no backend auth or security rules were weakened.
2. **Unclear validation and post-auth recovery:** the old form had a 12-character password constraint but no visible explanation. New field-level errors, focus handling, password guidance/show-hide/Caps Lock indication, server status and explicit “Signing in…”, “Creating your account…” and workspace-loading feedback make each stage visible. An immediate submission lock prevents duplicate requests.

If authentication succeeds but a subsequent workspace request fails, the page now says so and offers **Retry loading workspace** with the already-returned session. It does not repeat registration or retain the password after successful authentication. A real signup followed by an injected profile-503 was recovered with **exactly one registration request**. Duplicate-email errors point users to sign-in. Email is preserved when switching modes; passwords are cleared. Successful sign-in shows a prominent confirmation and **Open workspace** action instead of leaving an ambiguous form.

## Design

- Preserved the approved forest green, sage and neutral workspace, navigation and existing routes.
- Added a focused two-column account card, welcoming copy, clearer input grouping and a distinct primary action.
- Added a custom **CSS 3D** project sculpture with real perspective/layer transforms, geometric objects and soft shadows. Its 3.6-second entrance runs once, then rests. Fine-pointer movement gives restrained parallax; no WebGL/render loop/models/textures or new dependency is loaded for the account page.
- Pause the entrance offscreen/in a hidden document; remove its observer/listener on unmount. Reduced motion disables animation/parallax. Touch does not capture scrolling. On narrow screens the form comes first and the artwork becomes a compact secondary panel.
- Mobile inputs use 16px text to avoid the usual small-input focus zoom behavior; native Safari execution was not available.
- No fake SSO, password reset, roles, achievements, statistics, user records or backend features were added.

Actual before/new sign-in/new sign-up/mobile captures are embedded in **`Account-Before-and-After.html`** for offline comparison. They are screenshots, not a live login endpoint. Open **`/account` in the 8080 live preview** to use the actual forms; reload an already-open preview once to load the new build.

## Small separated implementation

| File | Responsibility |
|---|---|
| `src/pages/Account.jsx` | Page composition, connected-account confirmation and preserved session actions |
| `src/components/account/AccountForm.jsx` | Accessible inputs, messages and presentation |
| `src/hooks/useAccountAccess.js` | Account UI state, validation, connection status, submission lock and auth/workspace recovery |
| `src/components/experience/AccountArtwork.jsx` | Lightweight CSS 3D interaction/visibility lifecycle |
| `src/account.css` | Account-only layout, responsive and reduced-motion styles |
| `src/services/api.js` | Focused full-response timeout / error handling repair; same endpoints, cookies, CSRF and preview-session behavior |
| `src/main.jsx` | Loads the additive account stylesheet |
| `checks/auth-timeout.mjs` | Explicit request-failure unit tests |
| `checks/auth-access.mjs` | Real isolated-database signup/login and fault-injection browser tests |

No backend source, schema, migrations, role/auth policy, endpoint, AI code, ordinary workspace styling or existing route definition changed. Existing Three.js landing art remains separate and unchanged.

## Executed checks

Logs, JSON results and screenshots: `docs/verification/auth-refresh/`.

| Check | Actual result |
|---|---|
| Production build | PASS; existing nonfatal Router directive / large lazy-scene warnings remain |
| New auth browser suite | PASS, six grouped scenarios: real student signup/login, reload/logout, invalid fields, wrong password, duplicate email, double submission, post-auth workspace 503 recovery, offline/retry feedback, four viewport widths, motion/pointer behavior |
| Full-response timeout tests | PASS: stalled JSON body, pre-header stall, malformed JSON, server error and network failure. Deadline accelerated to 25ms in the unit test only; production stays 15 seconds |
| Real signup status | HTTP 201, student workspace loaded; new records created **only in the isolated test database** |
| Main-preview role checks | PASS: fresh Student, Faculty and Admin password login, correct dashboard, role/CSRF checks, reload and logout |
| Backend pytest | **29 passed, 22.84 seconds**, separate owned `_test` database |
| Existing local browser suites | **11 passed** |
| Existing layout suite | **45 route/width combinations passed**, plus discovery/filter checks |
| Existing connected suites | **2 passed** against an isolated restored database and upload copy |
| Existing connected UI check | PASS: duplicate-request checks, unsaved-edit preservation on injected 503, real recommendations/explanations, desktop/mobile and logout |
| Existing 3D suite | **13 grouped checks passed**; landing WebGL/idle/cleanup/fallback/touch behavior retained |
| New account layout | Sign-in and signup fit **320, 390, 768 and 1440px** without horizontal overflow; account route never requests the Three.js scene chunk |
| Offline comparison | All four embedded screenshot states and controls verified offline |
| Preservation | **23 non-session main tables unchanged**; **35 backend/backup/upload files byte-identical** to the prior full project; both checkpoints unchanged |

The new auth browser suite recorded no uncaught application exceptions. Deliberate invalid-password, offline and injected-503 cases naturally produce failed HTTP/console entries; these are not represented as a zero-console-error certification. All mutation tests used disposable owned test databases/upload copies. Temporary test servers/databases were removed afterward. The main preview remains running.

The local AI dependencies/model cache were also restored; actual MiniLM encoding returned **(1, 384)**. Real recommendations were exercised by the existing connected UI check. No AI algorithm or source was replaced by a mock.

### Bundle impact

Measured gzip level 9 file sizes, not network timings (see `bundle.json`):

| Asset | Previous premium-depth build raw / gzip bytes | Current raw / gzip bytes |
|---|---:|---:|
| Initial JS | 430,575 / 126,484 | 442,405 / 129,770 |
| CSS | 77,207 / 16,424 | 87,539 / 18,704 |
| Optional landing Three.js chunk | 544,973 / 135,632 | unchanged |

The update adds **5,566 compressed bytes (~5.4 KiB)** to initial JS+CSS, with no additional package dependency or account WebGL download. This does not establish device FPS, battery or Core Web Vitals performance. Native Mac, Safari/Firefox, physical phones, real embedded-browser privacy combinations, production hosting, broad load/security testing and WCAG certification were not executed. Chromium desktop/mobile emulation and explicit failure injections were used; landing WebGL uses SwiftShader as documented in the prior report.

## Preservation, download and future testing

`College-Connect.zip` is still the **complete application**: frontend source/build, FastAPI backend, SQL migrations, unchanged saved database dump and matching uploads, real AI implementation, tests and all setup/hosting/credentials/backup guides. Installed packages/model weights/private runtime secrets are not bundled. Follow `DOWNLOAD_AND_RUN.md`; both frontend and backend/database must be running for authentication.

Both checkpoints remain independent and untouched:

- Checkpoint 1: `7f910697b5173e296d60e0d2fea8c4e3518a600030864293ea2937bf24e0ceb6`
- Checkpoint 2: `b0d344c5f6e5b20f382e18f4f08c05cce7933e2949d834101da088b493ea2745`

The prior premium-depth full ZIP is also retained separately at `revisions/before-auth-refresh/College-Connect-Premium-3D.zip` in the workspace; this is a revision archive, not an automatically created “Checkpoint 3.” Never roll back a database over newer records as part of a source rollback.

Run `node checks/auth-timeout.mjs` without a backend for the isolated request-failure tests. For real signup tests, configure an isolated restored demonstration database/API/upload copy and its loopback preview, then run:

```sh
AUTH_TEST_ISOLATED=true BASE_URL=http://localhost:8081 npm run check:auth
```

The explicit isolation flag is required to discourage accidental user-data mutations. Port 8081 is only an example temporary loopback test target; the actual user-facing preview stays on 8080. Do not point mutation suites at real campus/user records.
