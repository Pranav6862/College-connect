"""
Projects, roles, applications, invitations, teams and completion.

Owns the recruitment lifecycle: a project lists the roles it needs, students
apply, owners accept, accepted students become members, and a finished team
records each member's contribution. Capacity and role eligibility are checked
inside transactions with row locks so two simultaneous acceptances cannot
overfill a role.
"""
from datetime import date
from fastapi import APIRouter, Depends, HTTPException
from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse
from psycopg.types.json import Jsonb
from .db import connection
from .notifications import add as notify
from .auth import user, require_role
from .schemas import Project, Application, Invitation, Decision, Completion, Message

router = APIRouter(prefix="/api", tags=["Projects and participation"])


def project(db, pid, current, owner=False, lock=False):
    p = db.execute(
        "SELECT * FROM projects WHERE id=%s AND college_id=%s AND NOT moderation_hidden"
        + (" FOR UPDATE" if lock else ""),
        (pid, current["college_id"]),
    ).fetchone()
    if not p:
        raise HTTPException(404, "Project not found")
    if owner and p["owner_id"] != current["id"]:
        raise HTTPException(403, "Project owner required")
    return p


def eligible(db, p, recipient, role):
    if p["status"] != "Recruiting":
        raise HTTPException(409, "Recruitment is closed")
    if db.execute(
        "SELECT 1 FROM team_members WHERE project_id=%s AND user_id=%s",
        (p["id"], recipient),
    ).fetchone():
        raise HTTPException(409, "Already a member")
    count = db.execute(
        "SELECT count(*) AS n FROM team_members WHERE project_id=%s", (p["id"],)
    ).fetchone()["n"]
    if count >= p["capacity"]:
        raise HTTPException(409, "Team is full")
    needed = db.execute(
        "SELECT r.*,(SELECT count(*) FROM team_members m WHERE m.project_id=r.project_id AND m.role=r.name) AS filled FROM project_roles r WHERE r.project_id=%s AND name=%s",
        (p["id"], role),
    ).fetchone()
    if not needed:
        raise HTTPException(422, "Unknown role")
    filled = db.execute(
        "SELECT count(*) AS n FROM team_members WHERE project_id=%s AND role=%s",
        (p["id"], role),
    ).fetchone()["n"]
    if filled >= needed["vacancies"]:
        raise HTTPException(409, "Role is filled")


def add_member(db, p, current, recipient, role):
    eligible(db, p, recipient, role)
    db.execute(
        "INSERT INTO team_members(project_id,user_id,role) VALUES(%s,%s,%s)",
        (p["id"], recipient, role),
    )
    db.execute(
        "INSERT INTO notifications(user_id,text,path) VALUES(%s,%s,%s)",
        (recipient, "You joined " + p["title"], "/teams"),
    )


SORTS = {
    "newest": "p.created_at DESC",
    "oldest": "p.created_at ASC",
    "title": "p.title ASC",
    "members": "members DESC",
}


@router.get("/projects")
def all_projects(
    q: str = "",
    sort: str = "newest",
    limit: int = 0,
    offset: int = 0,
    current=Depends(user),
):
    """List projects, optionally searched, sorted and paged.

    limit=0 means "everything", which is what the existing screens expect. A
    caller that wants pages passes limit and offset and receives X-Total-Count.
    Search is a case-insensitive match on title, summary and skills.
    """
    order = SORTS.get(sort, SORTS["newest"])
    limit = max(0, min(int(limit), 200))
    offset = max(0, int(offset))
    where = ["NOT p.moderation_hidden", "p.college_id=%s", "p.status<>'Archived'"]
    params = [current["college_id"]]
    term = (q or "").strip()
    if term:
        where.append(
            "(p.title ILIKE %s OR p.summary ILIKE %s OR EXISTS "
            "(SELECT 1 FROM unnest(p.skills) AS s WHERE s ILIKE %s))"
        )
        like = f"%{term}%"
        params += [like, like, like]
    clause = " AND ".join(where)
    with connection() as db:
        total = db.execute(
            f"SELECT count(*) AS n FROM projects p WHERE {clause}", params
        ).fetchone()["n"]
        page = f" LIMIT {limit} OFFSET {offset}" if limit else ""
        records = db.execute(
            "SELECT p.*,u.name AS owner,(SELECT count(*) FROM team_members tm WHERE tm.project_id=p.id) AS members FROM projects p JOIN users u ON u.id=p.owner_id WHERE "
            + clause
            + f" ORDER BY {order}{page}",
            params,
        ).fetchall()
        # One batched query instead of a query per project. Include actual role
        # occupancy so the existing frontend never presents filled roles as open.
        roles = db.execute(
            "SELECT r.*,COALESCE(m.filled,0) AS filled FROM project_roles r "
            "LEFT JOIN (SELECT project_id,role,count(*) AS filled FROM team_members "
            "GROUP BY project_id,role) m ON m.project_id=r.project_id AND m.role=r.name "
            "WHERE r.project_id=ANY(%s) ORDER BY r.id",
            ([record["id"] for record in records],),
        ).fetchall() if records else []
        by_project = {}
        for role in roles:
            by_project.setdefault(role["project_id"], []).append(role)
        for record in records:
            record["roles"] = by_project.get(record["id"], [])
    return JSONResponse(
        jsonable_encoder(records), headers={"X-Total-Count": str(total)}
    )


@router.post("/projects", status_code=201)
def create(body: Project, current=Depends(user)):
    with connection() as db:
        p = db.execute(
            "INSERT INTO projects(college_id,owner_id,title,summary,category,skills,capacity,details) VALUES(%s,%s,%s,%s,%s,%s,%s,%s) RETURNING *",
            (
                current["college_id"],
                current["id"],
                body.title,
                body.summary,
                body.category,
                body.skills,
                body.capacity,
                Jsonb({
                      "availability": body.availability,
                      "level": body.level,
                      "url": body.url,
                  }),
            ),
        ).fetchone()
        if len({r.name for r in body.roles}) != len(body.roles):
            raise HTTPException(422, "Role names must be unique")
        for r in body.roles:
            db.execute(
                "INSERT INTO project_roles(project_id,name,required_skills,desired_skills,vacancies) VALUES(%s,%s,%s,%s,%s)",
                (p["id"], r.name, r.required_skills, r.desired_skills, r.vacancies),
            )
        db.execute(
            "INSERT INTO team_members(project_id,user_id,role) VALUES(%s,%s,%s)",
            (p["id"], current["id"], "Project owner"),
        )
    return p


@router.patch("/projects/{pid}/status")
def project_status(pid: int, body: Decision, current=Depends(user)):
    if body.status not in ("Recruiting", "In progress", "Archived"):
        raise HTTPException(422, "Use completion workflow for completed projects")
    with connection() as db:
        p = project(db, pid, current, owner=True, lock=True)
        if p["status"] == "Completed":
            raise HTTPException(409, "Completed records cannot reopen recruitment")
        db.execute("UPDATE projects SET status=%s WHERE id=%s", (body.status, pid))
    return {"ok": True}


@router.post("/projects/{pid}/applications", status_code=201)
def apply(pid: int, body: Application, current=Depends(user)):
    require_role(current, "student")
    with connection() as db:
        p = project(db, pid, current, lock=True)
        if p["owner_id"] == current["id"]:
            raise HTTPException(409, "Cannot apply to your own project")
        if p["status"] != "Recruiting":
            raise HTTPException(409, "Recruitment closed")
        eligible(db, p, current["id"], body.role)
        prior = db.execute(
            "SELECT * FROM applications WHERE project_id=%s AND student_id=%s",
            (pid, current["id"]),
        ).fetchone()
        if prior and prior["status"] != "Withdrawn":
            raise HTTPException(409, "Application already exists")
        notify(db, p["owner_id"], "New application to " + p["title"], "/recruitment")
        return db.execute(
            "INSERT INTO applications(project_id,student_id,role,note) VALUES(%s,%s,%s,%s) ON CONFLICT(project_id,student_id) DO UPDATE SET status='Under review',role=excluded.role,note=excluded.note RETURNING *",
            (pid, current["id"], body.role, body.note),
        ).fetchone()


@router.get("/applications")
def applications(current=Depends(user)):
    with connection() as db:
        return db.execute(
            "SELECT a.*,p.title,u.name AS student_name FROM applications a JOIN projects p ON p.id=a.project_id JOIN users u ON u.id=a.student_id WHERE NOT p.moderation_hidden AND p.college_id=%s AND (a.student_id=%s OR p.owner_id=%s)",
            (current["college_id"], current["id"], current["id"]),
        ).fetchall()


@router.patch("/applications/{aid}")
def decide_application(aid: int, body: Decision, current=Depends(user)):
    with connection() as db:
        a = db.execute(
            "SELECT a.* FROM applications a JOIN projects p ON p.id=a.project_id WHERE a.id=%s AND p.college_id=%s",
            (aid, current["college_id"]),
        ).fetchone()
        if not a:
            raise HTTPException(404, "Application not found")
        p = project(db, a["project_id"], current, lock=True)
        # Lock the row after the project lock to keep consistent acceptance ordering.
        a = db.execute(
            "SELECT * FROM applications WHERE id=%s FOR UPDATE", (aid,)
        ).fetchone()
        allowed = (body.status == "Withdrawn" and a["student_id"] == current["id"]) or (
            body.status in ("Accepted", "Declined") and p["owner_id"] == current["id"]
        )
        if not allowed:
            raise HTTPException(403, "Decision not permitted")
        if a["status"] != "Under review":
            raise HTTPException(409, "Application already decided")
        if body.status == "Accepted":
            add_member(db, p, current, a["student_id"], a["role"])
        db.execute("UPDATE applications SET status=%s WHERE id=%s", (body.status, aid))
        notify(
            db,
            a["student_id"] if current["id"] == p["owner_id"] else p["owner_id"],
            "Application " + body.status.lower() + " for " + p["title"],
            "/applications" if current["id"] == p["owner_id"] else "/recruitment",
        )
    return {"ok": True}


@router.post("/projects/{pid}/invitations", status_code=201)
def invite(pid: int, body: Invitation, current=Depends(user)):
    with connection() as db:
        p = project(db, pid, current, owner=True, lock=True)
        if p["status"] != "Recruiting":
            raise HTTPException(409, "Recruitment closed")
        recipient = db.execute(
            "SELECT id FROM users WHERE id=%s AND college_id=%s AND role='student' AND active",
            (body.recipient_id, current["college_id"]),
        ).fetchone()
        if not recipient or body.recipient_id == current["id"]:
            raise HTTPException(422, "Invalid recipient")
        eligible(db, p, body.recipient_id, body.role)
        old = db.execute(
            "SELECT * FROM invitations WHERE project_id=%s AND recipient_id=%s",
            (pid, body.recipient_id),
        ).fetchone()
        if old and old["status"] in ("Pending", "Accepted"):
            raise HTTPException(409, "Invitation already active")
        notify(
            db,
            body.recipient_id,
            "Invitation to " + p["title"],
            "/applications?tab=invitations",
        )
        return db.execute(
            "INSERT INTO invitations(project_id,sender_id,recipient_id,role,message) VALUES(%s,%s,%s,%s,%s) ON CONFLICT(project_id,recipient_id) DO UPDATE SET status='Pending',role=excluded.role,message=excluded.message RETURNING *",
            (pid, current["id"], body.recipient_id, body.role, body.message),
        ).fetchone()


@router.get("/invitations")
def invitations(current=Depends(user)):
    with connection() as db:
        return db.execute(
            "SELECT i.*,p.title FROM invitations i JOIN projects p ON p.id=i.project_id WHERE NOT p.moderation_hidden AND p.college_id=%s AND (sender_id=%s OR recipient_id=%s)",
            (current["college_id"], current["id"], current["id"]),
        ).fetchall()


@router.patch("/invitations/{iid}")
def decide_invitation(iid: int, body: Decision, current=Depends(user)):
    with connection() as db:
        i = db.execute(
            "SELECT i.* FROM invitations i JOIN projects p ON p.id=i.project_id WHERE i.id=%s AND p.college_id=%s",
            (iid, current["college_id"]),
        ).fetchone()
        if not i:
            raise HTTPException(404, "Invitation not found")
        p = project(db, i["project_id"], current, lock=True)
        i = db.execute(
            "SELECT * FROM invitations WHERE id=%s FOR UPDATE", (iid,)
        ).fetchone()
        if not (
            (body.status == "Withdrawn" and i["sender_id"] == current["id"])
            or (
                body.status in ("Accepted", "Declined")
                and i["recipient_id"] == current["id"]
            )
        ):
            raise HTTPException(403, "Decision not permitted")
        if i["status"] != "Pending":
            raise HTTPException(409, "Invitation already decided")
        if body.status == "Accepted":
            add_member(db, p, current, i["recipient_id"], i["role"])
        db.execute("UPDATE invitations SET status=%s WHERE id=%s", (body.status, iid))
        notify(
            db,
            i["sender_id"] if current["id"] == i["recipient_id"] else i["recipient_id"],
            "Invitation " + body.status.lower() + " for " + p["title"],
            (
                "/recruitment?tab=sent"
                if current["id"] == i["recipient_id"]
                else "/applications?tab=invitations"
            ),
        )
    return {"ok": True}


@router.get("/teams")
def teams(current=Depends(user)):
    with connection() as db:
        records = db.execute(
            "SELECT p.*,c.completed_on FROM projects p JOIN team_members m ON m.project_id=p.id LEFT JOIN completions c ON c.project_id=p.id WHERE NOT p.moderation_hidden AND m.user_id=%s AND p.college_id=%s",
            (current["id"], current["college_id"]),
        ).fetchall()
        # One query for every team's members, grouped in Python, instead of one
        # query per team. The old shape issued 1 + N queries.
        if records:
            rows = db.execute(
                "SELECT m.project_id,u.id,u.name,COALESCE(c.role,m.role) AS role,c.contribution "
                "FROM team_members m JOIN users u ON u.id=m.user_id "
                "LEFT JOIN contributions c ON c.project_id=m.project_id AND c.user_id=m.user_id "
                "WHERE m.project_id=ANY(%s) ORDER BY m.project_id,u.name",
                ([p["id"] for p in records],),
            ).fetchall()
            grouped = {}
            for row in rows:
                grouped.setdefault(row["project_id"], []).append(
                    {k: row[k] for k in ("id", "name", "role", "contribution")}
                )
            for p in records:
                p["members"] = grouped.get(p["id"], [])
        else:
            for p in records:
                p["members"] = []
    return records


@router.post("/projects/{pid}/completion")
def complete(pid: int, body: Completion, current=Depends(user)):
    try:
        completed = date.fromisoformat(body.completed_on)
    except ValueError:
        raise HTTPException(422, "Invalid completion date")
    if completed > date.today():
        raise HTTPException(422, "Completion cannot be in the future")
    with connection() as db:
        p = project(db, pid, current, owner=True, lock=True)
        if p["status"] == "Completed":
            raise HTTPException(409, "Already completed")
        ids = {
            r["user_id"]
            for r in db.execute(
                "SELECT user_id FROM team_members WHERE project_id=%s", (pid,)
            ).fetchall()
        }
        if len(body.members) != len(ids) or {m.user_id for m in body.members} != ids:
            raise HTTPException(422, "Record every actual member once")
        db.execute(
            "INSERT INTO completions VALUES(%s,%s,%s)", (pid, completed, current["id"])
        )
        for m in body.members:
            db.execute(
                "INSERT INTO contributions VALUES(%s,%s,%s,%s)",
                (pid, m.user_id, m.role, m.contribution),
            )
        db.execute("UPDATE projects SET status='Completed' WHERE id=%s", (pid,))
    return {"ok": True, "verified_expertise": False}


@router.post("/projects/{pid}/updates")
def team_update(pid: int, body: Message, current=Depends(user)):
    with connection() as db:
        p = project(db, pid, current)
        if not db.execute(
            "SELECT 1 FROM team_members WHERE project_id=%s AND user_id=%s",
            (pid, current["id"]),
        ).fetchone():
            raise HTTPException(403, "Team member required")
        db.execute(
            "UPDATE projects SET details=jsonb_set(details,'{activity}',%s) WHERE id=%s",
            (Jsonb(body.message), pid),
        )
    return {"ok": True}


@router.delete("/projects/{pid}")
def delete_project(pid: int, current=Depends(user)):
    """Withdraw a project from view without destroying its history.

    A project that students have applied to, or joined, cannot simply be removed:
    applications, invitations, memberships and contributions all reference it, and
    a missing row would turn those records into dangling references. So deletion
    hides the project, the same mechanism moderation already uses. Owners may
    withdraw their own project while nobody has joined; admins may withdraw any
    project in their college. Completed projects are records and cannot be
    withdrawn.
    """
    with connection() as db:
        p = project(db, pid, current, owner=False, lock=True)
        is_admin = current["role"] == "admin"
        if p["owner_id"] != current["id"] and not is_admin:
            raise HTTPException(403, "Only the owner or an administrator can remove a project")
        if p["status"] == "Completed":
            raise HTTPException(409, "Completed projects are records and cannot be removed")
        if not is_admin:
            members = db.execute(
                "SELECT count(*) AS n FROM team_members WHERE project_id=%s AND user_id<>%s",
                (pid, current["id"]),
            ).fetchone()["n"]
            if members:
                raise HTTPException(
                    409, "This project has members. Ask an administrator to withdraw it."
                )
        db.execute(
            "UPDATE projects SET moderation_hidden=TRUE, status='Archived' WHERE id=%s",
            (pid,),
        )
        db.execute(
            "INSERT INTO notifications(user_id,text,path) VALUES(%s,%s,%s)",
            (p["owner_id"], "Your project was withdrawn: " + p["title"], "/projects"),
        )
    return {"ok": True, "id": pid}


@router.put("/projects/{pid}")
def edit_project(pid: int, body: Project, current=Depends(user)):
    with connection() as db:
        p = project(db, pid, current, owner=True, lock=True)
        if p["status"] in ("Completed", "Archived"):
            raise HTTPException(409, "Closed project records cannot be edited")
        occupied = db.execute(
            "SELECT role,count(*) AS n FROM team_members WHERE project_id=%s GROUP BY role",
            (pid,),
        ).fetchall()
        if sum(r["n"] for r in occupied) > body.capacity:
            raise HTTPException(409, "Capacity cannot exclude current members")
        roles = {r.name: r for r in body.roles}
        if len(roles) != len(body.roles):
            raise HTTPException(422, "Role names must be unique")
        for r in occupied:
            if r["role"] != "Project owner" and (
                r["role"] not in roles or roles[r["role"]].vacancies < r["n"]
            ):
                raise HTTPException(
                    409, "Keep occupied roles and enough vacancies for current members"
                )
        pending = db.execute(
            "SELECT role FROM applications WHERE project_id=%s AND status='Under review' UNION SELECT role FROM invitations WHERE project_id=%s AND status='Pending'",
            (pid, pid),
        ).fetchall()
        if any(r["role"] not in roles for r in pending):
            raise HTTPException(
                409, "Decide pending requests before removing their role"
            )
        db.execute(
            "UPDATE projects SET title=%s,summary=%s,category=%s,skills=%s,capacity=%s,details=details || %s WHERE id=%s",
            (
                body.title,
                body.summary,
                body.category,
                body.skills,
                body.capacity,
                Jsonb({
                      "availability": body.availability,
                      "level": body.level,
                      "url": body.url,
                  }),
                pid,
            ),
        )
        db.execute("DELETE FROM project_roles WHERE project_id=%s", (pid,))
        for r in body.roles:
            db.execute(
                "INSERT INTO project_roles(project_id,name,required_skills,desired_skills,vacancies) VALUES(%s,%s,%s,%s,%s)",
                (pid, r.name, r.required_skills, r.desired_skills, r.vacancies),
            )
    return {"id": pid}
