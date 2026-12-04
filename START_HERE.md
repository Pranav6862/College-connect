# College Connect — start here

This folder contains **the whole application**, not just a website page.

## Sign-in / sign-up update

Open **`/account`** in the running app. The form explains validation and server errors, shows progress, and includes a lightweight animated 3D card.

## Selective premium depth

The landing experience is at **`/welcome`**. The root dashboard, account forms and management screens remain primarily 2D.

## Which document should I open?

| I want to… | Read this |
|---|---|
| Install and run it on my Mac | [DOWNLOAD_AND_RUN.md](DOWNLOAD_AND_RUN.md) — follow the numbered steps in order. |
| Understand how frontend/backend/database work together | [PROJECT_GUIDE.md](PROJECT_GUIDE.md) |
| Explain each module in a viva or project review | [VIVA_WALKTHROUGH.md](VIVA_WALKTHROUGH.md) |
| Know which file to edit for a particular change | [CODE_MAP.md](CODE_MAP.md) |
| Find commands quickly after setup | [COMMANDS_CHEATSHEET.md](COMMANDS_CHEATSHEET.md) |
| Put it online for a private demonstration | [HOSTING_GUIDE.md](HOSTING_GUIDE.md) — one-server example; not an already deployed service. |
| Find tested student/faculty/admin logins | [DEMO_CREDENTIALS.md](DEMO_CREDENTIALS.md) |
| Understand passwords, sessions and role permissions | [AUTHENTICATION_AND_AUTHORIZATION.md](AUTHENTICATION_AND_AUTHORIZATION.md) |
| Restore/back up records and uploads, or reset safely | [DATABASE_BACKUP_AND_RESTORE.md](DATABASE_BACKUP_AND_RESTORE.md) |
| See what was actually tested and what wasn't | [docs/DEMO_SETUP_VERIFICATION.md](docs/DEMO_SETUP_VERIFICATION.md) |

## The shortest explanation

- **React frontend:** the screens and buttons you see.
- **FastAPI backend:** checks logins/permissions, validates requests, saves/loads records and runs the recommendation code.
- **PostgreSQL database:** saves users, profiles, posts, projects and other structured records.
- **`evidence-files/`:** actual uploaded file bytes. The database stores their metadata and opaque filenames, not the bytes.
- **Model cache:** downloaded AI model weights. Separate from application records and uploads.

You need the database, backend **and** frontend running for connected features. Opening `index.html` by double-clicking is not enough. A static website host alone does not run the full system.

## Addresses after local setup

On the same Mac where you run the commands:

- Website/login: **http://localhost:8080/account**
- API documentation: **http://localhost:8000/docs**
- Backend health: **http://localhost:8000/api/health**
- Optional development frontend: **http://localhost:5173**, only if you started Vite instead of the built preview.

In the hosted workspace, open the **College Connect — fresh preview (8080)** card. A localhost address points to your own computer; it is not a shareable public URL. Hosted addresses use your actual domain after deployment.

## Before changing anything

1. Keep the original ZIP and your separate **Checkpoint 1** download.
2. Back up the database **and** matching uploads before data/schema changes.
3. Work in a copy or a version-control branch.
4. Change one thing, test it, then rebuild.
5. Never put passwords/connection strings into `src/` or a public repository.

Checkpoint 1 remains the separately saved, frozen restoration package. This documentation update does not overwrite it. The main ZIP includes these new guides; it does not contain another nested copy of the checkpoint archive.

## Important limits

This is a supervised-demonstration application, not a production-certified college system. The Mac guide was written and dependencies resolved, but a physical Mac/Homebrew run was not available. Clean Linux installation, real role logins, backend tests and backup/restore were executed. The hosting recipe is guidance and has **not** been executed on a rented server/domain. No domain, subscription or hosting account was purchased/configured for you.

The ZIP contains a private database/upload snapshot. Keep it private. Installed dependencies, private `.env.local`, live sessions and model cache are not bundled; follow the setup guide to recreate them.

## Current UI refinement

`src/styles.css` holds the original green design tokens and is unchanged. `src/workspace.css` is the refinement layer imported after it; edit that file for shell, card and responsive appearance.

## Latest: a clearly different visual workspace

The workspace shell, cards and responsive layout come from `src/workspace.css`. This is the current appearance.
