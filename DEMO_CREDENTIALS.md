# Tested College Connect demonstration credentials

**Development/demo only. Do not use these known passwords on a public or production deployment.** Account creation is never triggered automatically by API startup. Run the explicit demo command only on a dedicated demo database.

## Exact credentials verified on 4 November 2026

| Role | Email | Actual tested password | Dashboard after opening the collegeconnect logo |
|---|---|---|---|
| Student | `student@college.demo` | `CollegeDemo!2026` | Student dashboard, “Welcome back, Alex” |
| Faculty | `faculty@college.demo` | `CollegeDemo!2026` | “Project Requirements” |
| Admin | `admin@college.demo` | `CollegeDemo!2026` | “User Management” |

These are **reused, verified dedicated demo credentials**, not newly generated user passwords. Case matters: capital C, capital D and the exclamation mark are required. The database connection password is a separate randomly generated private secret from the setup guide, not the password above.

## What was actually tested

Each role used a separate, initially empty browser context; no stored cookies or previous sessionStorage token was reused. A real password login succeeded, Account displayed the authenticated role, the logo opened the correct role-aware dashboard, and reload/logout worked. Direct backend tests confirmed student/faculty/admin access restrictions and CSRF enforcement. The same three accounts were created on an empty isolated DB and verified after a restored snapshot under a new DB owner.

This was executed on Linux/Chromium. Native Mac/Homebrew/Safari execution was not available and is not claimed. See `docs/DEMO_SETUP_VERIFICATION.md` for the complete evidence and environment differences.

## Using the accounts

1. Follow `DOWNLOAD_AND_RUN.md` and start PostgreSQL, FastAPI and the React frontend.
2. On your own Mac open **http://localhost:8080/account**. In Arena use its working port-8080 preview card instead of a localhost/raw sandbox URL.
3. Use a fresh private browser window and enter one row from the table.
4. Account confirms the server role; click the **collegeconnect logo** to open the role-aware dashboard. Login intentionally preserves the existing Account confirmation UX rather than silently changing the UI flow.
5. Sign out before changing accounts, or use separate browser profiles for simultaneous users. Local same-origin cookie sessions are shared across tabs in one browser profile.

## Reproduce on an empty or restored demonstration database

From the project root, with the virtual environment and private configuration loaded:

```bash
source .venv/bin/activate
set -a; source ./.env.local; set +a
python -m backend.app.seed --demo
```

The command:

- Applies additive schema setup.
- Creates only missing demo users and initial profiles.
- Verifies password hashes, active status and exact expected roles for existing demo users.
- Retains existing account IDs, profiles, posts, projects, team membership and files.
- Is idempotent when the accounts already match.
- Refuses to silently overwrite a mismatched existing demo account. The transaction rolls back if verification fails; a success message is not printed for a mismatch.
- Does not create fake projects/activity or grant privileges through the frontend.

`--demo` is a required, deliberate acknowledgement that known development credentials will exist. Calling the command without it fails before provisioning.

## Safely repair the THREE dedicated demo logins

First back up the database/uploads and confirm this is your dedicated demo installation. This deliberately restores the three table entries' password, active status and role to the documented configuration, retaining IDs and content:

```bash
python -m backend.app.seed --demo --repair-demo-accounts
```

Only incompatible dedicated demo accounts are changed; their existing sessions are revoked. Other users and application records are not reset. Names/profiles/content are retained. Do not run repair on real institutional accounts or a production copy. If the three demo emails were repurposed for real users, do not use this command—choose a separate empty demo database instead.

## Reset ONE password to a custom value

Use the trusted operator command; it does not accept the new password in process arguments or print it:

```bash
python -m backend.app.manage reset-password --email student@college.demo
```

Enter the new password twice at the hidden terminal prompts (12–160 characters). It stores only a new salted password hash and revokes all existing sessions for that account. It does not change the role, active status or content. Repeat with a different email to reset faculty/admin. An inactive account remains inactive unless explicitly repaired/reviewed.

After a custom reset the table at the top is no longer the password for that account. Keep your new password privately; rerunning the ordinary demo seed detects the mismatch and refuses to overwrite it. Only the explicit repair command resets it to the known development password.

## Additional students, faculty and administrators

- Additional student: use **Create account** on `/account`; the server creates a student, regardless of frontend role selections. No email delivery/verification service is implemented.
- Faculty/admin: first verify the person's identity through your college's process and have them register. An existing admin can change their role in User Management. A trusted local operator with private DB access can use `python -m backend.app.manage set-role --email person@example.edu --role faculty` (or `admin`). Role changes revoke existing sessions and require a new sign-in. The CLI blocks demoting the last active administrator.
- Without any existing admin, an authorized operator may promote the first verified registered user using that same CLI. There is no public bootstrap-admin API or secret frontend password.

Full explanation: `AUTHENTICATION_AND_AUTHORIZATION.md`. Private backup/reset procedures: `DATABASE_BACKUP_AND_RESTORE.md`.
