"""
People, profiles, posts and file attachments.

Handles the viewer's own profile, published posts (campus/private visibility,
review state, moderation), and the evidence files attached to a post or profile.
Profile saves return the committed row so the UI can display exactly what the
database accepted.
"""
import json
from fastapi import APIRouter, Depends, HTTPException
from psycopg.types.json import Jsonb
from .auth import user
from .db import connection
from .schemas import Profile, Post, Review, Input

router = APIRouter(prefix="/api", tags=["Profiles and activity"])


def owns_post(db, post_id, current, lock=False):
    post = db.execute(
        "SELECT * FROM posts WHERE id=%s AND author_id=%s AND NOT moderation_hidden"
        + (" FOR UPDATE" if lock else ""),
        (post_id, current["id"]),
    ).fetchone()
    if not post:
        raise HTTPException(404, "Post not found")
    return post


@router.get("/profile")
def profile(current=Depends(user)):
    with connection() as db:
        details = db.execute(
            "SELECT details FROM profiles WHERE user_id=%s", (current["id"],)
        ).fetchone()
        tags = db.execute(
            "SELECT s.name FROM profile_skills ps JOIN skills s ON s.id=ps.skill_id WHERE user_id=%s",
            (current["id"],),
        ).fetchall()
    return {
        **(details["details"] if details else {}),
        "name": current["name"],
        "skills": [s["name"] for s in tags],
    }


MAX_LINKS = 10

# A student who has switched themselves to "not available" should not be handed
# out as a recommended teammate. `profiles.details` is JSONB, so the flag is read
# with ->>. COALESCE keeps everyone else visible: a profile saved before this
# flag existed has no key at all and must not disappear.
#
# Deliberately NOT applied to GET /students. That is the directory, and an
# unavailable student still has a profile page that teammates may link to; the
# teammate pickers filter instead (see availablePeople in workspaceCatalog.js).
OPEN_TO_PROJECTS = "COALESCE(NULLIF(p.details->>'open_to_projects', '')::boolean, TRUE)"


def clean_links(links):
    """Validate and normalise the optional personal links.

    Same rules as every other stored URL in the app: http or https only, a real
    hostname, no embedded credentials and no control characters. Blank rows are
    dropped so an empty input never becomes a broken link, and duplicates are
    removed because the same page twice is noise on a profile.
    """
    out, seen = [], set()
    for link in links:
        url = (link.url or "").strip()
        if not url:
            continue
        validate_link(url)
        if url in seen:
            continue
        seen.add(url)
        out.append({"label": (link.label or "").strip(), "url": url})
    if len(out) > MAX_LINKS:
        raise HTTPException(422, f"A profile can show at most {MAX_LINKS} links")
    return out


@router.put("/profile")
def edit_profile(body: Profile, current=Depends(user)):
    validate_link(body.portfolio)
    links = clean_links(body.links)
    with connection() as db:
        db.execute("UPDATE users SET name=%s WHERE id=%s", (body.name, current["id"]))
        db.execute(
            "INSERT INTO profiles(user_id,details) VALUES(%s,%s) ON CONFLICT(user_id) DO UPDATE SET details=excluded.details,updated_at=now()",
            (
                current["id"],
                Jsonb(
                    body.model_dump(exclude={"name", "skills", "links"})
                    | {"links": links}
                ),
            ),
        )
        db.execute("DELETE FROM profile_skills WHERE user_id=%s", (current["id"],))
        for skill in {s.strip() for s in body.skills if s.strip()}:
            row = db.execute(
                "INSERT INTO skills(name,canonical) VALUES(%s,%s) ON CONFLICT(canonical) DO UPDATE SET canonical=excluded.canonical RETURNING id",
                (skill, skill.casefold()),
            ).fetchone()
            db.execute(
                "INSERT INTO profile_skills(user_id,skill_id) VALUES(%s,%s) ON CONFLICT DO NOTHING",
                (current["id"], row["id"]),
            )
    return {"ok": True, "profile": profile({**current, "name": body.name})}


@router.get("/students")
def students(current=Depends(user)):
    with connection() as db:
        return db.execute(
            "SELECT u.id,u.name,p.details,COALESCE(array_agg(s.name) FILTER(WHERE s.name IS NOT NULL),'{}') AS skills FROM users u LEFT JOIN profiles p ON p.user_id=u.id LEFT JOIN profile_skills ps ON ps.user_id=u.id LEFT JOIN skills s ON s.id=ps.skill_id WHERE u.college_id=%s AND u.role='student' AND u.active GROUP BY u.id,p.details ORDER BY u.name",
            (current["college_id"],),
        ).fetchall()


@router.get("/posts")
def posts(current=Depends(user)):
    with connection() as db:
        records = db.execute(
            "SELECT p.*,u.name AS author_name FROM posts p JOIN users u ON p.author_id=u.id WHERE NOT p.moderation_hidden AND u.college_id=%s AND (p.visibility='campus' OR p.author_id=%s) ORDER BY p.updated_at DESC",
            (current["college_id"], current["id"]),
        ).fetchall()
        # Only selected/authorized post IDs are used. Batch metadata rather
        # than issuing a separate file query for every post in the feed.
        attachments = {}
        if records:
            rows = db.execute(
                "SELECT post_id,id,original_name,mime,size FROM files WHERE post_id=ANY(%s)",
                ([post["id"] for post in records],),
            ).fetchall()
            for row in rows:
                post_id = row.pop("post_id")
                attachments.setdefault(post_id, []).append(row)
        for post in records:
            post["files"] = attachments.get(post["id"], [])
        return records


def validate_link(url):
    if not url:
        return
    from urllib.parse import urlsplit

    try:
        parsed = urlsplit(url)
        valid = (parsed.scheme in ("http", "https") and parsed.hostname
                 and parsed.port != 0 and not parsed.username and not parsed.password
                 and not any(c.isspace() or ord(c) < 32 for c in url)
                 and "\\" not in url)
    except ValueError:
        valid = False
    if not valid:
        raise HTTPException(422, "Evidence URLs must be valid http or https URLs without credentials")


@router.post("/posts", status_code=201)
def create_post(body: Post, current=Depends(user)):
    validate_link(body.url)
    with connection() as db:
        return db.execute(
            "INSERT INTO posts(author_id,title,description,category,skills,intent,recommendation_use,visibility,details) VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s) RETURNING *",
            (
                current["id"],
                body.title,
                body.description,
                body.category,
                body.skills,
                body.intent,
                body.recommendation_use,
                body.visibility,
                Jsonb(
                    {
                        "url": body.url,
                        "date": body.date,
                        "featured": body.featured,
                        "status": body.status,
                    }
                ),
            ),
        ).fetchone()


@router.put("/posts/{post_id}")
def edit_post(post_id: int, body: Post, current=Depends(user)):
    validate_link(body.url)
    with connection() as db:
        owns_post(db, post_id, current, lock=True)
        result = db.execute(
            "UPDATE posts SET title=%s,description=%s,category=%s,skills=%s,intent=%s,recommendation_use=%s,visibility=%s,details=%s,updated_at=now() WHERE id=%s RETURNING *",
            (
                body.title,
                body.description,
                body.category,
                body.skills,
                body.intent,
                body.recommendation_use,
                body.visibility,
                Jsonb(
                    {
                        "url": body.url,
                        "date": body.date,
                        "featured": body.featured,
                        "status": body.status,
                    }
                ),
                post_id,
            ),
        ).fetchone()
        db.execute("DELETE FROM profile_reviews WHERE post_id=%s", (post_id,))
        db.execute(
            "DELETE FROM embeddings WHERE entity_type='profile' AND entity_id=%s",
            (current["id"],),
        )
    return result


@router.delete("/posts/{post_id}")
def delete_post(post_id: int, current=Depends(user)):
    from .files import ROOT

    with connection() as db:
        owns_post(db, post_id, current, lock=True)
        files = db.execute(
            "SELECT storage_key FROM files WHERE post_id=%s", (post_id,)
        ).fetchall()
        db.execute("DELETE FROM posts WHERE id=%s", (post_id,))
        db.execute(
            "DELETE FROM embeddings WHERE entity_type='profile' AND entity_id=%s",
            (current["id"],),
        )
    for file in files:
        (ROOT / file["storage_key"]).unlink(missing_ok=True)
    return {"ok": True}


@router.put("/posts/{post_id}/review")
def review(post_id: int, body: Review, current=Depends(user)):
    with connection() as db:
        post = owns_post(db, post_id, current, lock=True)
        if body.skill.casefold() not in {s.casefold() for s in post["skills"]}:
            raise HTTPException(409, "Source skill changed; refresh suggestions")
        # Client revision is checked against the canonical server timestamp.
        from datetime import datetime

        try:
            matches = datetime.fromisoformat(body.revision) == post["updated_at"]
        except ValueError:
            matches = False
        if not matches:
            raise HTTPException(409, "Source changed; refresh suggestions")
        if not post["recommendation_use"]:
            raise HTTPException(409, "Activity excluded from recommendations")
        db.execute(
            "INSERT INTO profile_reviews VALUES(%s,%s,%s,%s,%s,%s,%s) ON CONFLICT(user_id,post_id,skill) DO UPDATE SET revision=excluded.revision,status=excluded.status,destination=excluded.destination,reviewed_skill=excluded.reviewed_skill",
            (
                current["id"],
                post_id,
                body.skill,
                body.revision,
                body.status,
                body.destination,
                body.reviewed_skill,
            ),
        )
    return {"ok": True, "verified": False}


@router.get("/profile/reviews")
def reviews(current=Depends(user)):
    with connection() as db:
        return db.execute(
            "SELECT r.* FROM profile_reviews r JOIN posts p ON p.id=r.post_id WHERE r.user_id=%s AND NOT p.moderation_hidden", (current["id"],)
        ).fetchall()


class Feature(Input):
    featured: bool


@router.patch("/posts/{post_id}/featured")
def feature(post_id: int, body: Feature, current=Depends(user)):
    with connection() as db:
        owns_post(db, post_id, current, lock=True)
        db.execute(
            "UPDATE posts SET details=jsonb_set(details,'{featured}',%s) WHERE id=%s",
            (Jsonb(body.featured), post_id),
        )
    return {"ok": True}
