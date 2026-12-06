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

import pytest

from backend.app import github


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
