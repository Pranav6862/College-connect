# Plain-English code, command and hosting guides

Added on 4 November 2026, after Checkpoint 1 was saved.

## Added to the main ZIP

- `START_HERE.md`: document index and the minimum mental model.
- `PROJECT_GUIDE.md`: browser → React → proxy → FastAPI → PostgreSQL/uploads/model flow, real versus local sample data, tables, request lifecycle and safe changes.
- `CODE_MAP.md`: task-to-file map, examples of adding a field/changing skills/ports, and what not to edit.
- `COMMANDS_CHEATSHEET.md`: run/stop/restart, where to inspect screens/logs/API/SQL, account tools, backup and tests.
- `HOSTING_GUIDE.md`: a private single-Ubuntu-VM demonstration recipe with persistent DB/uploads/models, systemd API, Nginx same-origin proxy, HTTPS, an additional private access gate, DNS/firewall, updates and backup.
- Root README and the Mac setup guide point readers to the new guides.

## Verification performed for this documentation-only change

- Relative Markdown links in all five new guides resolve to existing files.
- All **34 Bash blocks** in those guides passed `bash -n` syntax-only checks. This does not execute or verify OS/package/cloud configuration.
- The documented psql connection-helper pattern was executed as a read-only `SELECT current_database()` check and reached the intended database without putting the password in command arguments.
- Compared against the previously delivered main ZIP: all **106 existing application/test/build/backup/upload files** in the checked directories remained byte-identical. No redesign, app behavior changes or database writes were performed for this documentation update.
- The main ZIP is rebuilt with refreshed integrity hashes; the frozen checkpoint archive is not overwritten.

Checkpoint 1 archive SHA-256 remains:

`968260ee7d56d791707d1174fc0865b9e8dd075fa9e19e477944ecd5692164bb`

## Not claimed

No cloud account, VM, domain, TLS certificate, subscription or actual hosted deployment was created. Nginx/systemd/Homebrew/cloud-provider steps are documented examples, not newly executed deployment tests. No application end-to-end suite was rerun just for these text additions; previous actual results remain in `DEMO_SETUP_VERIFICATION.md` and `FIXES_VERIFICATION.md`. Production limitations still apply.
