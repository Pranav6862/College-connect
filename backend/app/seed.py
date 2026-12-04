"""Explicit, development-only demo provisioning; never called by API startup."""
import argparse

from psycopg.types.json import Jsonb

from .auth import password_hash, verify
from .db import connection, migrate

DEMO_PASSWORD = "CollegeDemo!2026"
DEMO_ACCOUNTS = (
    ("student", "Alex Morgan"),
    ("faculty", "Dr. Meera Nair"),
    ("admin", "Campus Administrator"),
)


def ensure_demo_accounts(*, repair=False):
    """Preserve IDs/data; require explicit repair for incompatible existing logins."""
    migrate()
    with connection() as db:
        college = db.execute("SELECT id FROM colleges ORDER BY id LIMIT 1").fetchone()["id"]
        for role, name in DEMO_ACCOUNTS:
            email = f"{role}@college.demo"
            existing = db.execute(
                "SELECT * FROM users WHERE email=%s FOR UPDATE", (email,)
            ).fetchone()
            if existing:
                valid = (existing["active"] and existing["role"] == role
                         and verify(DEMO_PASSWORD, existing["password_hash"]))
                if not valid and not repair:
                    raise ValueError(
                        f"{email} differs from the documented demo configuration. "
                        "No accounts changed. On a dedicated demo database, use "
                        "--demo --repair-demo-accounts to reset its password/role and revoke sessions."
                    )
                uid = existing["id"]
                if not valid:
                    db.execute(
                        "UPDATE users SET password_hash=%s,role=%s,active=true WHERE id=%s",
                        (password_hash(DEMO_PASSWORD), role, uid),
                    )
                    db.execute("DELETE FROM sessions WHERE user_id=%s", (uid,))
            else:
                uid = db.execute(
                    "INSERT INTO users(college_id,email,name,password_hash,role) "
                    "VALUES(%s,%s,%s,%s,%s) RETURNING id",
                    (college, email, name, password_hash(DEMO_PASSWORD), role),
                ).fetchone()["id"]
            db.execute(
                "INSERT INTO profiles(user_id,details) VALUES(%s,%s) ON CONFLICT DO NOTHING",
                (uid, Jsonb({
                    "course": "Computer Science", "year": "3rd year",
                    "role": "Frontend developer", "availability": "4–6 hours / week",
                    "interests": "Sustainability, education",
                })),
            )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--demo", action="store_true", help="Explicitly enable known development-only credentials")
    parser.add_argument("--repair-demo-accounts", action="store_true", help="Repair only the three dedicated demo logins; retain their records/IDs")
    args = parser.parse_args()
    if not args.demo:
        parser.error("Demo credentials are not production defaults. Pass --demo only on a development/demo database.")
    try:
        ensure_demo_accounts(repair=args.repair_demo_accounts)
    except ValueError as error:
        parser.exit(1, f"{error}\n")
    print("Three demo accounts verified: student/faculty/admin@college.demo. See docs/DEMO_CREDENTIALS.md.")


if __name__ == "__main__":
    main()
