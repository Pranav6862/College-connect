"""
Skill Exchange, workshops and attendance.

Skill Exchange is a peer request/accept flow. Workshops are organised events
with a host, schedule, registration, attendance and a completion state. Host and
role permissions are enforced here, never only in the browser.
"""
from datetime import date

from fastapi import APIRouter, Depends, HTTPException

from .auth import require_role, user
from .db import connection
from .notifications import add as notify
from .schemas import Decision, Exchange, Message, Workshop

router = APIRouter(prefix="/api", tags=["Skill Exchange and workshops"])


@router.get("/exchanges")
def exchanges(current=Depends(user)):
    with connection() as db:
        return db.execute(
            "SELECT e.*,u.name FROM exchanges e JOIN users u ON u.id=e.owner_id WHERE u.college_id=%s AND e.active ORDER BY e.id DESC",
            (current["college_id"],),
        ).fetchall()


@router.post("/exchanges", status_code=201)
def create_exchange(body: Exchange, current=Depends(user)):
    with connection() as db:
        return db.execute(
            "INSERT INTO exchanges(owner_id,kind,skill,description,availability) VALUES(%s,%s,%s,%s,%s) RETURNING *",
            (current["id"], body.kind, body.skill, body.description, body.availability),
        ).fetchone()


@router.put("/exchanges/{eid}")
def edit_exchange(eid: int, body: Exchange, current=Depends(user)):
    with connection() as db:
        result = db.execute(
            "UPDATE exchanges SET kind=%s,skill=%s,description=%s,availability=%s WHERE id=%s AND owner_id=%s RETURNING *",
            (
                body.kind,
                body.skill,
                body.description,
                body.availability,
                eid,
                current["id"],
            ),
        ).fetchone()
        if not result:
            raise HTTPException(404, "Exchange not found")
        return result


@router.delete("/exchanges/{eid}")
def delete_exchange(eid: int, current=Depends(user)):
    with connection() as db:
        if not db.execute(
            "UPDATE exchanges SET active=false WHERE id=%s AND owner_id=%s RETURNING id",
            (eid, current["id"]),
        ).fetchone():
            raise HTTPException(404, "Exchange not found")
    return {"ok": True}


@router.post("/exchanges/{eid}/connections", status_code=201)
def connect(eid: int, body: Message, current=Depends(user)):
    with connection() as db:
        e = db.execute(
            "SELECT e.* FROM exchanges e JOIN users u ON u.id=e.owner_id WHERE e.id=%s AND e.active AND u.college_id=%s",
            (eid, current["college_id"]),
        ).fetchone()
        if not e:
            raise HTTPException(404, "Exchange not found")
        if e["owner_id"] == current["id"]:
            raise HTTPException(409, "Cannot connect to your own offer")
        old = db.execute(
            "SELECT status FROM connections WHERE exchange_id=%s AND sender_id=%s",
            (eid, current["id"]),
        ).fetchone()
        if old and old["status"] in ("Pending", "Accepted"):
            raise HTTPException(409, "Active request already exists")
        notify(
            db,
            e["owner_id"],
            "New connection request about " + e["skill"],
            "/skills?tab=requests",
        )
        return db.execute(
            "INSERT INTO connections(exchange_id,sender_id,recipient_id,message) VALUES(%s,%s,%s,%s) ON CONFLICT(exchange_id,sender_id) DO UPDATE SET status='Pending',message=excluded.message RETURNING *",
            (eid, current["id"], e["owner_id"], body.message),
        ).fetchone()


@router.get("/connections")
def connections(current=Depends(user)):
    with connection() as db:
        return db.execute(
            "SELECT c.*,e.skill,s.name AS sender_name,r.name AS recipient_name FROM connections c JOIN exchanges e ON e.id=c.exchange_id JOIN users s ON s.id=c.sender_id JOIN users r ON r.id=c.recipient_id WHERE c.sender_id=%s OR c.recipient_id=%s",
            (current["id"], current["id"]),
        ).fetchall()


@router.patch("/connections/{cid}")
def decide_connection(cid: int, body: Decision, current=Depends(user)):
    with connection() as db:
        c = db.execute(
            "SELECT * FROM connections WHERE id=%s AND (sender_id=%s OR recipient_id=%s) FOR UPDATE",
            (cid, current["id"], current["id"]),
        ).fetchone()
        if not c:
            raise HTTPException(404, "Request not found")
        if c["status"] != "Pending":
            raise HTTPException(409, "Request already decided")
        if not (
            (body.status == "Withdrawn" and c["sender_id"] == current["id"])
            or (
                body.status in ("Accepted", "Declined")
                and c["recipient_id"] == current["id"]
            )
        ):
            raise HTTPException(403, "Decision not permitted")
        db.execute("UPDATE connections SET status=%s WHERE id=%s", (body.status, cid))
        notify(
            db,
            c["sender_id"] if current["id"] == c["recipient_id"] else c["recipient_id"],
            "Connection request " + body.status.lower(),
            "/skills?tab=requests",
        )
    return {"ok": True}


@router.get("/workshops")
def workshops(current=Depends(user)):
    with connection() as db:
        return db.execute(
            "SELECT w.*,u.name AS host FROM workshops w JOIN users u ON u.id=w.host_id WHERE w.college_id=%s ORDER BY w.date",
            (current["college_id"],),
        ).fetchall()


def workshop(db, wid, current, owner=False):
    w = db.execute(
        "SELECT * FROM workshops WHERE id=%s AND college_id=%s FOR UPDATE",
        (wid, current["college_id"]),
    ).fetchone()
    if not w:
        raise HTTPException(404, "Workshop not found")
    if owner and w["host_id"] != current["id"] and current["role"] != "admin":
        raise HTTPException(403, "Workshop organizer required")
    return w


def valid_date(value):
    try:
        return date.fromisoformat(value)
    except ValueError:
        raise HTTPException(422, "Invalid date")


@router.post("/workshops", status_code=201)
def create_workshop(body: Workshop, current=Depends(user)):
    require_role(current, "faculty", "admin")
    day = valid_date(body.date)
    with connection() as db:
        return db.execute(
            "INSERT INTO workshops(college_id,host_id,title,date,skills,location,description) VALUES(%s,%s,%s,%s,%s,%s,%s) RETURNING *",
            (
                current["college_id"],
                current["id"],
                body.title,
                day,
                body.skills,
                body.location,
                body.description,
            ),
        ).fetchone()


@router.put("/workshops/{wid}")
def edit_workshop(wid: int, body: Workshop, current=Depends(user)):
    require_role(current, "faculty", "admin")
    day = valid_date(body.date)
    with connection() as db:
        w = workshop(db, wid, current, owner=True)
        if w["status"] != "Scheduled":
            raise HTTPException(409, "Workshop is not scheduled")
        return db.execute(
            "UPDATE workshops SET title=%s,date=%s,skills=%s,location=%s,description=%s WHERE id=%s RETURNING *",
            (body.title, day, body.skills, body.location, body.description, wid),
        ).fetchone()


@router.patch("/workshops/{wid}/status")
def workshop_status(wid: int, body: Decision, current=Depends(user)):
    require_role(current, "faculty", "admin")
    if body.status not in ("Cancelled", "Completed"):
        raise HTTPException(422, "Unsupported status")
    with connection() as db:
        w = workshop(db, wid, current, owner=True)
        if w["status"] != "Scheduled":
            raise HTTPException(409, "Already closed")
        if body.status == "Completed" and w["date"] > date.today():
            raise HTTPException(409, "Workshop cannot complete before its date")
        db.execute("UPDATE workshops SET status=%s WHERE id=%s", (body.status, wid))
    return {"ok": True}


@router.post("/workshops/{wid}/registration")
def register(wid: int, current=Depends(user)):
    with connection() as db:
        w = workshop(db, wid, current)
        if w["status"] != "Scheduled":
            raise HTTPException(409, "Registration closed")
        old = db.execute(
            "SELECT status FROM registrations WHERE workshop_id=%s AND user_id=%s",
            (wid, current["id"]),
        ).fetchone()
        if old and old["status"] == "Attended":
            raise HTTPException(409, "Attendance is already recorded")
        db.execute(
            "INSERT INTO registrations(workshop_id,user_id) VALUES(%s,%s) ON CONFLICT(workshop_id,user_id) DO UPDATE SET status='Registered'",
            (wid, current["id"]),
        )
    return {"ok": True}


@router.delete("/workshops/{wid}/registration")
def cancel_registration(wid: int, current=Depends(user)):
    with connection() as db:
        workshop(db, wid, current)
        db.execute(
            "UPDATE registrations SET status='Cancelled' WHERE workshop_id=%s AND user_id=%s AND status='Registered'",
            (wid, current["id"]),
        )
    return {"ok": True}


@router.get("/registrations")
def registrations(current=Depends(user)):
    with connection() as db:
        return db.execute(
            "SELECT r.*,u.name FROM registrations r JOIN workshops w ON w.id=r.workshop_id JOIN users u ON u.id=r.user_id WHERE w.college_id=%s AND (r.user_id=%s OR w.host_id=%s OR %s)",
            (
                current["college_id"],
                current["id"],
                current["id"],
                current["role"] == "admin",
            ),
        ).fetchall()


@router.post("/workshops/{wid}/attendance/{uid}")
def attendance(wid: int, uid: int, current=Depends(user)):
    require_role(current, "faculty", "admin")
    with connection() as db:
        w = workshop(db, wid, current, owner=True)
        if w["status"] == "Cancelled":
            raise HTTPException(409, "Workshop cancelled")
        if w["date"] > date.today():
            raise HTTPException(
                409, "Attendance cannot be recorded before the workshop date"
            )
        if not db.execute(
            "UPDATE registrations SET status='Attended' WHERE workshop_id=%s AND user_id=%s AND status='Registered' RETURNING *",
            (wid, uid),
        ).fetchone():
            raise HTTPException(409, "Active registration required")
    return {"ok": True, "verified_proficiency": False}
