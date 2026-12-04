# Authentication and authorization — College Connect

This describes the implementation in the delivered source, not a claim of production security certification. Development demo passwords are documented separately in `DEMO_CREDENTIALS.md` and are never shipped in React source or automatically provisioned by API startup.

## 1. Account and identity storage

PostgreSQL stores user accounts in `users`: ID, college ID, normalized email, display name, password hash, current role, active status and creation time. `profiles` and `profile_skills` hold profile details/self-declared skills. Roles are `student`, `faculty` and `admin`.

Backend connections use the private `DATABASE_URL` environment variable through psycopg. React communicates with relative same-origin `/api` requests; it never connects to PostgreSQL or receives the DB connection password. `.env.local` is a private shell file you explicitly source; the application does not auto-load it. Never prefix secrets with `VITE_` or copy them into frontend source/builds.

## 2. Password hashing and verification

`backend/app/auth.py` uses PBKDF2-HMAC-SHA256 with **210,000 iterations** and a fresh cryptographically random **16-byte salt**, represented as hexadecimal. Stored format is `salt:derived_hash`. No plaintext user password is stored in `users`.

Login recomputes the derived hash using the stored salt and uses `hmac.compare_digest` for constant-time comparison. Wrong passwords, disabled/nonexistent users and malformed stored hash strings fail authentication; a corrupted hash no longer crashes the login endpoint. API password fields require 12–160 characters. Sign-in errors do not distinguish “unknown email” from “wrong password”.

This is the current project design, not a statement that PBKDF2 parameters will remain adequate forever. Independent security review and an institutional password/recovery policy are still production work.

## 3. Login session lifecycle — ordinary local Mac mode

1. Browser sends email/password to `POST /api/auth/login`.
2. Backend checks the active user and password hash.
3. Backend generates an opaque token with `secrets.token_urlsafe(32)` (256 bits of randomness). This is **not a JWT** and does not encode a role.
4. PostgreSQL `sessions` stores only SHA-256 hashes of the session token and CSRF value, the user ID and expiry.
5. Browser receives the raw token in the `cc_session` **HttpOnly** cookie, path `/`. Local HTTP uses `SameSite=Lax`, `Secure=false`. Default session lifetime is seven days.
6. Login/session responses contain a public user object and CSRF value. Mutating requests include `X-CSRF-Token`; ordinary frontend API code manages it.
7. `GET /api/auth/session` restores an unexpired valid session after page reload. The same browser profile shares same-origin cookies across tabs; separate profiles/contexts are needed for simultaneous distinct users.
8. `POST /api/auth/logout` deletes that server-side session and clears its cookie. Protected endpoints subsequently return 401.

For real HTTPS deployment set secure cookies and use a same-origin reverse proxy. The included Python preview server is not a production TLS server.

## 4. How each request identifies its user

The backend hashes the presented session token and joins `sessions` with the **current** active `users` row, checking expiry on every authenticated request. It reads the current role and college from PostgreSQL, not a role field supplied by React, a client-controlled header or a local-storage dropdown.

Every non-GET/HEAD/OPTIONS authenticated request also checks the CSRF header against the stored session-bound hash. Missing/invalid CSRF yields 403. Missing, expired, revoked or disabled-user sessions yield 401. A valid login does not imply access to every record.

## 5. Server-enforced authorization

Authorization is implemented in FastAPI dependency/route code, with current college, owner/member/organizer and workflow-state checks. Navigation hiding is only a usability layer.

| Action | Backend policy |
|---|---|
| View/edit own profile | Authenticated user; update targets the session user, not an arbitrary submitted user ID. |
| Read campus posts / own private posts | Same college; private posts and bytes remain owner-only. Hidden content is excluded. |
| Create/update/delete posts | Authenticated author ownership; hidden posts cannot be edited to bypass moderation. |
| Create project requirements | Authenticated users can create owned requirements, including students as designed. |
| Edit requirement / decide its applicants / invite members / record completion | Project-owner checks and transactional capacity/role/state rules; admin role does not bypass ordinary owner routes. |
| Apply for a project role | Student role, non-owner eligibility, unfilled role/capacity and current recruitment state. |
| Skill Exchange / connections | Owner or correct sender/recipient, same-college and state checks. |
| Create/manage workshops or record attendance | Faculty/admin role plus host/organizer checks where appropriate. Students cannot self-record attendance. |
| Read faculty demand report | Faculty or admin; fixed same-college aggregate cohort with small-cell/complement suppression, no individual student drilldown. |
| List/manage campus users and their roles | Admin only, current-college scope. Role changes revoke the target's sessions. Existing HTTP endpoint blocks changing the acting admin's own role. |
| List/resolve moderation reports; hide/restore reported content | Admin only; report/content college and supported type checks. Visibility and file restrictions are enforced server-side; report resolution is separate. |

Unauthorized roles generally receive 403. Unavailable/non-owned/private/cross-college records often return 404 to avoid exposing their existence. Invalid payloads yield 422, and conflicting workflow state/capacity yields 409. The exact response depends on the route and validation stage.

Direct API role/CSRF/ownership tests are part of the backend suite. `checks/demo-logins.mjs` verifies role-specific dashboards **and actual backend access**, not just menus.

## 6. Additional students and safe privilege provisioning

### Student registration

Open `/account` → Create account. `POST /api/auth/register` always inserts the default student role. Extra `role` fields are forbidden by request validation; an `X-Role: admin` header cannot change authorization. Registration currently assigns the demonstration college and does not verify institutional email ownership. These are production limitations, not proof of institutional enrollment.

### Faculty/admin with an existing administrator

Verify the person's identity through a trusted college process, let them register, then sign in as an authorized administrator and choose their role in **User Management**. The server enforces admin/current-college restrictions and revokes the target's existing sessions; they must sign in again.

### Trusted operator / first administrator

An authorized operator with the private database connection can use the CLI from the project root:

```bash
source .venv/bin/activate
set -a; source ./.env.local; set +a
python -m backend.app.manage set-role --email verified.faculty@example.edu --role faculty
python -m backend.app.manage set-role --email verified.admin@example.edu --role admin
```

Replace the example email with an **existing, active, identity-verified account**. Do not literally promote example addresses or unverified strangers. The CLI updates only the selected existing account, preserves content, revokes sessions on a role change, and prevents demoting the last active campus admin. It can bootstrap the first admin on an empty non-demo installation after student registration.

This CLI is not an unauthenticated HTTP endpoint: access to the operator shell/DB credentials is itself privileged. It is not a multi-tenant delegated admin tool; a trusted DB operator has broad database powers. Secure those credentials and restrict who can run it. There is no public “make me admin” button or frontend master key.

## 7. Password reset and session revocation

```bash
python -m backend.app.manage reset-password --email student@college.demo
```

The new password is entered twice using hidden terminal prompts, validated, salted/hashed and written to that one user's row. It is not accepted as a command-line password argument and is not printed. All that user's sessions are deleted. Old credentials and browser sessions stop working. Role, ID, active status and content are retained.

Resetting another user's password is a trusted-operator action after identity verification, not self-service recovery. There is no email password-reset flow, SSO or recovery-token service in this project. Never reset a real user's password just to demonstrate the application.

For the **three dedicated demo emails only**, `python -m backend.app.seed --demo --repair-demo-accounts` restores the known development passwords/roles/active status while preserving IDs/content. That is deliberately distinct from resetting the entire database. Do not run it against repurposed real accounts or a production installation.

## 8. Arena embedded preview mode — not the default Mac setup

Some cross-site Arena iframes need secure `SameSite=None; Partitioned` cookies. An explicit `ALLOW_PREVIEW_SESSION=true` can also enable the same opaque server session as a JavaScript-readable eight-hour token in tab-scoped `sessionStorage`, sent as `X-CC-Preview-Session`. CSRF and all server authorization checks still apply, but JS-readable tokens have different XSS exposure from HttpOnly cookies.

**Keep `ALLOW_PREVIEW_SESSION=false` for normal Mac local/first-party production use.** Do not copy Arena cookie flags onto plain local HTTP: Secure/None cookies can be rejected or not sent. The download's Mac guide uses ordinary HttpOnly-cookie sessions and the clean-install browser verification explicitly checked that no preview token was stored.

## 9. Production/security limitations

The public demo passwords are for explicit development only; production startup never auto-creates them. Do not deploy the shared demo DB/accounts publicly. Use a new institutional DB and controlled account provisioning, HTTPS/secure first-party cookies, private DB/storage networking, secret management and least-privilege operations.

Still needed: verified institutional onboarding/SSO, recovery, account lifecycle policy, independent security testing, shared/distributed abuse limiting (current limiter is in-memory per process), malware scanning/quotas, operational audit retention, backups/disaster recovery and representative load/accessibility/browser testing. Post mentions, skills, workshop attendance and AI scores do not certify expertise. None of these documents constitutes a production security sign-off.
