"""Trusted local operator commands; requires private DATABASE_URL access.

No unauthenticated account-management HTTP endpoint is added.
"""
import argparse
import getpass

from .auth import password_hash
from .db import connection


def reset_password(email, password):
    if not 12 <= len(password) <= 160:
        raise ValueError("Password must contain 12–160 characters")
    with connection() as db:
        row = db.execute(
            "SELECT id FROM users WHERE email=%s FOR UPDATE", (email.strip().lower(),)
        ).fetchone()
        if not row:
            raise ValueError("Account not found; no changes made")
        db.execute("UPDATE users SET password_hash=%s WHERE id=%s", (password_hash(password), row["id"]))
        db.execute("DELETE FROM sessions WHERE user_id=%s", (row["id"],))


def set_role(email, role):
    if role not in ("student", "faculty", "admin"):
        raise ValueError("Unknown role")
    with connection() as db:
        # Serialize operator role changes, including the last-admin safeguard.
        db.execute("LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE")
        row = db.execute("SELECT * FROM users WHERE email=%s", (email.strip().lower(),)).fetchone()
        if not row or not row["active"]:
            raise ValueError("Active account not found; no changes made")
        if row["role"] == "admin" and role != "admin":
            admins = db.execute(
                "SELECT count(*) AS n FROM users WHERE college_id=%s AND active AND role='admin'",
                (row["college_id"],),
            ).fetchone()["n"]
            if admins <= 1:
                raise ValueError("Cannot demote the last active campus administrator")
        if row["role"] != role:
            db.execute("UPDATE users SET role=%s WHERE id=%s", (role, row["id"]))
            db.execute("DELETE FROM sessions WHERE user_id=%s", (row["id"],))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    reset = commands.add_parser("reset-password", help="Interactively reset one password and revoke sessions")
    reset.add_argument("--email", required=True)
    promote = commands.add_parser("set-role", help="Assign a verified existing account's role and revoke sessions")
    promote.add_argument("--email", required=True)
    promote.add_argument("--role", required=True, choices=("student", "faculty", "admin"))
    args = parser.parse_args()
    try:
        if args.command == "reset-password":
            password = getpass.getpass("New password (12–160 characters): ")
            if password != getpass.getpass("Repeat new password: "):
                raise ValueError("Passwords do not match; no changes made")
            reset_password(args.email, password)
        else:
            set_role(args.email, args.role)
    except ValueError as error:
        parser.exit(1, f"{error}\n")
    print("Account updated. Changed credentials/roles revoke existing sessions. No password was printed.")


if __name__ == "__main__":
    main()
