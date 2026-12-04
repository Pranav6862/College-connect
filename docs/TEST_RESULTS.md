# Final verification — 30 October 2026

## Passed

| Command | Result |
|---|---|
| `npm run build` | 1,623 modules; production bundle successful |
| `npm run check` | 11 browser suites passed; no captured JavaScript page errors |
| `npm run check:connected` | 2 real cross-account browser suites passed; no captured JavaScript page errors |
| `HF_HUB_DISABLE_TELEMETRY=1 TOKENIZERS_PARALLELISM=false python3 -m pytest backend/tests -q` | **16 tests passed** against separate PostgreSQL `_test` database and real CPU model |

Latest production output: CSS **49.34 kB** (10.32 kB gzip); JS **413.40 kB** (121.65 kB gzip). Green CSS and responsive design tokens remain unchanged. Vite reports React Router's non-blocking ignored `use client` directive warnings; bundling succeeds.

## Browser coverage

**Existing/local workflows:** route smoke checks, post CRUD/persistence, profile review/source invalidation, recruitment/invitations, role-specific student gaps, member contributions/completion, portfolio selection, exchanges, workshop registrations/attendance/cancellation, faculty small-cell/complement suppression, CSV/planning workflows, five-section student/four-section faculty navigation, admin separation, search/back/tab state, focus trapping/Escape, independent desktop sidebar and mobile drawer, 700/701px handoff, and responsive route checks at mobile/tablet/desktop sizes.

**Connected workspace:** actual student signup and session restoration; PostgreSQL profile/post writes; protected byte upload/download; author-reviewed KeyBERT candidates; reviewed source topics; role-specific requirement publishing/editing; real MiniLM member recommendations; cross-account application acceptance; only actual members in completion; edited completion roles/contributions; source-edit review invalidation; private evidence denial to another account; featured-selection preservation during post edit; content reporting; new-tab HttpOnly-session restoration; sign-out back to a separate demo.

**Connected community/management:** actual exchange requests and acceptance across accounts; faculty workshop publishing; student registration; organizer attendance and completion; faculty report rather than demo data; server-enforced forbidden admin access; real role updates with session revocation; responsive connected workshop layouts.

## API/model coverage

Authentication/CSRF/logout, college isolation, private post/file access, supported-byte validation and physical cleanup, review invalidation and featured metadata preservation, vacancy/capacity guards, occupied-role editing constraints, actual application/invitation acceptance and membership/completion, future attendance/completion denial, faculty cohort suppression, content report resolution, administrator session revocation, rate limiting, 384D embeddings, KeyBERT extraction, bounded normalized hybrid factors, duplicate-activity deduplication, no experience boost from learning requests, empty/newcomer profiles, existing-member/filled-role exclusions and owner-only member matching.

## Regressions found and fixed

- Prevented demo actions from appearing during an authenticated session reload; restoration now also works in a new tab without relying on the demo role/session-storage flag.
- Preserved explicit portfolio selections during post edits.
- Corrected completion views to display recorded contribution roles and completion dates, not stale recruitment roles.
- Added stable accessible names for edited textareas and visibility controls.
- Updated obsolete faculty tests to require suppression instead of expecting small identifiable counts; kept the stronger privacy behavior.
- Made the navigation check wait for the actual rendered mobile navigation rather than inspecting an unfinished session-loading state.

Generated browser-test accounts/content were removed selectively from the development app database after verification. Seed accounts remain. The source archive excludes runtime database/model/upload data and installed dependencies.

These checks verify implemented behavior in this development environment. They are not a claim of production capacity, institutional security certification, measured recommendation accuracy or fairness validation. Remaining work is listed in README.

## Embedded-preview authentication fix

Added and passed `node checks/embedded-auth.mjs`: actual cross-site HTTPS iframe sign-in with third-party-cookie restrictions, a Secure/HttpOnly/SameSite=None/Partitioned session cookie, reload persistence and cookie deletion at logout. A separate backend regression checks cookie flag emission on Python 3.13, including Starlette's cached response headers. The preview API now uses the embedded-cookie configuration; default local first-party development remains SameSite=Lax. Account errors distinguish blocked session persistence from invalid credentials and explain that signup may already have succeeded.

## Cookie-free preview transport

Added and passed `node checks/cookie-free-auth.mjs`, explicitly stripping outgoing cookies and incoming Set-Cookie and clearing the browser cookie jar. Login, authenticated profile access, full-page reload and logout succeed with no session cookies. Added an API test for the opt-in header transport, CSRF enforcement, student/admin isolation, default-disabled behavior and server-side revocation at logout. Preview mode retains the same server authorization; its script-readable, tab-scoped eight-hour token has different XSS exposure, documented in README.

Latest build after this fix: 1,623 modules; CSS 49.34 kB (10.32 gzip), JS 414.61 kB (122.16 gzip). Earlier bundle sizes above describe the preceding revision.
