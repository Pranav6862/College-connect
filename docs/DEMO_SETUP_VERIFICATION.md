# Final demo login and download setup verification

Date: 4 November 2026. This supplements the original audit and the six-fix verification report. Scope: credentials, reproducible setup, authorization, private backup/restore and portability. No React source, colours, green accent, typography or existing feature design was changed in this setup task.

## Actual tested credentials

All three dedicated accounts use `CollegeDemo!2026`:

- `student@college.demo` → backend role student → student dashboard.
- `faculty@college.demo` → backend role faculty → Project Requirements.
- `admin@college.demo` → backend role admin → User Management.

These are existing development passwords verified by real sign-ins, not newly invented or assumed values. Login retains the Account confirmation screen; opening the collegeconnect logo displays the role-aware root dashboard. Do not use these shared credentials on a public production deployment.

## What changed

- `backend.app.seed --demo` explicitly acknowledges known development credentials. It checks existing active status, roles and password hashes, refuses a mismatch rather than printing a misleading success, and is idempotent for valid accounts. `--repair-demo-accounts` deliberately repairs only the three dedicated identities while retaining IDs/content and revoking affected sessions.
- Added trusted operator CLI for hidden-prompt password reset and role assignment, including last-admin protection in that CLI and session revocation. No public privilege/password-reset HTTP endpoint was added.
- Damaged password hashes now deny login instead of raising a server exception.
- Default upload/model-cache paths and test-evidence paths no longer assume `/home/user`. Explicit environment settings remain supported.
- Added native Mac constraints plus separate ARM/Intel resolved dependency lock files for Python 3.11. Intel uses the older last-available native Torch 2.2.2 wheel; this is a legacy demo path, not a production recommendation.
- Added a private snapshot helper that excludes saved sessions, verifies referenced uploads exist, preserves matching upload bytes, and refuses restoration over existing public tables. It passes credentials through environment variables, not command arguments.
- Added detailed root-level Mac setup, tested credentials, auth/authorization and backup/restore documentation.

## Executed tests and results

| Check | Actual result |
|---|---|
| Existing live demo credentials | All three authenticated by real password login; correct DB-backed roles, then logout. New seed verified existing accounts without repairs or content changes. |
| Clean Linux install | A separate project copy, new Python 3.11 virtual environment, real dependency installation using pip, fresh `npm ci`, and `pip check`: passed. No system-site-packages reuse. |
| Fresh backend/frontend startup | Activated that new venv, sourced private environment, ran `python -m uvicorn ...` and `npm run serve`: passed. Isolated test ports 8001/8081 were used to avoid the running demonstration on 8000/8080. |
| New DB owner / private credentials | A new isolated PostgreSQL role with a randomly generated password owned the restored/empty test databases; restore used `--no-owner --no-privileges`. Passed. Password was kept in private scratch configuration, not logs or delivery. |
| Restored snapshot, fresh browsers | Three separate empty Chromium contexts: successful password login, correct dashboard, direct backend role/CSRF assertions, reload and logout. Ordinary HttpOnly/Lax local cookies verified and preview tokens disabled. Passed for each role. |
| Empty DB initialization | Explicit seed created the schema/three accounts; repeating it preserved account rows. Three new empty browser contexts again passed the full role-login checks. No preexisting browser session was used. |
| CLI repair/reset | Calling seed without `--demo` refused; hidden-prompt operator reset changed a real test login without printing the password; old password failed; ordinary seed refused mismatch; explicit repair restored the verified demo login. Passed in an isolated DB. |
| Authorization | Student denied faculty/admin endpoints; faculty allowed faculty report and denied admin; admin allowed admin/report endpoints. Missing CSRF denied for all roles. Public signup cannot self-select admin and an X-Role header cannot grant access. Backend tests also cover mutation/ownership/moderation controls. Passed. |
| Full backend suite, normal environment | **27 passed in 23.57 seconds** (Python 3.13). |
| Full backend suite, fresh Python 3.11 environment | **27 passed in 18.17 seconds**, one nonfatal upstream Starlette/httpx deprecation warning. |
| Actual model on fresh setup | Empty model cache downloaded MiniLM over the network; actual shape `(1,384)` and KeyBERT phrase extraction passed under Torch 2.11/Transformers 4.49/NumPy 1.26.4. |
| Intel-equivalent versions | Separate Linux Python 3.11 venv with CPU Torch 2.2.2, Transformers 4.49, NumPy 1.26.4 and SentenceTransformers 5.7 ran actual MiniLM/KeyBERT. This is a package-compatibility check, not native Intel Mac execution. |
| Mac dependency resolution | Both Python-3.11 macOS architecture lock files resolved with binary-only platform-aware resolution. Native ARM Torch 2.11 and Intel Torch 2.2.2 wheel availability was checked. This is not a Mac runtime/install certification. |
| Backup helper | With writers stopped on the target DB, generated a private dump/upload archive/manifest. Refused to restore into an already populated destination. Passed. |
| Backup/restore round trip | Restored into another empty DB: **all 23 non-session application tables identical**, saved sessions absent, all **3 referenced uploaded files byte-identical**. |
| Existing live records preserved | All 23 non-session application tables in the working DB matched the preserved pre-task snapshot; no user content/role/profile records were changed by setup verification. |
| Final live preview | After restarting the API with the latest code, all three demo logins/dashboard/role/CSRF/reload/logout checks passed again against port 8080. |
| Frontend build | Passed, 1,623 modules; JS 417.78 kB / 123.22 kB gzip, CSS 49.34 kB / 10.32 kB gzip. Existing ignored React Router `use client` notices remain nonfatal. |
| Final ZIP extraction/restore | The actual ZIP was extracted and its full SHA-256 manifest checked; its included dump was restored into a new DB. All three real demo logins/backend roles and all uploaded byte hashes passed under Python 3.11, with no saved sessions. |
| Frontend secrets/design | Every existing React source file matched the previously delivered ZIP byte-for-byte. No demo password literal was present in `src/` or built assets. |

Nonsecret logs are under `docs/verification/demo-setup/`. Old audit/fix logs remain historical evidence, not claims of additional tests rerun in this setup task.

## What was NOT tested

- No physical Mac, Homebrew service installation or macOS/Safari execution was available. The step-by-step guide is Mac-specific, but fresh-install runtime execution was Linux with explicitly recorded differences: OS administration/service commands, Node 20.20.2 instead of the recommended Node 22, CPU Torch index instead of native Mac PyPI Torch, and isolated test ports.
- Both native architecture dependency sets were resolved, and equivalent model stacks were executed on Linux; native Mac binary loading/hardware/browser compatibility remains unverified.
- No new full run of the older 11 local/2 connected workflow suites is claimed for this setup-only task; their earlier successful results remain in the previous report. This task ran the full backend suites, fresh role-login/authorization browser checks, frontend build and isolated setup/backup checks.
- No new production identity verification, self-service recovery, SSO, malware scanning, load testing or security certification was implemented. The Intel legacy Torch path must not be treated as a current production-security dependency baseline.

## Delivered files and safety

- `DOWNLOAD_AND_RUN.md` — ordered fresh Mac commands; random private DB password and explicit environment loading.
- `DEMO_CREDENTIALS.md` — exact verified emails/passwords, dashboard navigation and safe repair/reset.
- `AUTHENTICATION_AND_AUTHORIZATION.md` — DB identity, salted hashes, opaque sessions, CSRF, backend roles, provisioning and limits.
- `DATABASE_BACKUP_AND_RESTORE.md` — private matching backups, guarded restore and non-destructive demo resets.
- `backups/college-connect.dump` + root `evidence-files/` + snapshot metadata — updated private record/upload snapshot. Saved sessions excluded.
- `College-Connect.zip` — source, built frontend, dependencies' requirement/lock files, tests, documents, snapshot and uploads. Installed dependencies and model cache are deliberately not bundled.

Private `.env.local`, test operator passwords, TLS keys and scratch session tokens are not included. Temporary verification services/databases were removed; the actual demonstration remains on port 8080 with its API/database running.
