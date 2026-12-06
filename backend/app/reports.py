"""
Faculty and administrator reporting.

Builds the aggregate demand/supply view (which skills projects want versus which
students have), applies small-group suppression so an individual cannot be
inferred, and powers moderation (hide/restore) plus the privacy-preserving CSV
export. No student-level drill-down is exposed to faculty.
"""
from collections import Counter, defaultdict
from fastapi import APIRouter, Depends, HTTPException
from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from typing import Literal
from .auth import user, require_role
from .db import connection
from .schemas import Input, Decision

router = APIRouter(prefix="/api", tags=["Faculty analytics and administration"])
MIN_GROUP = 5


@router.get("/faculty/skill-gaps")
def faculty_gaps(current=Depends(user)):
    require_role(current, "faculty", "admin")
    with connection() as db:
        students = db.execute(
            "SELECT u.id,COALESCE(array_agg(s.canonical) FILTER(WHERE s.id IS NOT NULL),'{}') AS skills FROM users u LEFT JOIN profile_skills ps ON ps.user_id=u.id LEFT JOIN skills s ON s.id=ps.skill_id WHERE u.college_id=%s AND u.active AND u.role='student' GROUP BY u.id",
            (current["college_id"],),
        ).fetchall()
        requirements = db.execute(
            "SELECT p.id,p.skills FROM projects p WHERE NOT p.moderation_hidden AND p.college_id=%s AND p.status='Recruiting' AND p.capacity>(SELECT count(*) FROM team_members m WHERE m.project_id=p.id)",
            (current["college_id"],),
        ).fetchall()
        roles = db.execute(
            "SELECT r.project_id,r.required_skills FROM project_roles r JOIN projects p ON p.id=r.project_id WHERE NOT p.moderation_hidden AND p.college_id=%s AND p.status='Recruiting' AND r.vacancies>(SELECT count(*) FROM team_members m WHERE m.project_id=r.project_id AND m.role=r.name)",
            (current["college_id"],)
        ).fetchall()
        applicants = db.execute(
            "SELECT a.student_id,r.required_skills FROM applications a JOIN projects p ON p.id=a.project_id JOIN project_roles r ON r.project_id=p.id AND r.name=a.role JOIN users u ON u.id=a.student_id WHERE u.active AND u.role='student' AND u.college_id=p.college_id AND NOT p.moderation_hidden AND p.college_id=%s AND a.status IN ('Under review','Accepted')",
            (current["college_id"],),
        ).fetchall()
    declared = {s["id"]: set(s["skills"]) for s in students}
    demand = Counter()
    unmet = defaultdict(set)
    project_ids = defaultdict(list)
    role_skills = defaultdict(set)
    for role in roles:
        role_skills[role["project_id"]].update(s.strip().casefold() for s in role["required_skills"] if s.strip())
    for p in requirements:
        requested = {s.strip().casefold() for s in p["skills"] if s.strip()} | role_skills[p["id"]]
        demand.update(requested)
        for skill in requested:
            project_ids[skill].append(p["id"])
    for a in applicants:
        for skill in a["required_skills"]:
            if skill.strip().casefold() not in declared.get(a["student_id"], set()):
                unmet[skill.strip().casefold()].add(a["student_id"])

    def safe(n, total):
        return (
            n
            if total >= MIN_GROUP
            and (n == 0 or n >= MIN_GROUP)
            and (total - n == 0 or total - n >= MIN_GROUP)
            else None
        )

    cohort = len(students)
    applicant_cohort = len({a["student_id"] for a in applicants})
    rows = []
    for skill, count in demand.most_common():
        represented = sum(skill in s for s in declared.values())
        missing = len(unmet[skill])
        rows.append(
            {
                "skill": skill,
                "projects_requesting": count,
                "project_ids": project_ids[skill],
                "students_declaring": safe(represented, cohort),
                "unmet_among_applicants": safe(missing, applicant_cohort),
                "representation_suppressed": safe(represented, cohort) is None,
                "suggested_workshop": f"{skill}: practical foundations",
            }
        )
    return {
        "cohort_size": cohort if cohort >= MIN_GROUP else None,
        "applicant_cohort": applicant_cohort if applicant_cohort >= MIN_GROUP else None,
        "minimum_group": MIN_GROUP,
        "rows": rows,
        "privacy": "Fixed college cohort; small cells and complementary counts suppressed. No individual identities.",
        "interpretation": "Demand counts each recruiting, non-full project once per skill, combining global tags and required skills of unfilled roles. Desirable-only role skills are not counted. Supply counts active students with self-declared skills, once each; demand is not vacancy count. Missing declarations are not proof of lack of ability.",
    }


@router.get("/notifications")
def notifications(
    limit: int = 0, offset: int = 0, unread: bool = False, current=Depends(user)
):
    """The signed-in user's notifications, newest first.

    limit=0 returns everything, which is what the workspace loader expects.
    `unread=true` powers the bell badge so it can poll one small response instead
    of reloading the whole workspace.
    """
    limit = max(0, min(int(limit), 200))
    offset = max(0, int(offset))
    where = "user_id=%s" + (" AND NOT read" if unread else "")
    with connection() as db:
        total = db.execute(
            f"SELECT count(*) AS n FROM notifications WHERE {where}", (current["id"],)
        ).fetchone()["n"]
        page = f" LIMIT {limit} OFFSET {offset}" if limit else ""
        rows = db.execute(
            "SELECT id,text,path,read,created_at FROM notifications WHERE "
            + where
            + " ORDER BY created_at DESC"
            + page,
            (current["id"],),
        ).fetchall()
    return JSONResponse(
        jsonable_encoder(rows), headers={"X-Total-Count": str(total)}
    )


class ReadRequest(BaseModel):
    ids: list[int] = Field(default_factory=list)


@router.post("/notifications/read")
def read_notifications(body: ReadRequest | None = None, current=Depends(user)):
    """Mark notifications read.

    With no body every notification is marked read, which is the old behaviour
    and what the notifications panel still sends. With `ids` only those are
    marked, so opening one item no longer silently clears the rest.
    """
    with connection() as db:
        if body and body.ids:
            db.execute(
                "UPDATE notifications SET read=true WHERE user_id=%s AND id=ANY(%s)",
                (current["id"], body.ids),
            )
        else:
            db.execute(
                "UPDATE notifications SET read=true WHERE user_id=%s", (current["id"],)
            )
    return {"ok": True}


@router.get("/admin/users")
def admin_users(current=Depends(user)):
    require_role(current, "admin")
    with connection() as db:
        return db.execute(
            "SELECT id,name,email,role,active FROM users WHERE college_id=%s ORDER BY name",
            (current["college_id"],),
        ).fetchall()


@router.patch("/admin/users/{uid}/role")
def role_change(uid: int, body: Decision, current=Depends(user)):
    require_role(current, "admin")
    if body.status not in ("student", "faculty", "admin"):
        raise HTTPException(422, "Unknown role")
    if uid == current["id"]:
        raise HTTPException(409, "Cannot change your own administrator role")
    with connection() as db:
        if not db.execute(
            "UPDATE users SET role=%s WHERE id=%s AND college_id=%s RETURNING id",
            (body.status, uid, current["college_id"]),
        ).fetchone():
            raise HTTPException(404, "User not found")
        db.execute("DELETE FROM sessions WHERE user_id=%s", (uid,))
    return {"ok": True}


class Report(Input):
    entity_type: str
    entity_id: int = Field(ge=1)
    reason: str = Field(min_length=3, max_length=2000)


@router.post("/reports", status_code=201)
def report(body: Report, current=Depends(user)):
    with connection() as db:
        if body.entity_type == "project":
            exists = db.execute(
                "SELECT id FROM projects WHERE id=%s AND college_id=%s AND NOT moderation_hidden",
                (body.entity_id, current["college_id"]),
            ).fetchone()
        elif body.entity_type == "post":
            exists = db.execute(
                "SELECT p.id FROM posts p JOIN users u ON u.id=p.author_id WHERE NOT p.moderation_hidden AND p.id=%s AND u.college_id=%s AND (p.visibility='campus' OR p.author_id=%s)",
                (body.entity_id, current["college_id"], current["id"]),
            ).fetchone()
        else:
            raise HTTPException(422, "Unsupported report type")
        if not exists:
            raise HTTPException(404, "Content not found")
        return db.execute(
            "INSERT INTO content_reports(reporter_id,college_id,entity_type,entity_id,reason) VALUES(%s,%s,%s,%s,%s) RETURNING *",
            (
                current["id"],
                current["college_id"],
                body.entity_type,
                body.entity_id,
                body.reason,
            ),
        ).fetchone()


@router.get("/admin/reports")
def reports(current=Depends(user)):
    require_role(current, "admin")
    with connection() as db:
        records = db.execute(
            "SELECT r.*,COALESCE(p.title,j.title) AS content_title,COALESCE(p.moderation_hidden,j.moderation_hidden) AS moderation_hidden FROM content_reports r LEFT JOIN posts p ON r.entity_type='post' AND p.id=r.entity_id LEFT JOIN projects j ON r.entity_type='project' AND j.id=r.entity_id WHERE r.college_id=%s ORDER BY r.id DESC",
            (current["college_id"],),
        ).fetchall()
        actions = db.execute(
            "SELECT a.*,u.name AS actor_name FROM moderation_actions a JOIN content_reports r ON r.id=a.report_id JOIN users u ON u.id=a.actor_id WHERE r.college_id=%s ORDER BY a.id",
            (current["college_id"],),
        ).fetchall()
        history = defaultdict(list)
        for action in actions:
            history[action["report_id"]].append(action)
        for record in records:
            record["actions"] = history[record["id"]]
        return records


@router.patch("/admin/reports/{rid}")
def resolve(rid: int, current=Depends(user)):
    require_role(current, "admin")
    with connection() as db:
        if not db.execute(
            "UPDATE content_reports SET status='Resolved' WHERE id=%s AND college_id=%s RETURNING id",
            (rid, current["college_id"]),
        ).fetchone():
            raise HTTPException(404, "Report not found")
    return {"ok": True}


class Moderation(Input):
    action: Literal["hide", "restore"]
    reason: str = Field(min_length=3, max_length=2000)


@router.post("/admin/reports/{rid}/moderation")
def moderate(rid: int, body: Moderation, current=Depends(user)):
    require_role(current, "admin")
    with connection() as db:
        report = db.execute(
            "SELECT * FROM content_reports WHERE id=%s AND college_id=%s FOR UPDATE",
            (rid, current["college_id"]),
        ).fetchone()
        if not report:
            raise HTTPException(404, "Report not found")
        # Table identifiers come only from this fixed allowlist, never client input.
        table = {"post": "posts", "project": "projects"}.get(report["entity_type"])
        if table is None:
            raise HTTPException(422, "Unsupported content type")
        if table == "posts":
            content = db.execute(
                "SELECT p.* FROM posts p JOIN users u ON u.id=p.author_id WHERE p.id=%s AND u.college_id=%s FOR UPDATE OF p",
                (report["entity_id"], current["college_id"]),
            ).fetchone()
        else:
            content = db.execute(
                "SELECT * FROM projects WHERE id=%s AND college_id=%s FOR UPDATE",
                (report["entity_id"], current["college_id"]),
            ).fetchone()
        if not content:
            raise HTTPException(404, "Content no longer exists")
        hidden = body.action == "hide"
        if content["moderation_hidden"] == hidden:
            raise HTTPException(409, "Content is already hidden" if hidden else "Content is already visible")
        db.execute(f"UPDATE {table} SET moderation_hidden=%s WHERE id=%s", (hidden, content["id"]))
        db.execute(
            "INSERT INTO moderation_actions(report_id,actor_id,action,reason) VALUES(%s,%s,%s,%s)",
            (rid, current["id"], body.action, body.reason),
        )
        if table == "posts":
            db.execute("DELETE FROM embeddings WHERE entity_type='profile' AND entity_id=%s", (content["author_id"],))
        else:
            db.execute("DELETE FROM embeddings WHERE entity_type='project' AND entity_id=%s", (content["id"],))
    # Report resolution is deliberately a separate action.
    return {"ok": True, "moderation_hidden": hidden}
