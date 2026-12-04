# Outstanding audit fixes — implementation and verification

Date: 4 November 2026. This follow-up supersedes the six corresponding limitations in the historical `FINAL_E2E_AUDIT.md`; it does not turn the project into a production-certified system.

## Implemented, one logical change at a time

| Audit finding | Change | Executed verification |
|---|---|---|
| Faculty skill demand | Recruiting, non-full projects contribute the union of global skill tags and required skills of unfilled roles, once per project/normalized skill. Desirable-only role skills do not count as required demand. Supply counts active students' self-declarations once per student. Applicant counts exclude non-student/inactive accounts and hidden projects. Existing minimum-cell/complement suppression remains. The UI receives exact contributing project IDs from the report instead of re-deriving them from global tags. | New API regression: 10 students, 5 declaring Python; duplicate/case-variant tags, two roles requesting the same skill, desirable-only exclusion, filled-role and full-project handling. Passed. |
| Student skill gaps | Connected UI consumes `/projects/{id}/my-skill-gaps` as the authoritative calculation. Backend returns required/desirable classifications, self-declarations, reviewed learning, activity evidence and matching learning resources. Required takes precedence when also listed as desirable. Loading/error/retry and stale-role response handling are included. | API tests cover declarations, private own activity, accepted learning reviews, duplicate required/desirable skills, different roles and unknown-role 422. Real browser check verifies each displayed row/classification/status against the API response, including desired Rust. Passed. |
| Admin moderation | Admins can hide/restore reported posts and projects. Visibility is enforced in normal lists, direct file access, project operations, teams/applications/invitations, AI inputs/results and faculty demand. Authors cannot edit hidden content to bypass moderation. Actions retain actor, reason and timestamp. Existing rows/files are retained. Report resolution is separate and never implicitly hides/restores content. | API tests cover student denial, cross-college admin denial, hidden file/post access, blocked edits, duplicate actions, action history, separate resolution, restoration and preserved records/bytes. Real admin browser hides, resolves and restores while a distinct viewer verifies visibility. Responsive checks at 390/768/1440 px passed. |
| Input validation | Optional post dates accept empty or real `YYYY-MM-DD` dates, not malformed/impossible dates. Workshop/completion dates use the same strict date format requirement. Skill tags are nonblank strings of at most 100 characters; IDs that identify a recipient/member/report target must be positive. Evidence/portfolio URLs require a valid HTTP(S) host/port, no whitespace/control characters or embedded credentials. Existing unknown-field rejection remains. | API regression checks 17 malformed payload variations on both create/edit, valid leap day, optional empty date and valid URL. Each malformed post returns 422; failed edits do not alter saved data. Passed. |
| Teammates key warning | Role/availability filter options omit missing optional profile values and deduplicate the entire list, including the sentinel. Every remaining option has a stable nonempty key. | Real connected development-browser check with incomplete profiles captured no key warnings and no blank/duplicate options. Passed. |
| Profile-save performance | Profile PUT returns its canonical, committed profile. Client applies this response and updates affected cached identity displays (profile/user, own posts/project ownership, current-person catalog row, team members, own application names and admin user row) without a full workspace fetch. Other state is retained. Failures do not optimistically overwrite the profile. Complex mutations retain the existing full refresh for safety. | Network assertion: exactly **1 PUT request**, down from 15 observed in the audit. Final run: **121 ms**, versus the audit's approximately 875 ms on a small local dataset. Checked canonical skill deduplication, owner/team names via client-side navigation, SQL-backed profile reads and full reload persistence. Passed. These timings are not a controlled load benchmark or production guarantee. |

## Final executed regression results

- `python3 -m pytest backend/tests -q`: **22 passed in 27.87 seconds** (original tests plus six new regression tests). Dedicated `_test` database; actual model tests included.
- `npm run build`: **passed**, 1,623 modules; final JS 417.78 kB / 123.22 kB gzip, CSS 49.34 kB / 10.32 kB gzip. React Router's existing ignored `use client` build notices remain nonfatal.
- `npm run check`: **11 local browser suites passed**. These are local-mode checks, not claimed as backend persistence evidence.
- `node checks/connected-workspace.mjs`: **passed** actual account/profile/post/file/review/project/AI/application/team/contribution workflows.
- `node checks/connected-community.mjs`: **passed** actual cross-account exchanges/workshops/attendance, faculty authorization, admin roles/revocation and responsiveness.
- `npm run check:fixes`: **passed** new connected admin moderation, incomplete-profile filters, single-request profile save, cached identity consistency, reload persistence and canonical UI/API gaps. Defaults to working built preview on port 8080.
- The new Teammates check also ran against the Vite development build to capture React development warnings, not just production output: **passed**.
- Real HTTPS iframe partitioned-cookie sign-in/reload/logout: **passed**.
- All-cookies-stripped preview session sign-in/profile/reload/logout: **passed** (scratch port substitution for the existing check's hardcoded 5174).

Logs and the nonsecret database-preservation summary are in `docs/verification/`.

## Preservation and deployment details

- A pre-change database dump was restored into a separate temporary database and compared to the live DB. Every original row across **22 checked tables** remained unchanged; new test records were additive. The temporary comparison database was then removed. Existing protected evidence bytes and a pre-change session/project were also checked after restarting the API.
- `002_content_moderation.sql` is additive/idempotent. Startup runs the ordered SQL scripts without dropping/truncating development data. This is not a full migration-ledger/rollback framework.
- `src/styles.css` is byte-for-byte unchanged (SHA-256 `ef89d205cdfc1a4c47bc277b729330a33a75557d24bd0689dcbf1917e42a4538`). No colours, green accents, fonts or global design tokens changed. New moderation controls use existing components/classes, with scoped wrapping to avoid mobile overflow. Original baseline screenshots were restored after browser checks.
- The working built preview is port **8080**. `npm run serve` rebuilds it and runs the included standard-library preview proxy. API remains on port 8000. The temporary development preview on 5173 was stopped after regression testing.
- `DOWNLOAD_AND_RUN.md` documents fresh setup and restoring the included DB/upload snapshot. The backup omits saved sessions so a restored installation requires a new sign-in. Its restoration, retained moderation history and API startup/login/profile/admin-report access were tested in an isolated database; see `docs/verification/backup-restore.log`.

## Intentional scope limits / remaining work

- Moderation is reversible hide/restore of reported posts/projects, not hard deletion, automatic detection, account deactivation, or a full institutional disciplinary system. Previously delivered notification text or already-downloaded files cannot be recalled from other devices.
- Local prototype mode intentionally retains its separate demonstration calculations/data. Connected mode uses the actual backend gap calculation; API failure is shown rather than silently replaced with demo results.
- Only profile mutations received the targeted refresh optimization. Initial workspace hydration and complex multi-resource mutations still fetch multiple resources. Pagination, pooling/query tuning, broad load tests and the 50-project/100-student recommendation caps remain production work.
- No realtime push updates were introduced. Other accounts refresh/reload to observe changes. Moderation authorization and file restrictions are server-enforced immediately even if a browser still displays old cached text.
- No claim of production readiness: institutional identity/recovery, first-party HTTPS deployment, shared rate limiting, malware scanning, durable storage, tested backups/disaster recovery, independent security testing and AI quality/fairness evaluation remain.
- Automated Chromium responsive checks are not physical-device/Safari/Firefox or comprehensive assistive-technology certification.
