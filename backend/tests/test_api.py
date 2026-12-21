from fastapi.testclient import TestClient

from backend.app.db import connection
from backend.app.main import app


def post_body(**changes):
    return {
        "title": "Sensor experiment",
        "description": "Learning to collect sensor data with Python.",
        "category": "Personal experiment",
        "skills": ["Python", "IoT"],
        **changes,
    }


def project_body():
    return {
        "title": "Campus sensors",
        "summary": "Collect campus energy readings.",
        "category": "IoT",
        "skills": ["Python"],
        "capacity": 3,
        "roles": [{"name": "Developer", "required_skills": ["Python"], "vacancies": 1}],
        "availability": "4–6 hours / week",
    }


def test_auth_and_csrf(account):
    anon = TestClient(app)
    assert anon.get("/api/profile").status_code == 401
    client, uid = account("alex@test.edu")
    assert client.get("/api/admin/users").status_code == 403
    client.headers.pop("X-CSRF-Token")
    assert client.put("/api/profile", json={"name": "Alex"}).status_code == 403
    client.headers["X-CSRF-Token"] = client.get("/api/auth/session").json()["csrf"]
    assert (
        client.put("/api/profile", json={"name": "Alex", "skills": []}).status_code
        == 200
    )
    assert client.post("/api/auth/logout").status_code == 200
    assert client.get("/api/profile").status_code == 401


def test_posts_provenance_visibility_and_uploads(account):
    owner, _ = account("owner@test.edu")
    other, _ = account("other@test.edu")
    p = owner.post("/api/posts", json=post_body(visibility="private")).json()
    assert other.get("/api/posts").json() == []
    assert other.put(f"/api/posts/{p['id']}", json=post_body()).status_code == 404
    review = {
        "skill": "Python",
        "revision": p["updated_at"],
        "status": "Accepted",
        "destination": "learning",
        "reviewed_skill": "Python",
    }
    assert owner.put(f"/api/posts/{p['id']}/review", json=review).status_code == 200
    assert owner.get("/api/profile").json()["skills"] == []
    upload = owner.post(
        f"/api/posts/{p['id']}/files",
        files={"file": ("notes.txt", b"Python sensor notes", "text/plain")},
    )
    assert upload.status_code == 201, upload.text
    fid = upload.json()["id"]
    assert other.get(f"/api/files/{fid}").status_code == 404
    assert owner.get(f"/api/files/{fid}").content == b"Python sensor notes"
    assert (
        owner.post(
            f"/api/posts/{p['id']}/files",
            files={"file": ("fake.pdf", b"<script>bad</script>", "application/pdf")},
        ).status_code
        == 415
    )
    assert owner.put(f"/api/posts/{p['id']}", json=post_body()).status_code == 200
    assert owner.get("/api/profile/reviews").json() == []
    assert owner.delete(f"/api/posts/{p['id']}").status_code == 200
    assert owner.get(f"/api/files/{fid}").status_code == 404


def test_project_application_capacity_and_completion(account):
    owner, oid = account("faculty@test.edu", "faculty")
    student, sid = account("student@test.edu")
    second, _ = account("second@test.edu")
    response = owner.post("/api/projects", json=project_body())
    assert response.status_code == 201, response.text
    pid = response.json()["id"]
    application = student.post(
        f"/api/projects/{pid}/applications",
        json={"role": "Developer", "note": "Interested in sensors."},
    ).json()
    assert (
        student.post(
            f"/api/projects/{pid}/applications",
            json={"role": "Developer", "note": "Duplicate"},
        ).status_code
        == 409
    )
    aid = application["id"]
    assert (
        second.patch(
            f"/api/applications/{aid}", json={"status": "Accepted"}
        ).status_code
        == 403
    )
    assert (
        owner.patch(f"/api/applications/{aid}", json={"status": "Accepted"}).status_code
        == 200
    )
    assert (
        owner.patch(f"/api/applications/{aid}", json={"status": "Accepted"}).status_code
        == 409
    )
    assert len(student.get("/api/teams").json()[0]["members"]) == 2
    second_id = second.get("/api/auth/session").json()["user"]["id"]
    inv = owner.post(
        f"/api/projects/{pid}/invitations",
        json={"recipient_id": second_id, "role": "Developer", "message": "Join us"},
    )
    assert inv.status_code == 409  # Filled roles cannot receive a new invitation.
    assert (
        second.post(
            f"/api/projects/{pid}/applications",
            json={"role": "Developer", "note": "Interested"},
        ).status_code
        == 409
    )
    body = {
        "completed_on": "2026-10-20",
        "members": [
            {
                "user_id": oid,
                "role": "Mentor",
                "contribution": "Guided project planning.",
            },
            {
                "user_id": sid,
                "role": "Developer",
                "contribution": "Implemented sensor ingestion.",
            },
        ],
    }
    assert student.post(f"/api/projects/{pid}/completion", json=body).status_code == 403
    assert owner.post(f"/api/projects/{pid}/completion", json=body).status_code == 200
    assert student.get("/api/teams").json()[0]["status"] == "Completed"


def test_workshops_connections_and_privacy(account):
    faculty, _ = account("faculty@test.edu", "faculty")
    student, _ = account("student@test.edu")
    other, _ = account("other@test.edu")
    body = {"title": "Python basics", "date": "2026-01-10", "skills": ["Python"]}
    assert student.post("/api/workshops", json=body).status_code == 403
    workshop = faculty.post("/api/workshops", json=body).json()
    wid = workshop["id"]
    assert student.post(f"/api/workshops/{wid}/registration").status_code == 200
    uid = student.get("/api/auth/session").json()["user"]["id"]
    assert faculty.post(f"/api/workshops/{wid}/attendance/{uid}").status_code == 200
    assert student.get("/api/profile").json()["skills"] == []
    exchange = other.post(
        "/api/exchanges",
        json={
            "kind": "Offering",
            "skill": "Python",
            "description": "Learn functions together",
            "availability": "Weekends",
        },
    ).json()
    c = student.post(
        f"/api/exchanges/{exchange['id']}/connections",
        json={"message": "Can we study functions?"},
    ).json()
    assert (
        student.patch(
            f"/api/connections/{c['id']}", json={"status": "Accepted"}
        ).status_code
        == 403
    )
    assert (
        other.patch(
            f"/api/connections/{c['id']}", json={"status": "Accepted"}
        ).status_code
        == 200
    )
    assert student.get("/api/faculty/skill-gaps").status_code == 403
    faculty.post("/api/projects", json=project_body())
    report = faculty.get("/api/faculty/skill-gaps").json()
    assert report["cohort_size"] is None
    assert "student_id" not in str(report)
    assert report["rows"][0]["students_declaring"] is None


def test_college_scope(account):
    first, uid = account("first@test.edu")
    second, sid = account("second@test.edu")
    with connection() as db:
        campus = db.execute(
            "INSERT INTO colleges(name) VALUES('Other campus') RETURNING id"
        ).fetchone()["id"]
        db.execute("UPDATE users SET college_id=%s WHERE id=%s", (campus, sid))
    post = first.post("/api/posts", json=post_body()).json()
    assert second.get("/api/posts").json() == []
    assert second.put(f"/api/posts/{post['id']}", json=post_body()).status_code == 404


def test_role_edit_guards_notifications_and_feature_review(account):
    owner, oid = account("owner@test.edu")
    student, sid = account("student@test.edu")
    pid = owner.post("/api/projects", json=project_body()).json()["id"]
    application = student.post(
        f"/api/projects/{pid}/applications",
        json={"role": "Developer", "note": "Interested in this role"},
    ).json()
    assert any(
        "New application" in n["text"] for n in owner.get("/api/notifications").json()
    )
    changed = {**project_body(), "roles": [{"name": "Designer"}]}
    assert owner.put(f"/api/projects/{pid}", json=changed).status_code == 409
    changed = {**project_body(), "summary": "Updated goal with Python data collection"}
    assert owner.put(f"/api/projects/{pid}", json=changed).status_code == 200
    assert student.put(f"/api/projects/{pid}", json=changed).status_code == 403
    assert (
        owner.patch(
            f"/api/applications/{application['id']}", json={"status": "Accepted"}
        ).status_code
        == 200
    )
    changed = {**project_body(), "roles": [{"name": "Designer"}]}
    assert owner.put(f"/api/projects/{pid}", json=changed).status_code == 409
    post = student.post("/api/posts", json=post_body()).json()
    review = {
        "skill": "Python",
        "revision": post["updated_at"],
        "status": "Accepted",
        "destination": "learning",
        "reviewed_skill": "Python",
    }
    assert (
        student.put(f"/api/posts/{post['id']}/review", json=review).status_code == 200
    )
    assert (
        student.patch(
            f"/api/posts/{post['id']}/featured", json={"featured": True}
        ).status_code
        == 200
    )
    assert len(student.get("/api/profile/reviews").json()) == 1
    assert student.get("/api/profile").json()["skills"] == []


def test_future_attendance_and_admin_revocation(account):
    faculty, _ = account("faculty@test.edu", "faculty")
    student, sid = account("student@test.edu")
    admin, _ = account("admin@test.edu", "admin")
    workshop = faculty.post(
        "/api/workshops",
        json={"title": "Future workshop", "date": "2099-10-01", "skills": ["Python"]},
    ).json()
    wid = workshop["id"]
    assert student.post(f"/api/workshops/{wid}/registration").status_code == 200
    assert faculty.post(f"/api/workshops/{wid}/attendance/{sid}").status_code == 409
    assert (
        faculty.patch(
            f"/api/workshops/{wid}/status", json={"status": "Completed"}
        ).status_code
        == 409
    )
    assert (
        student.patch(
            f"/api/admin/users/{sid}/role", json={"status": "admin"}
        ).status_code
        == 403
    )
    assert (
        admin.patch(
            f"/api/admin/users/{sid}/role", json={"status": "faculty"}
        ).status_code
        == 200
    )
    assert student.get("/api/auth/session").status_code == 401


def test_private_file_bytes_removed_with_source(account):
    from backend.app.files import ROOT

    client, _ = account("files@test.edu")
    post = client.post("/api/posts", json=post_body()).json()
    file = client.post(
        f"/api/posts/{post['id']}/files",
        files={"file": ("notes.txt", b"Source notes", "text/plain")},
    ).json()
    with connection() as db:
        key = db.execute(
            "SELECT storage_key FROM files WHERE id=%s", (file["id"],)
        ).fetchone()["storage_key"]
    assert (ROOT / key).is_file()
    assert client.delete(f"/api/posts/{post['id']}").status_code == 200
    assert not (ROOT / key).exists()


def test_rate_limiter():
    import uuid

    import pytest
    from fastapi import HTTPException

    from backend.app.rate_limit import check

    key = uuid.uuid4().hex
    check(key, 2, 60)
    check(key, 2, 60)
    with pytest.raises(HTTPException) as error:
        check(key, 2, 60)
    assert error.value.status_code == 429


def test_content_report_and_admin_resolution(account):
    owner, _ = account("owner@test.edu")
    student, _ = account("student@test.edu")
    admin, _ = account("admin@test.edu", "admin")
    pid = owner.post("/api/projects", json=project_body()).json()["id"]
    report = student.post(
        "/api/reports",
        json={
            "entity_type": "project",
            "entity_id": pid,
            "reason": "Please review the requirement scope",
        },
    ).json()
    assert student.get("/api/admin/reports").status_code == 403
    assert any(r["id"] == report["id"] for r in admin.get("/api/admin/reports").json())
    assert admin.patch(f"/api/admin/reports/{report['id']}").status_code == 200
    assert admin.get("/api/admin/reports").json()[0]["status"] == "Resolved"


def test_real_ai_excludes_members_and_filled_roles(account):
    owner, _ = account("owner@test.edu")
    student, _ = account("student@test.edu")
    other, _ = account("other@test.edu")
    pid = owner.post("/api/projects", json=project_body()).json()["id"]
    # The student must evidence a skill the project asks for; an empty profile is
    # not recommended (see test_recommendations.py).
    student.put("/api/profile", json={"name": "student", "skills": ["Python"]})
    result = student.get("/api/recommendations/projects")
    assert result.status_code == 200, result.text
    assert any(r["project_id"] == pid and r["dimensions"] == 384 for r in result.json())
    a = student.post(
        f"/api/projects/{pid}/applications",
        json={"role": "Developer", "note": "I want to work on sensors"},
    ).json()
    assert (
        owner.patch(
            f"/api/applications/{a['id']}", json={"status": "Accepted"}
        ).status_code
        == 200
    )
    assert student.get("/api/recommendations/projects").json() == []
    assert other.get("/api/recommendations/projects").json() == []
    assert owner.get(f"/api/projects/{pid}/recommended-members").json() == []
    assert student.get(f"/api/projects/{pid}/recommended-members").status_code == 403
    response = owner.post(
        "/api/ai/keywords",
        json={
            "text": "Build a Python dashboard for campus sensor readings and accessible charts."
        },
    )
    assert response.status_code == 200 and response.json()["keywords"]


def test_invitation_acceptance_creates_actual_membership(account):
    owner, _ = account("invite-owner@test.edu")
    student, sid = account("invite-student@test.edu")
    other, _ = account("invite-other@test.edu")
    pid = owner.post("/api/projects", json=project_body()).json()["id"]
    invitation = owner.post(
        f"/api/projects/{pid}/invitations",
        json={
            "recipient_id": sid,
            "role": "Developer",
            "message": "Would you help build the sensor interface?",
        },
    ).json()
    iid = invitation["id"]
    assert student.get("/api/invitations").json()[0]["id"] == iid
    assert any(
        "Invitation to" in n["text"] for n in student.get("/api/notifications").json()
    )
    assert (
        other.patch(f"/api/invitations/{iid}", json={"status": "Accepted"}).status_code
        == 403
    )
    assert (
        student.patch(
            f"/api/invitations/{iid}", json={"status": "Accepted"}
        ).status_code
        == 200
    )
    assert (
        student.patch(
            f"/api/invitations/{iid}", json={"status": "Accepted"}
        ).status_code
        == 409
    )
    team = student.get("/api/teams").json()[0]
    assert len(team["members"]) == 2 and any(
        m["id"] == sid and m["role"] == "Developer" for m in team["members"]
    )
    assert owner.get("/api/invitations").json()[0]["status"] == "Accepted"


def _http_request():
    """A minimal request object: cookie flags now depend on the scheme."""
    from starlette.requests import Request

    return Request(
        {
            "type": "http", "scheme": "http", "method": "GET", "path": "/",
            "headers": [], "server": ("testserver", 80),
            "client": ("127.0.0.1", 1234), "query_string": b"",
        }
    )


def test_embedded_cookie_flags_and_logout(monkeypatch):
    from starlette.responses import Response

    from backend.app.cookies import cookie_options, partition_session_cookie

    monkeypatch.setenv("COOKIE_PARTITIONED", "true")
    monkeypatch.delenv("COOKIE_SECURE", raising=False)
    response = Response()
    cached_headers = response.headers
    response.set_cookie("cc_session", "test-token", **cookie_options(_http_request()))
    partition_session_cookie(response)
    value = cached_headers["set-cookie"]
    assert (
        "Partitioned" in value
        and "Secure" in value
        and "HttpOnly" in value
        and "SameSite=none" in value
    )
    response = Response()
    response.delete_cookie("cc_session", **cookie_options(_http_request()))
    partition_session_cookie(response)
    assert (
        "Partitioned" in response.headers["set-cookie"]
        and "Max-Age=0" in response.headers["set-cookie"]
    )


def test_preview_session_works_without_cookies_and_keeps_csrf(monkeypatch):
    monkeypatch.setenv("ALLOW_PREVIEW_SESSION", "true")
    client = TestClient(app)
    signed = client.post(
        "/api/auth/register",
        json={
            "name": "Preview student",
            "email": "preview@test.edu",
            "password": "PreviewPassword!2026",
        },
    )
    assert signed.status_code == 201
    body = signed.json()
    client.cookies.clear()
    client.headers["X-CC-Preview-Session"] = body["preview_session"]
    assert client.get("/api/auth/session").json()["transport"] == "preview"
    assert (
        client.put("/api/profile", json={"name": "Preview student"}).status_code == 403
    )
    client.headers["X-CSRF-Token"] = body["csrf"]
    assert (
        client.put("/api/profile", json={"name": "Preview student"}).status_code == 200
    )
    assert client.get("/api/admin/users").status_code == 403
    monkeypatch.setenv("ALLOW_PREVIEW_SESSION", "false")
    assert client.get("/api/auth/session").status_code == 401
    monkeypatch.setenv("ALLOW_PREVIEW_SESSION", "true")
    assert client.post("/api/auth/logout").status_code == 200
    assert client.get("/api/auth/session").status_code == 401
