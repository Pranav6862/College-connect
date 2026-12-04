"""
Accounts and sessions.

Owns sign-up, sign-in, sign-out, the current-session lookup, password hashing
(PBKDF2-HMAC-SHA256) and the CSRF check that every state-changing request must
pass. Also provides the `user` dependency other routers use, and `require_role`
for role-gated endpoints.

Session model: an opaque random token is stored in an HttpOnly cookie, and only
its SHA-256 digest is kept in PostgreSQL, so a database leak cannot be replayed
as a live login.
"""
from datetime import datetime, timedelta, timezone
import hashlib, hmac, secrets, os, re
from .rate_limit import check, address
from fastapi import APIRouter, HTTPException, Request, Response, Depends
from pydantic import BaseModel, Field, field_validator, ConfigDict
from .db import connection

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def password_hash(password):
    salt = secrets.token_hex(16)
    return (
        salt
        + ":"
        + hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), 210000).hex()
    )


def verify(password, encoded):
    try:
        salt, expected = encoded.split(":")
        actual = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), 210000).hex()
        return hmac.compare_digest(actual, expected)
    except (ValueError, TypeError, AttributeError):
        # A damaged stored hash must fail authentication, not crash the login API.
        return False


class Credentials(BaseModel):
    model_config = ConfigDict(extra="forbid")
    email: str = Field(min_length=5, max_length=254)
    password: str = Field(min_length=12, max_length=160)


class Signup(Credentials):
    name: str = Field(min_length=2, max_length=100)

    @field_validator("name")
    @classmethod
    def valid_name(cls, value):
        if len(value.strip()) < 2:
            raise ValueError("Name must contain at least two characters")
        return value.strip()


def preview_sessions_enabled():
    return os.getenv("ALLOW_PREVIEW_SESSION", "false").lower() == "true"


def session_token(request):
    if preview_sessions_enabled() and request.headers.get("X-CC-Preview-Session"):
        return request.headers["X-CC-Preview-Session"]
    return request.cookies.get("cc_session", "")


def user(request: Request):
    token = session_token(request)
    with connection() as db:
        row = db.execute(
            "SELECT u.*,s.csrf_hash FROM sessions s JOIN users u ON u.id=s.user_id WHERE token_hash=%s AND expires_at>now() AND u.active",
            (digest(token),),
        ).fetchone()
    if not row:
        raise HTTPException(401, "Sign in required")
    if request.method not in ("GET", "HEAD", "OPTIONS") and not hmac.compare_digest(
        row["csrf_hash"], digest(request.headers.get("X-CSRF-Token", ""))
    ):
        raise HTTPException(403, "Invalid CSRF token")
    return row


def require_role(current, *roles):
    if current["role"] not in roles:
        raise HTTPException(403, "Role not permitted")


def public(current):
    return {k: current[k] for k in ["id", "name", "email", "role", "college_id"]}


def cookie_options():
    # Embedded HTTPS previews need a partitioned cross-site cookie (CHIPS).
    # Keep ordinary local/first-party deployments on SameSite=Lax by default.
    partitioned = os.getenv("COOKIE_PARTITIONED", "false").lower() == "true"
    same_site = os.getenv("COOKIE_SAMESITE", "lax").lower()
    if same_site not in ("lax", "strict", "none"):
        raise RuntimeError("Invalid COOKIE_SAMESITE")
    if partitioned:
        same_site = "none"
    secure = (
        os.getenv("COOKIE_SECURE", "false").lower() == "true" or same_site == "none"
    )
    return dict(
        httponly=True,
        secure=secure,
        samesite=same_site,
        path="/",
    )


def partition_session_cookie(response):
    # Emit the standard CHIPS attribute without requiring Python 3.14's
    # SimpleCookie support. Starlette still handles all escaping/other flags.
    if os.getenv("COOKIE_PARTITIONED", "false").lower() == "true":
        response.raw_headers[:] = [
            (
                name,
                (
                    value + b"; Partitioned"
                    if name.lower() == b"set-cookie"
                    and value.startswith(b"cc_session=")
                    else value
                ),
            )
            for name, value in response.raw_headers
        ]


def session(current, response):
    token = secrets.token_urlsafe(32)
    csrf = digest("csrf:" + token)
    with connection() as db:
        db.execute(
            "INSERT INTO sessions VALUES(%s,%s,%s,%s)",
            (
                digest(token),
                current["id"],
                digest(csrf),
                datetime.now(timezone.utc)
                + (
                    timedelta(hours=8)
                    if preview_sessions_enabled()
                    else timedelta(days=7)
                ),
            ),
        )
    response.set_cookie(
        "cc_session",
        token,
        max_age=28800 if preview_sessions_enabled() else 604800,
        **cookie_options(),
    )
    partition_session_cookie(response)
    result = {"user": public(current), "csrf": csrf}
    if preview_sessions_enabled():
        result["preview_session"] = token
    return result


@router.post("/register", status_code=201)
def register(body: Signup, response: Response, request: Request):
    check((address(request), "register"), 30, 900)
    email = body.email.strip().lower()
    if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
        raise HTTPException(422, "Invalid email")
    with connection() as db:
        if db.execute("SELECT id FROM users WHERE email=%s", (email,)).fetchone():
            raise HTTPException(409, "Email is already registered")
        college = db.execute("SELECT id FROM colleges ORDER BY id LIMIT 1").fetchone()[
            "id"
        ]
        current = db.execute(
            "INSERT INTO users(college_id,email,name,password_hash) VALUES(%s,%s,%s,%s) RETURNING *",
            (college, email, body.name.strip(), password_hash(body.password)),
        ).fetchone()
        db.execute("INSERT INTO profiles(user_id) VALUES(%s)", (current["id"],))
    return session(current, response)


@router.post("/login")
def login(body: Credentials, response: Response, request: Request):
    check((address(request), "login"), 60, 900)
    with connection() as db:
        current = db.execute(
            "SELECT * FROM users WHERE email=%s AND active",
            (body.email.strip().lower(),),
        ).fetchone()
    if not current or not verify(body.password, current["password_hash"]):
        raise HTTPException(401, "Invalid email or password")
    return session(current, response)


@router.get("/session")
def current_session(request: Request, current=Depends(user)):
    return {
        "user": public(current),
        "csrf": digest("csrf:" + session_token(request)),
        "transport": (
            "preview"
            if preview_sessions_enabled()
            and request.headers.get("X-CC-Preview-Session")
            else "cookie"
        ),
    }


@router.post("/logout")
def logout(request: Request, response: Response, current=Depends(user)):
    with connection() as db:
        db.execute(
            "DELETE FROM sessions WHERE token_hash=%s",
            (digest(session_token(request)),),
        )
    response.delete_cookie("cc_session", **cookie_options())
    partition_session_cookie(response)
    return {"ok": True}
