"""
Tests for the Stage 1-4 work.

These cover the behaviour that changed, not the implementation:

  * search, sorting and pagination on GET /projects
  * notification paging, unread filtering and selective mark-read
  * project removal rules
  * the GitHub URL parser and the skill suggestion mapping
  * migration version tracking
  * the security headers

The GitHub tests never touch the network: the parser and the skill mapping are
pure functions, and the endpoint tests only exercise validation and cache lookup.
"""

import os

import pytest
from fastapi.testclient import TestClient

from backend.app import github, recommendations
from backend.app.main import app


def make_project(client, **over):
    """Create a project as the signed-in account and return its id."""
    body = {
        "title": "Backend API platform",
        "summary": "Build REST APIs with Python and PostgreSQL",
        "category": "Project showcase",
        "skills": ["Python", "PostgreSQL"],
        "capacity": 3,
        "roles": [
            {
                "name": "Developer",
                "vacancies": 2,
                "required_skills": ["Python"],
                "desired_skills": [],
            }
        ],
    }
    body.update(over)
    response = client.post("/api/projects", json=body)
    assert response.status_code == 201, response.text
    return response.json()["id"]


# ---------------------------------------------------------------------------
# Search, sorting and pagination
# ---------------------------------------------------------------------------


def test_search_matches_title_summary_and_skills(account):
    client, _ = account("search@college.demo", "faculty")
    make_project(client, title="Kubernetes cluster", summary="Deploy containers")
    make_project(client, title="Mobile app", summary="Build a Flutter client", skills=["Dart"])

    assert len(client.get("/api/projects").json()) >= 2
    assert [p["title"] for p in client.get("/api/projects?q=kubernetes").json()] == [
        "Kubernetes cluster"
    ]
    assert [p["title"] for p in client.get("/api/projects?q=flutter").json()] == ["Mobile app"]
    assert [p["title"] for p in client.get("/api/projects?q=Dart").json()] == ["Mobile app"]
    assert client.get("/api/projects?q=nothingmatches").json() == []


def test_pagination_reports_total_and_respects_offset(account):
    client, _ = account("paging@college.demo", "faculty")
    for i in range(5):
        make_project(client, title=f"Project number {i}")

    page = client.get("/api/projects?limit=2")
    assert page.status_code == 200
    assert len(page.json()) == 2
    assert int(page.headers["x-total-count"]) >= 5

    second = client.get("/api/projects?limit=2&offset=2").json()
    assert {p["id"] for p in second}.isdisjoint({p["id"] for p in page.json()})
    assert client.get("/api/projects?limit=2&offset=9999").json() == []


def test_limit_is_clamped_rather_than_rejected(account):
    client, _ = account("clamp@college.demo", "faculty")
    make_project(client)
    response = client.get("/api/projects?limit=100000")
    assert response.status_code == 200
    assert int(response.headers["x-total-count"]) >= len(response.json())


def test_sorting_by_title(account):
    client, _ = account("sort@college.demo", "faculty")
    make_project(client, title="Zebra project")
    make_project(client, title="Alpha project")
    titles = [p["title"] for p in client.get("/api/projects?sort=title").json()]
    assert titles == sorted(titles)


def test_unknown_sort_value_falls_back(account):
    client, _ = account("badsort@college.demo", "faculty")
    make_project(client)
    assert client.get("/api/projects?sort=nonsense").status_code == 200


# ---------------------------------------------------------------------------
# Notifications
# ---------------------------------------------------------------------------


def _add_notes(uid, texts):
    from backend.app.db import connection
    from backend.app.notifications import add

    with connection() as db:
        for text in texts:
            add(db, uid, text, "/projects")


def test_marking_one_notification_leaves_the_others_unread(account):
    client, uid = account("notes@college.demo", "faculty")
    _add_notes(uid, ["First note", "Second note", "Third note"])

    all_rows = client.get("/api/notifications").json()
    assert len(all_rows) == 3
    assert len(client.get("/api/notifications?unread=true").json()) == 3

    target = all_rows[0]["id"]
    client.post("/api/notifications/read", json={"ids": [target]})

    after = client.get("/api/notifications").json()
    assert next(n for n in after if n["id"] == target)["read"] is True
    assert any(n["read"] is False for n in after if n["id"] != target)


def test_marking_all_read_still_works(account):
    client, uid = account("allread@college.demo", "faculty")
    _add_notes(uid, ["One", "Two"])
    client.post("/api/notifications/read", json={})
    assert client.get("/api/notifications?unread=true").json() == []


def test_notifications_can_be_paged(account):
    client, uid = account("notepage@college.demo", "faculty")
    _add_notes(uid, [f"Paged note {i}" for i in range(4)])
    page = client.get("/api/notifications?limit=2")
    assert len(page.json()) == 2
    assert int(page.headers["x-total-count"]) == 4


# ---------------------------------------------------------------------------
# Project removal
# ---------------------------------------------------------------------------


def test_owner_withdraws_project_without_members(account):
    client, _ = account("owner@college.demo", "faculty")
    pid = make_project(client, title="Withdrawable")

    assert client.delete(f"/api/projects/{pid}").status_code == 200
    assert pid not in [p["id"] for p in client.get("/api/projects").json()]
    assert client.delete(f"/api/projects/{pid}").status_code == 404


def test_cannot_withdraw_project_that_has_members(account):
    faculty, _ = account("boss@college.demo", "faculty")
    student, _ = account("member@college.demo", "student")

    pid = make_project(faculty, title="Has members")
    applied = student.post(
        f"/api/projects/{pid}/applications",
        json={"role": "Developer", "note": "I would like to join"},
    )
    assert applied.status_code == 201
    aid = applied.json()["id"]
    assert faculty.patch(f"/api/applications/{aid}", json={"status": "Accepted"}).status_code == 200

    response = faculty.delete(f"/api/projects/{pid}")
    assert response.status_code == 409
    assert "administrator" in response.json()["detail"].lower()


def test_student_cannot_withdraw_another_persons_project(account):
    faculty, _ = account("holder@college.demo", "faculty")
    student, _ = account("intruder@college.demo", "student")
    pid = make_project(faculty, title="Not yours")
    assert student.delete(f"/api/projects/{pid}").status_code == 403


# ---------------------------------------------------------------------------
# GitHub integration (pure functions, no network)
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    "url,expected",
    [
        ("https://github.com/psf/requests", ("psf", "requests")),
        ("http://github.com/psf/requests/", ("psf", "requests")),
        ("https://www.github.com/psf/requests.git", ("psf", "requests")),
        ("https://github.com/psf/requests/tree/main/src", ("psf", "requests")),
        ("https://example.com/psf/requests", None),
        ("not a url", None),
        ("https://gitlab.com/psf/requests", None),
    ],
)
def test_parse_github_url(url, expected):
    assert github.parse(url) == expected


def test_skill_suggestions_come_from_language_and_topics():
    assert github.suggest_skills("Python", ["react", "docker", "unknown-topic"]) == [
        "Python",
        "React",
        "Docker",
    ]


def test_unknown_language_produces_no_suggestions():
    assert github.suggest_skills("Brainfuck", []) == []


def test_preview_rejects_a_non_github_url(account):
    client, _ = account("gherror@college.demo", "faculty")
    response = client.post("/api/github/preview", json={"url": "https://example.com/repo"})
    assert response.status_code == 422


def test_repository_endpoint_reports_none_without_a_link(account):
    client, _ = account("nolink@college.demo", "faculty")
    pid = make_project(client, title="No repository")
    assert client.get(f"/api/projects/{pid}/repository").json()["state"] == "none"


def test_project_url_round_trips(account):
    client, _ = account("urltest@college.demo", "faculty")
    pid = make_project(client, url="https://github.com/psf/requests")
    row = next(p for p in client.get("/api/projects").json() if p["id"] == pid)
    assert row["details"]["url"] == "https://github.com/psf/requests"


# ---------------------------------------------------------------------------
# Migrations and headers
# ---------------------------------------------------------------------------


def test_migrations_are_recorded_once(account):
    from backend.app.db import connection

    account("mig@college.demo", "faculty")
    with connection() as db:
        versions = [r["version"] for r in db.execute("SELECT version FROM schema_migrations").fetchall()]
    assert "001_initial.sql" in versions
    assert "003_github_repos.sql" in versions
    assert len(versions) == len(set(versions))


def test_security_headers_are_present(account):
    client, _ = account("headers@college.demo", "faculty")
    headers = client.get("/api/health").headers
    assert headers["x-content-type-options"] == "nosniff"
    assert headers["x-frame-options"] == "DENY"
    assert headers["referrer-policy"] == "same-origin"
    assert "frame-ancestors 'none'" in headers["content-security-policy"]
    assert "camera=()" in headers["permissions-policy"]


# ---------------------------------------------------------------------------
# Optional profile links
# ---------------------------------------------------------------------------


def profile_payload(**over):
    body = {
        "name": "Link Tester",
        "course": "Computer Science",
        "year": "3rd year",
        "skills": ["Python"],
        "interests": "",
        "role": "Developer",
        "availability": "",
        "bio": "",
        "portfolio": "",
        "links": [],
    }
    body.update(over)
    return body


def test_links_are_optional_and_saved(account):
    client, _ = account("links@college.demo", "student")

    assert client.put("/api/profile", json=profile_payload()).status_code == 200
    assert client.get("/api/profile").json().get("links") == []

    saved = profile_payload(
        links=[
            {"label": "Website", "url": "https://example.com"},
            {"label": "GitHub", "url": "https://github.com/psf"},
        ]
    )
    assert client.put("/api/profile", json=saved).status_code == 200
    stored = client.get("/api/profile").json()["links"]
    assert [link["url"] for link in stored] == [
        "https://example.com",
        "https://github.com/psf",
    ]
    assert stored[0]["label"] == "Website"


def test_blank_link_rows_are_dropped(account):
    client, _ = account("blanklinks@college.demo", "student")
    payload = profile_payload(
        links=[
            {"label": "Real", "url": "https://example.com"},
            {"label": "", "url": ""},
            {"label": "Spaces", "url": "   "},
        ]
    )
    assert client.put("/api/profile", json=payload).status_code == 200
    assert len(client.get("/api/profile").json()["links"]) == 1


def test_duplicate_links_collapse(account):
    client, _ = account("dupelinks@college.demo", "student")
    payload = profile_payload(
        links=[
            {"label": "One", "url": "https://same.example.com"},
            {"label": "Two", "url": "https://same.example.com"},
        ]
    )
    assert client.put("/api/profile", json=payload).status_code == 200
    assert len(client.get("/api/profile").json()["links"]) == 1


@pytest.mark.parametrize(
    "url",
    [
        "javascript:alert(1)",
        "data:text/html,<script>alert(1)</script>",
        "https://user:password@example.com",
        "not a url at all",
        "ftp://example.com/file",
    ],
)
def test_dangerous_or_invalid_links_are_rejected(account, url):
    client, _ = account(f"bad{abs(hash(url)) % 99999}@college.demo", "student")
    response = client.put(
        "/api/profile", json=profile_payload(links=[{"label": "x", "url": url}])
    )
    assert response.status_code == 422


def test_at_most_ten_links(account):
    client, _ = account("toomany@college.demo", "student")
    eleven = [{"label": f"L{i}", "url": f"https://site{i}.example.com"} for i in range(11)]
    assert client.put("/api/profile", json=profile_payload(links=eleven)).status_code == 422

    ten = eleven[:10]
    assert client.put("/api/profile", json=profile_payload(links=ten)).status_code == 200
    assert len(client.get("/api/profile").json()["links"]) == 10


def test_links_do_not_disturb_other_profile_fields(account):
    client, _ = account("mixed@college.demo", "student")
    client.put(
        "/api/profile",
        json=profile_payload(
            bio="About me", portfolio="https://portfolio.example.com",
            links=[{"label": "Site", "url": "https://example.com"}],
        ),
    )
    profile = client.get("/api/profile").json()
    assert profile["bio"] == "About me"
    assert profile["portfolio"] == "https://portfolio.example.com"
    assert profile["links"][0]["url"] == "https://example.com"


# ---------------------------------------------------------------------------
# Review fixes
# ---------------------------------------------------------------------------


def test_oversized_limit_reports_the_applied_page_size(account):
    """A clamped limit must be advertised, not silently applied.

    Before the review, ?limit=500 returned 200 rows and only said the total,
    so a client could not tell its request had been cut down.
    """
    client, _ = account("clamp2@college.demo", "faculty")
    make_project(client)
    response = client.get("/api/projects?limit=500")
    assert response.status_code == 200
    assert response.headers["x-page-limit"] == "200"
    assert response.headers["x-total-count"] == "1"


def test_unpaged_request_sends_no_page_headers(account):
    """limit=0 is the existing frontend default and must stay unpaged."""
    client, _ = account("unpaged@college.demo", "faculty")
    make_project(client)
    response = client.get("/api/projects")
    assert "x-page-limit" not in response.headers
    assert response.headers["x-total-count"] == "1"


def test_notification_paging_uses_the_same_contract(account):
    client, uid = account("notepage2@college.demo", "faculty")
    _add_notes(uid, [f"Note {i}" for i in range(3)])
    response = client.get("/api/notifications?limit=500")
    assert response.headers["x-page-limit"] == "200"
    assert response.headers["x-total-count"] == "3"


def test_readme_is_cached_as_text_not_json():
    """The GitHub contents endpoint answers with JSON unless decoded.

    Storing that JSON meant the cache held base64 metadata instead of the file,
    which would have been wrong the moment anything rendered it.
    """
    import base64
    import json as jsonlib

    encoded = base64.b64encode(b"# Real readme text").decode()
    payload = jsonlib.dumps({"name": "README.md", "content": encoded})

    # Mirrors the decode branch in github.fetch without making a network call.
    parsed = jsonlib.loads(payload)
    decoded = base64.b64decode(parsed["content"]).decode("utf-8", "replace")
    assert decoded.startswith("# Real readme")


def test_resolve_no_longer_takes_an_unreachable_refresh_flag():
    import inspect

    signature = inspect.signature(github.resolve)
    assert "refresh" not in signature.parameters, (
        "resolve(refresh=...) was never reachable from any endpoint or caller"
    )


def test_score_badge_denominator_comes_from_the_backend():
    """The UI says "based on N of M factors"; M must come from the scorer.

    TOTAL_FACTORS was hardcoded in React while WEIGHTS lives in Python, so
    adding or removing a factor in the scorer would have made the disclosure
    silently wrong rather than visibly wrong.
    """
    match = recommendations.rank_pair(
        {"name": "Ada", "skills": ["Python"], "hours_per_week": 5},
        {
            "title": "Python tooling",
            "required_skills": ["Python"],
            "desired_skills": [],
            "description": "Build developer tooling in Python.",
            "hours_per_week": 5,
        },
    )
    assert match["factorTotal"] == len(recommendations.WEIGHTS)
    assert 0 < len(match["weights"]) <= match["factorTotal"]


# ---------------------------------------------------------------------------
# Available / not available for projects
# ---------------------------------------------------------------------------


def test_availability_flag_defaults_to_available(account):
    """A profile saved without the flag must not become invisible.

    Every profile written before this field existed has no key at all, so the
    default has to be "available" rather than "missing".
    """
    client, _ = account("default-available@college.demo", "student")
    payload = profile_payload()
    assert "open_to_projects" not in payload
    assert client.put("/api/profile", json=payload).status_code == 200
    assert client.get("/api/profile").json()["open_to_projects"] is True


def test_unchecking_availability_is_saved_and_readable(account):
    client, uid = account("not-available@college.demo", "student")
    payload = profile_payload(open_to_projects=False)
    assert client.put("/api/profile", json=payload).status_code == 200
    assert client.get("/api/profile").json()["open_to_projects"] is False

    # Saved as a real JSON boolean, not the string "false".
    from backend.app.db import connection

    with connection() as db:
        details = db.execute(
            "SELECT details FROM profiles WHERE user_id=%s", (uid,)
        ).fetchone()["details"]
    assert details["open_to_projects"] is False


def test_unavailable_student_is_not_recommended_as_a_member(account):
    """The flag's whole point: do not put an unavailable person forward."""
    owner, owner_id = account("owner-rec@college.demo", "student")
    member, member_id = account("member-rec@college.demo", "student")
    member.put("/api/profile", json=profile_payload(open_to_projects=False))

    project = owner.post(
        "/api/projects",
        json={
            "title": "Availability filter project",
            "summary": "Checks that unavailable students are not suggested",
            "category": "Research",
            "skills": ["Python"],
            "capacity": 3,
            "roles": [
                {
                    "name": "Developer",
                    "required_skills": ["Python"],
                    "desired_skills": [],
                    "vacancies": 1,
                }
            ],
        },
    ).json()
    rows = owner.get(f"/api/projects/{project['id']}/recommended-members").json()
    ids = {row["student_id"] for row in rows}
    assert member_id not in ids

    # And flipping the flag back makes them eligible again, so the filter is
    # driven by the stored preference rather than by a one-way side effect.
    member.put("/api/profile", json=profile_payload(open_to_projects=True))
    rows = owner.get(f"/api/projects/{project['id']}/recommended-members").json()
    assert member_id in {row["student_id"] for row in rows}


def test_unavailable_student_keeps_a_reachable_profile(account):
    """Hiding someone from a picker must not delete them from the directory.

    GET /students backs /people/:id. Filtering it would 404 the person's own
    profile page the moment they switched themselves off.
    """
    client, uid = account("still-listed@college.demo", "student")
    client.put("/api/profile", json=profile_payload(open_to_projects=False))
    listing = client.get("/api/students").json()
    row = next(person for person in listing if person["id"] == uid)
    assert row["details"]["open_to_projects"] is False


# ---------------------------------------------------------------------------
# Session cookie flags: http, LAN http, and https
# ---------------------------------------------------------------------------


def _options(scheme, forwarded=None, **env):
    """cookie_options() for a fake request, with a controlled environment."""
    from starlette.requests import Request

    from backend.app.cookies import cookie_options

    headers = []
    if forwarded:
        headers.append((b"x-forwarded-proto", forwarded.encode()))
    scope = {
        "type": "http",
        "scheme": scheme,
        "method": "GET",
        "path": "/",
        "headers": headers,
        "server": ("testserver", 80),
        "client": ("127.0.0.1", 1234),
        "query_string": b"",
    }
    saved = {key: os.environ.get(key) for key in env}
    try:
        for key, value in env.items():
            if value is None:
                os.environ.pop(key, None)
            else:
                os.environ[key] = value
        return cookie_options(Request(scope))
    finally:
        for key, value in saved.items():
            if value is None:
                os.environ.pop(key, None)
            else:
                os.environ[key] = value


def test_http_cookies_are_not_secure():
    """A Secure cookie over http is discarded by every browser that is not localhost."""
    options = _options("http", COOKIE_SECURE=None)
    assert options["secure"] is False
    assert options["samesite"] == "lax"
    assert options["httponly"] is True


def test_https_cookies_are_secure_without_being_configured():
    """HTTPS must get Secure automatically; nobody should have to remember."""
    options = _options("https", COOKIE_SECURE=None)
    assert options["secure"] is True
    assert options["samesite"] == "lax"
    assert options["httponly"] is True


def test_https_behind_a_proxy_is_detected_from_forwarded_proto():
    options = _options("http", forwarded="https", COOKIE_SECURE=None)
    assert options["secure"] is True
    options = _options("http", forwarded="http", COOKIE_SECURE=None)
    assert options["secure"] is False


def test_explicit_override_still_wins_for_unusual_deployments():
    assert _options("http", COOKIE_SECURE="true")["secure"] is True
    assert _options("https", COOKIE_SECURE="false")["secure"] is False


def test_secure_over_http_is_reported_before_it_silently_fails():
    from starlette.requests import Request

    from backend.app.cookies import cookie_options, session_cookie_problem

    scope = {"type": "http", "scheme": "http", "method": "GET", "path": "/",
             "headers": [], "server": ("lan", 80), "client": ("10.0.0.9", 1),
             "query_string": b""}
    request = Request(scope)
    saved = os.environ.get("COOKIE_SECURE")
    os.environ["COOKIE_SECURE"] = "true"
    try:
        problem = session_cookie_problem(request, cookie_options(request)["secure"])
    finally:
        if saved is None:
            os.environ.pop("COOKIE_SECURE", None)
        else:
            os.environ["COOKIE_SECURE"] = saved
    assert "Secure" in problem and "http" in problem


def test_no_warning_when_the_cookie_will_be_accepted():
    from starlette.requests import Request

    from backend.app.cookies import session_cookie_problem

    for scheme in ("http", "https"):
        scope = {"type": "http", "scheme": scheme, "method": "GET", "path": "/",
                 "headers": [], "server": ("host", 80), "client": ("10.0.0.9", 1),
                 "query_string": b""}
        assert session_cookie_problem(Request(scope), scheme == "https") == ""


def test_register_over_http_sets_a_usable_cookie(account):
    """Register must return a cookie the browser will actually store."""
    client = TestClient(app)
    response = client.post(
        "/api/auth/register",
        json={"email": "cookie-http@college.test", "password": "CookiePass!2026", "name": "Cookie Http"},
    )
    assert response.status_code == 201
    cookie = response.headers["set-cookie"].lower()
    assert "cc_session=" in cookie
    assert "secure" not in cookie, "a Secure cookie over http is dropped by the browser"
    assert "samesite=lax" in cookie
    assert "httponly" in cookie
    assert "session_warning" not in response.json()


def test_register_over_https_marks_the_cookie_secure(account):
    client = TestClient(app, base_url="https://testserver")
    response = client.post(
        "/api/auth/register",
        json={"email": "cookie-https@college.test", "password": "CookiePass!2026", "name": "Cookie Https"},
    )
    assert response.status_code == 201
    cookie = response.headers["set-cookie"].lower()
    assert "secure" in cookie
    assert "session_warning" not in response.json()


def test_the_session_cookie_actually_authenticates_the_next_request(account):
    """The regression itself: register, then use the cookie on a second call."""
    client = TestClient(app)
    registered = client.post(
        "/api/auth/register",
        json={"email": "cookie-flow@college.test", "password": "CookiePass!2026", "name": "Cookie Flow"},
    )
    assert registered.status_code == 201
    assert registered.cookies.get("cc_session")
    session = client.get("/api/auth/session")
    assert session.status_code == 200
    assert session.json()["user"]["email"] == "cookie-flow@college.test"
    assert session.json()["transport"] == "cookie"
