from contextlib import contextmanager

from backend.app import projects
from backend.app.db import connection


def test_catalog_batches_roles_and_returns_real_occupancy(account, monkeypatch):
    owner, _ = account("catalog-owner@test.edu", "faculty")
    student, sid = account("catalog-student@test.edu")
    ids = []
    for index in range(3):
        response = owner.post("/api/projects", json={
            "title": f"Catalog project {index}", "summary": "Catalog regression",
            "category": "Research", "skills": ["Python"], "capacity": 4,
            "roles": [{"name": "Developer", "required_skills": ["Python"], "vacancies": 1}],
        })
        assert response.status_code == 201
        ids.append(response.json()["id"])
    with connection() as db:
        db.execute("INSERT INTO team_members(project_id,user_id,role) VALUES(%s,%s,%s)", (ids[0], sid, "Developer"))
    statements = []

    class TrackedDatabase:
        def __init__(self, db):
            self.db = db

        def execute(self, statement, parameters=None):
            statements.append(statement)
            return self.db.execute(statement, parameters)

    @contextmanager
    def tracked_connection():
        with connection() as db:
            yield TrackedDatabase(db)

    monkeypatch.setattr(projects, "connection", tracked_connection)
    response = student.get("/api/projects")
    assert response.status_code == 200
    records = {row["id"]: row for row in response.json()}
    assert len(records) == 3
    assert records[ids[0]]["roles"][0]["filled"] == 1
    assert records[ids[1]]["roles"][0]["filled"] == 0
    assert records[ids[0]]["members"] == 2
    assert all(row["created_at"] for row in records.values())
    # Three queries regardless of how many projects exist: the count for the
    # X-Total-Count header, the page itself, and one batched roles query. The
    # point of the assertion is that the cost does not grow with the catalogue.
    assert len(statements) == 3, "Catalog cost must be constant, not one query per project"


def test_empty_project_catalog(account):
    client, _ = account("catalog-empty@test.edu")
    response = client.get("/api/projects")
    assert response.status_code == 200
    assert response.json() == []
