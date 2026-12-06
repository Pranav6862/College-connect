"""
Session cookie flags, decided in one place.

The session cookie is the only thing standing between a signed-in user and a
401 on every request, and its `Secure` flag is decided by the scheme the browser
actually used:

    https  -> Secure, so the cookie is never sent over plain text
    http   -> not Secure, because a browser silently discards a Secure cookie
              received over http on anything that is not localhost

That second case is the important one. Sending Secure over http looks like it
works on localhost (browsers treat localhost as a secure context) and fails
completely on a LAN address or a VM, where registration returns 201 and every
later request returns 401 "Sign in required". Deriving the flag from the request
means the two cases cannot drift apart, and nobody has to remember to set an
environment variable when they switch between them.

`COOKIE_SECURE` remains as an override for the unusual deployment, but an
override that cannot work is reported instead of silently breaking sign-in.
"""

from __future__ import annotations

import os

# Names understood by Starlette's set_cookie/delete_cookie.
VALID_SAME_SITE = ("lax", "strict", "none")


def request_is_https(request) -> bool:
    """True when the browser reached us over HTTPS.

    Uvicorn's ProxyHeaders middleware has already applied X-Forwarded-Proto to
    request.url.scheme for a trusted proxy, so this is correct behind nginx or a
    platform load balancer as well as on a direct TLS connection.
    """
    forwarded = request.headers.get("x-forwarded-proto", "").split(",")[0].strip()
    if forwarded:
        return forwarded.lower() == "https"
    return request.url.scheme == "https"


def partitioned() -> bool:
    return os.getenv("COOKIE_PARTITIONED", "false").lower() == "true"


def same_site() -> str:
    value = os.getenv("COOKIE_SAMESITE", "lax").lower()
    if value not in VALID_SAME_SITE:
        raise RuntimeError(
            f"COOKIE_SAMESITE must be one of {', '.join(VALID_SAME_SITE)}"
        )
    # A partitioned cookie is only delivered in a cross-site context, and
    # SameSite=None requires Secure, so partitioning implies both.
    return "none" if partitioned() else value


def secure_override() -> bool | None:
    """COOKIE_SECURE as a tri-state: None means "decide from the request"."""
    raw = os.getenv("COOKIE_SECURE", "").strip().lower()
    if raw in ("", "auto"):
        return None
    if raw in ("true", "1", "yes", "on"):
        return True
    if raw in ("false", "0", "no", "off"):
        return False
    raise RuntimeError("COOKIE_SECURE must be true, false or auto")


def cookie_options(request) -> dict:
    """The flags for setting and clearing the session cookie.

    set_cookie and delete_cookie both need the same flags or the browser keeps
    a stale cookie, so both callers read them from here.
    """
    same = same_site()
    override = secure_override()
    https = request_is_https(request)
    # SameSite=None and partitioned cookies are rejected unless secure.
    secure = override if override is not None else https
    if same == "none" or partitioned():
        secure = True
    return {
        "httponly": True,
        "secure": secure,
        "samesite": same,
        "path": "/",
    }


def session_cookie_problem(request, secure: bool) -> str:
    """Explain, in the browser's terms, why the session cookie will not stick.

    Returns an empty string when the cookie is usable. The registration and
    sign-in responses carry this as `session_warning` so the UI can say what
    actually happened instead of claiming a session was saved.
    """
    if secure and not request_is_https(request):
        return (
            "This deployment marks the session cookie Secure, but the page was "
            "opened over http. Browsers discard Secure cookies on http (except "
            "on localhost), so the session cannot be stored. Use https, or run "
            "with COOKIE_SECURE=auto (the default) on http."
        )
    if same_site() == "none":
        return (
            "This deployment uses SameSite=None, which browsers only accept on "
            "https origins. Open the site over https so the session can be stored."
        )
    return ""


def partition_session_cookie(response):
    """Add the CHIPS `Partitioned` attribute to the session cookie.

    Starlette plus Python's SimpleCookie cannot emit Partitioned yet, so the
    header is edited directly. Only the session cookie is touched.
    """
    if not partitioned():
        return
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
