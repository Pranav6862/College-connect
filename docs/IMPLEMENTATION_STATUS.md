# Implementation status — 30 October 2026

The app now has two deliberately separate modes: browser-local demo and authenticated PostgreSQL workspace. The old design audit is historical, not the current feature checklist.

## Completed in this implementation

1. Reviewable, source-linked profile updates and explicit learning/teaching intent.
2. Student role-specific gaps, peer/workshop links and non-inference of proficiency.
3. Actual-member completion/contribution records and explicit portfolio selections.
4. Skill Exchange connection decisions and workshop lifecycle/registration/attendance.
5. Privacy-suppressed faculty aggregate reporting without student drilldowns.
6. PostgreSQL schema, real sessions/CSRF and college/role/ownership authorization.
7. Protected evidence byte storage/download/deletion with database metadata.
8. MiniLM 384D, KeyBERT, cosine similarity and explainable five-factor Python ranking.
9. Same-origin API client and integration into existing student/faculty/admin screens.
10. Owner requirement editing, role/vacancy validation, in-app notifications, content reports and real admin role changes/session revocation.
11. Session restoration/loading boundary that prevents interacting with demo records during an authenticated reload. Connected data is never written into the demo browser store.
12. Reproducible setup documentation, browser/API/model checks and updated source archive.

The original green CSS/design remains unchanged by the backend integration. Existing local workflows and navigation are retained, not replaced by a new UI.

## Explicit boundaries

- Post mentions, author-selected KeyBERT candidates, reviewed learning, completed participation and attendance do not certify expertise.
- Local demo recommendations remain labelled curated previews. Connected ranking uses saved server records; model failures do not fall back to mock scores.
- Requesting a connection/invitation creates a real in-app record, not an email or chat conversation.
- Report resolution records an admin decision; no automatic content removal or authenticity verification is claimed.
- Institution-managed signup/verification/SSO, password recovery, production operations, pagination, calibrated recommendation evaluation and persistent embedding caching are not finished. See README for the full list.
- Source ZIP includes code/schema/checks, not installed dependencies, runtime databases, model binaries, evidence uploads or private credentials.

## Verification record

Individual steps were built and checked during implementation. Final consolidated results are recorded in `docs/TEST_RESULTS.md` after rerunning the suite; screenshots alone are not treated as functional proof.
