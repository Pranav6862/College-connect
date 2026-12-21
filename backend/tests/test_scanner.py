"""
Malware scanning for uploaded evidence files.

Three properties matter and each is pinned here: scanning is optional so
local development needs no ClamAV, a missing scanner is reported rather than
raised, and an infected file can never be downloaded.
"""
from backend.app import scanner
from backend.app.db import connection
from backend.tests.test_api import post_body


def upload(client, post_id, name="notes.txt", body=b"Python sensor notes"):
    return client.post(
        f"/api/posts/{post_id}/files",
        files={"file": (name, body, "text/plain")},
    )


def test_scan_is_skipped_when_clamav_is_not_configured(monkeypatch):
    monkeypatch.delenv("CLAMAV_HOST", raising=False)
    status, detail = scanner.scan(b"anything at all")
    assert status == scanner.SKIPPED
    assert scanner.configured() is False


def test_scan_reports_error_instead_of_raising_when_daemon_is_down(monkeypatch):
    monkeypatch.setenv("CLAMAV_HOST", "127.0.0.1")
    monkeypatch.setenv("CLAMAV_PORT", "9")  # discard port, nothing listening
    monkeypatch.setenv("CLAMAV_TIMEOUT", "1")
    status, detail = scanner.scan(b"anything at all")
    assert status == scanner.ERROR
    assert detail  # the failure is described, not swallowed


def test_clamd_replies_are_interpreted_correctly():
    assert scanner._interpret("1:OK") == (scanner.CLEAN, "")

    status, detail = scanner._interpret("1:stream: Eicar-Test-Signature FOUND")
    assert status == scanner.INFECTED
    assert "Eicar" in detail

    assert scanner._interpret("1:permission denied ERROR")[0] == scanner.ERROR
    assert scanner._interpret("")[0] == scanner.ERROR


def test_upload_without_clamav_behaves_exactly_as_before(account):
    author, _ = account("plain-upload@college.test")
    post = author.post("/api/posts", json=post_body()).json()
    response = upload(author, post["id"])
    assert response.status_code == 201
    assert response.json()["id"]


def test_upload_is_rejected_when_the_file_is_infected(monkeypatch, account):
    # Bytes must never reach disk: the scan runs before the write.
    monkeypatch.setattr(
        scanner, "scan", lambda data: (scanner.INFECTED, "Eicar-Test-Signature")
    )
    author, _ = account("infected-upload@college.test")
    post = author.post("/api/posts", json=post_body()).json()
    assert upload(author, post["id"]).status_code == 400

    with connection() as db:
        stored = db.execute("SELECT count(*) AS n FROM files").fetchone()["n"]
    assert stored == 0


def test_clean_scan_still_stores_the_file(monkeypatch, account):
    monkeypatch.setattr(scanner, "scan", lambda data: (scanner.CLEAN, ""))
    author, _ = account("clean-upload@college.test")
    post = author.post("/api/posts", json=post_body()).json()
    response = upload(author, post["id"])
    assert response.status_code == 201

    with connection() as db:
        row = db.execute(
            "SELECT scan_status FROM files WHERE id=%s", (response.json()["id"],)
        ).fetchone()
    assert row["scan_status"] == scanner.CLEAN


def test_infected_file_cannot_be_downloaded(monkeypatch, account):
    monkeypatch.setattr(scanner, "scan", lambda data: (scanner.CLEAN, ""))
    author, _ = account("blocked-download@college.test")
    post = author.post("/api/posts", json=post_body()).json()
    uploaded = upload(author, post["id"]).json()

    with connection() as db:
        db.execute(
            "UPDATE files SET scan_status=%s WHERE id=%s",
            (scanner.INFECTED, uploaded["id"]),
        )

    assert author.get(f"/api/files/{uploaded['id']}").status_code == 403


def test_scanner_outage_does_not_lock_users_out_of_their_files(monkeypatch, account):
    monkeypatch.setattr(scanner, "scan", lambda data: (scanner.CLEAN, ""))
    author, _ = account("outage-download@college.test")
    post = author.post("/api/posts", json=post_body()).json()
    uploaded = upload(author, post["id"]).json()

    with connection() as db:
        db.execute(
            "UPDATE files SET scan_status=%s WHERE id=%s",
            (scanner.ERROR, uploaded["id"]),
        )

    assert author.get(f"/api/files/{uploaded['id']}").status_code == 200
