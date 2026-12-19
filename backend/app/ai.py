"""
AI endpoints.

Serves project/member recommendations, topic suggestions from KeyBERT, and the
student's own skill-gap analysis. The heavy lifting is in recommendations.py;
this module assembles the authorised input data, applies visibility and
eligibility rules, and never invents scores, skills or achievements.
"""
import logging
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from .auth import user, require_role
from .rate_limit import check
from .db import connection
from .profiles import OPEN_TO_PROJECTS
from .recommendations_eligibility import eligible
from .projects import project
from .recommendations import rank_pair, model, skills

router = APIRouter(prefix="/api", tags=["Hybrid recommendations"])


def profile_data(db, uid, own=False):
    row = db.execute(
        "SELECT p.details,u.name FROM profiles p JOIN users u ON u.id=p.user_id WHERE p.user_id=%s",
        (uid,),
    ).fetchone()
    profile = dict(row["details"]) if row else {}
    profile["skills"] = [
        r["name"]
        for r in db.execute(
            "SELECT s.name FROM profile_skills ps JOIN skills s ON s.id=ps.skill_id WHERE ps.user_id=%s",
            (uid,),
        ).fetchall()
    ]
    profile["posts"] = db.execute(
        "SELECT id,title,description,skills,intent FROM posts WHERE NOT moderation_hidden AND author_id=%s AND recommendation_use AND (visibility='campus' OR %s)",
        (uid, own),
    ).fetchall()
    profile["participation"] = db.execute(
        "SELECT c.role,c.contribution,p.skills FROM contributions c JOIN projects p ON p.id=c.project_id WHERE NOT p.moderation_hidden AND c.user_id=%s",
        (uid,),
    ).fetchall()
    profile["reviews"] = db.execute(
        "SELECT r.destination,r.reviewed_skill FROM profile_reviews r JOIN posts p ON p.id=r.post_id WHERE NOT p.moderation_hidden AND r.user_id=%s AND r.status='Accepted' AND p.recommendation_use AND (p.visibility='campus' OR %s)",
        (uid, own),
    ).fetchall()
    return profile


def project_data(db, p, only_open=True):
    roles = db.execute(
        "SELECT * FROM project_roles WHERE project_id=%s", (p["id"],)
    ).fetchall()
    if only_open:
        roles = [
            r
            for r in roles
            if db.execute(
                "SELECT count(*) AS n FROM team_members WHERE project_id=%s AND role=%s",
                (p["id"], r["name"]),
            ).fetchone()["n"]
            < r["vacancies"]
        ]
    return {
        **p,
        **p["details"],
        "roles": [r["name"] for r in roles],
        "roleRequirements": {
            r["name"]: {
                "required": r["required_skills"],
                "desired": r["desired_skills"],
            }
            for r in roles
        },
    }


def compute(profile, requirement, role=None):
    try:
        return rank_pair(profile, requirement, role)
    except Exception:
        logging.exception("Recommendation model unavailable")
        raise HTTPException(
            503, "Embedding model unavailable. No mock score has been substituted."
        )


class Preview(BaseModel):
    profile: dict
    project: dict
    role: str | None = None


@router.post("/ai/compatibility")
def preview(body: Preview, current=Depends(user)):
    check((current["id"], "ai"), 20, 60)
    # Explicit local-demo analysis: supplied content is not persisted or verified.
    import json

    if len(json.dumps(body.model_dump())) > 60000:
        raise HTTPException(413, "Analysis input too large")
    return {
        "dataset": "explicit client-provided analysis; not a saved campus record",
        **compute(body.profile, body.project, body.role),
    }


@router.get("/recommendations/projects")
def recommend_projects(current=Depends(user)):
    check((current["id"], "ai"), 20, 60)
    with connection() as db:
        profile = profile_data(db, current["id"], own=True)
        records = db.execute(
            "SELECT p.* FROM projects p WHERE NOT p.moderation_hidden AND college_id=%s AND status='Recruiting' AND owner_id<>%s AND NOT EXISTS(SELECT 1 FROM team_members m WHERE m.project_id=p.id AND m.user_id=%s) AND capacity>(SELECT count(*) FROM team_members WHERE project_id=p.id) LIMIT 50",
            (current["college_id"], current["id"], current["id"]),
        ).fetchall()
        candidates = [project_data(db, p) for p in records]
    results = [
        {"project_id": p["id"], **compute(profile, p, r)}
        for p in candidates
        for r in p["roles"]
        if eligible(profile, p, r)
    ]
    return sorted(results, key=lambda r: r["score"], reverse=True)


@router.get("/projects/{pid}/recommended-members")
def recommend_members(pid: int, current=Depends(user)):
    check((current["id"], "ai"), 20, 60)
    with connection() as db:
        record = project(db, pid, current, owner=True)
        if record["status"] != "Recruiting":
            return []
        if (
            db.execute(
                "SELECT count(*) AS n FROM team_members WHERE project_id=%s", (pid,)
            ).fetchone()["n"]
            >= record["capacity"]
        ):
            return []
        p = project_data(db, record)
        candidates = db.execute(
            "SELECT u.id,u.name FROM users u LEFT JOIN profiles p ON p.user_id=u.id WHERE u.college_id=%s AND u.role='student' AND u.active AND u.id<>%s AND NOT EXISTS(SELECT 1 FROM team_members WHERE project_id=%s AND user_id=u.id) AND (p.user_id IS NULL OR "
            + OPEN_TO_PROJECTS
            + ") LIMIT 100",
            (current["college_id"], current["id"], pid),
        ).fetchall()
        # Score only candidates who can evidence a skill this project asks for.
        # Everything below is unchanged for eligible students.
        inputs = []
        for s in candidates:
            profile = profile_data(db, s["id"])
            if any(eligible(profile, p, r) for r in p["roles"]):
                inputs.append((s, profile))
    results = [
        {"student_id": s["id"], "name": s["name"], **compute(profile, p, r)}
        for s, profile in inputs
        for r in p["roles"]
    ]
    return sorted(results, key=lambda r: r["score"], reverse=True)


@router.get("/projects/{pid}/my-skill-gaps")
def my_gaps(pid: int, role: str | None = None, current=Depends(user)):
    with connection() as db:
        p = project_data(db, project(db, pid, current), only_open=False)
        profile = profile_data(db, current["id"], True)
        if not p["roles"]:
            raise HTTPException(422, "Project has no configured roles")
        chosen = role or p["roles"][0]
        if chosen not in p["roleRequirements"]:
            raise HTTPException(422, "Unknown role")
        requirements = p["roleRequirements"][chosen]
        required = skills(requirements["required"])
        desired = skills(requirements["desired"]) - required
        known = skills(profile["skills"])
        learning = skills([r["reviewed_skill"] for r in profile["reviews"] if r["destination"] == "learning"])
        labels = {s.strip().casefold(): s.strip() for s in requirements["desired"] + requirements["required"]}
        rows = []
        for skill in sorted(required) + sorted(desired):
            sources = [post["id"] for post in profile["posts"] if skill in skills(post["skills"])]
            rows.append({
                "skill": labels[skill],
                "required": skill in required,
                "status": "Self-declared" if skill in known else "Currently learning" if skill in learning else "Activity evidence" if sources else "Not yet evidenced",
                "source_post_ids": sources,
            })
        missing = (required | desired) - known
        workshops = db.execute(
            "SELECT id,title,date,skills FROM workshops WHERE college_id=%s AND status='Scheduled'",
            (current["college_id"],),
        ).fetchall()
        offers = db.execute(
            "SELECT e.id,e.skill,e.description,u.name FROM exchanges e JOIN users u ON u.id=e.owner_id WHERE u.college_id=%s AND e.active AND e.kind='Offering' AND e.owner_id<>%s",
            (current["college_id"], current["id"]),
        ).fetchall()
    import re

    def mentions(text, skill):
        return re.search(r"(^|[^a-z0-9])" + re.escape(skill) + r"($|[^a-z0-9])", text.casefold()) is not None

    return {
        "role": chosen,
        "required": [labels[s] for s in sorted(required)],
        "desired": [labels[s] for s in sorted(desired)],
        "skills": rows,
        "workshops": [w for w in workshops if skills(w["skills"]) & missing],
        "partners": [
            o for o in offers if any(mentions(o["skill"], s) for s in missing)
        ],
        "verified": False,
    }


class KeywordInput(BaseModel):
    text: str = Field(min_length=10, max_length=6000)


@router.post("/ai/keywords")
def keywords(body: KeywordInput, current=Depends(user)):
    check((current["id"], "ai"), 20, 60)
    try:
        from .recommendations import extract_keywords

        return {
            "keywords": extract_keywords(body.text),
            "policy": "Author-reviewed topic candidates only; not verified skills.",
        }
    except Exception:
        logging.exception("Keyword model unavailable")
        raise HTTPException(
            503, "Keyword model unavailable. No mock topics have been substituted."
        )
