# College Connect — incremental workspace refinement

Date: 4 November 2026.

## Safety and scope

Checkpoint 1 remains the independent, documentation-inclusive archive in `checkpoints/checkpoint-1/`. Its SHA-256 is `7f910697b5173e296d60e0d2fea8c4e3518a600030864293ea2937bf24e0ceb6`. No schema or migration changes are planned. Preserve routes, authorization, protected uploads and the actual Python AI implementation. Restore the existing private dump into an empty runtime DB only; mutation-heavy browser tests use another DB. Do not reseed/reset the runtime DB.

## Inspection

- React router shell, five role-specific sections and accessible mobile drawer exist in App.jsx.
- UI.jsx provides cards, headings, tags, dialogs and empty states. styles.css has the warm green tokens and established responsive rules.
- Discovery.jsx owns project filtering; query state is URL-backed. Workspace.jsx handles posts, applications, teams, portfolio, profiles and exchange.
- API calls live in api.js/workspaceApi.js. Profile updates already apply the canonical response; other related workflows currently refresh the workspace to maintain consistency.
- FastAPI uses PostgreSQL relationships and server-side roles; evidence bytes are outside PostgreSQL. Recommendation requests use the real MiniLM/KeyBERT backend, with no substitute mock scores.

## Pass 1 — shell and consistent visual hierarchy

Problem: long pages, weak visual grouping, repeated attention links, faint text and a static semester label; the campus header suggests a switch that does not exist.

Approach: retain the existing stylesheet/tokens and refine them in place, with a clearly scoped final stylesheet section; warm neutral sidebar, crisp white surfaces, compact cards, consistent controls and typography. Clarify account context, remove fake switch affordance and hardcoded semester, make dashboard priorities concise without adding artificial metrics.

## Pass 2 — practical workflow fixes

Problem: empty project search has no direct reset action; ordering labels can misrepresent actual order; notifications lack dismissal/empty feedback; modal focus trapping includes disabled controls; duplicate session reads occur on connect.

Approach: reusable result summary/filter reset; explicit deterministic project sorting; accessible notification component; shared focus utility for drawer/dialog; optional saved session passed into workspace loading to avoid a duplicate session request. Keep broad workspace refreshes after related relational writes until granular refreshes can be proven safe. Add confirmation for consequential admin role changes using the existing modal primitive.

## Pass 3 — verification and delivery

Build after each pass. Run local browser regressions, backend tests against dedicated `_test` DB, isolated connected browser workflows including actual AI, and fresh demo-role login/authorization checks. Inspect affected desktop/mobile pages, overflow, console errors and backend logs. Compare runtime non-session records and uploaded bytes before/after. Package source/build/docs/tests/private matching snapshot, excluding environment secrets, dependencies/caches and checkpoints. Do not overwrite Checkpoint 1. Record exact executed outcomes and unresolved limits in UI_UX_CHANGE_REPORT.md.
