"""
GitHub repository metadata.

Reads a public repository's description, primary language, topics and README so a
project or activity can show what it actually is, and so the suggested skills come
from real repository data instead of a free-text field nobody reads back.

Design rules:

  * Public repositories only. No token is stored, so nothing here can leak a
    credential or reach a private repository.
  * Every result is cached in the database. GitHub allows 60 unauthenticated
    requests per hour per IP, so the cache is not an optimisation, it is what
    makes the feature usable at all.
  * Failures are ordinary states, not exceptions. A deleted repository, a private
    repository and a rate-limited request all produce a readable message and no
    crash.
  * Suggested skills are never written to a profile. They are returned for the
    student to confirm; only an explicit accept call copies them into
    profile_skills.
"""

from __future__ import annotations

import base64
import json
import os
import re
import urllib.error
import urllib.request

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from .auth import user
from .db import connection

router = APIRouter(prefix="/api", tags=["GitHub"])

API = "https://api.github.com/repos/{owner}/{repo}"
CACHE_HOURS = 24
TIMEOUT = 6

# A GitHub repository URL in any of the shapes people paste.
PATTERN = re.compile(
    r"^https?://(?:www\.)?github\.com/([A-Za-z0-9_.-]{1,39})/([A-Za-z0-9_.-]{1,100})"
    r"(?:/(?:tree|blob)/[^?#]*)?/?(?:[?#].*)?$"
)

LANGUAGE_SKILLS = {
    "Python": "Python", "JavaScript": "JavaScript", "TypeScript": "TypeScript",
    "Java": "Java", "C#": "C#", "C++": "C++", "C": "C", "Go": "Go", "Rust": "Rust",
    "Ruby": "Ruby", "PHP": "PHP", "Swift": "Swift", "Kotlin": "Kotlin",
    "Dart": "Dart", "Shell": "Shell", "HTML": "HTML", "CSS": "CSS",
    "Jupyter Notebook": "Jupyter", "SQL": "SQL", "Vue": "Vue", "SCSS": "SCSS",
}

TOPIC_SKILLS = {
    "react": "React", "vue": "Vue", "angular": "Angular", "nextjs": "Next.js",
    "nodejs": "Node.js", "express": "Express", "fastapi": "FastAPI",
    "django": "Django", "flask": "Flask", "postgresql": "PostgreSQL",
    "postgres": "PostgreSQL", "mysql": "MySQL", "mongodb": "MongoDB",
    "docker": "Docker", "kubernetes": "Kubernetes", "tensorflow": "TensorFlow",
    "pytorch": "PyTorch", "scikit-learn": "scikit-learn", "machine-learning": "Machine learning",
    "nlp": "Natural language processing", "tailwindcss": "Tailwind CSS",
    "graphql": "GraphQL", "redis": "Redis", "aws": "AWS", "git": "Git",
}


class RepoInput(BaseModel):
    url: str = Field(min_length=1, max_length=300)


def parse(url: str):
    """Return (owner, repo) for a GitHub URL, or None if it is not one."""
    match = PATTERN.match(url.strip())
    if not match:
        return None
    owner, repo = match.group(1), match.group(2)
    if repo.endswith(".git"):
        repo = repo[:-4]
    return owner, repo


def _get(url, raw=False):
    """One GitHub API call. Returns (status, payload)."""
    headers = {
        "Accept": "application/vnd.github+json",
        "User-Agent": "college-connect",
    }
    token = os.getenv("GITHUB_TOKEN", "").strip()
    if token:
        headers["Authorization"] = "Bearer " + token
    request = urllib.request.Request(url, headers=headers)
    try:
        with urllib.request.urlopen(request, timeout=TIMEOUT) as response:
            if raw:
                return response.status, response.read().decode("utf-8", "replace")
            return response.status, json.loads(response.read().decode())
    except urllib.error.HTTPError as error:
        return error.code, None
    except (urllib.error.URLError, TimeoutError, ValueError):
        return 0, None


def suggest_skills(language, topics):
    """Map a repository's language and topics onto readable skill names."""
    out = []
    if language and language in LANGUAGE_SKILLS:
        out.append(LANGUAGE_SKILLS[language])
    for topic in topics:
        name = TOPIC_SKILLS.get(topic.lower())
        if name and name not in out:
            out.append(name)
    return out


def fetch(owner, repo):
    """Fetch and normalise one repository. Never raises."""
    status, meta = _get(API.format(owner=owner, repo=repo))
    if status == 404:
        return {"state": "not_found", "detail": "Repository not found, or it is private."}
    if status in (403, 429):
        return {"state": "rate_limited", "detail": "GitHub rate limit reached. Try again later."}
    if status == 0:
        return {"state": "unreachable", "detail": "Could not reach GitHub."}
    if status != 200 or not isinstance(meta, dict):
        return {"state": "error", "detail": "GitHub returned an unexpected response."}

    readme = ""
    readme_url = API.format(owner=owner, repo=repo) + "/readme"
    code, text = _get(readme_url, raw=True)
    if code == 200 and text:
        # Without an Accept header for raw media the contents endpoint answers with
        # JSON describing the file. Decode it so the cache holds text, not metadata.
        try:
            payload = json.loads(text)
            if isinstance(payload, dict) and "content" in payload:
                data = base64.b64decode(payload["content"]).decode("utf-8", "replace")
            else:
                data = text
        except (ValueError, TypeError):
            data = text
        readme = data[:4000]

    topics = meta.get("topics") or []
    language = meta.get("language")
    return {
        "state": "ok",
        "owner": owner,
        "repo": repo,
        "full_name": meta.get("full_name") or f"{owner}/{repo}",
        "description": meta.get("description") or "",
        "language": language or "",
        "topics": topics[:12],
        "stars": meta.get("stargazers_count", 0),
        "forks": meta.get("forks_count", 0),
        "url": meta.get("html_url") or f"https://github.com/{owner}/{repo}",
        "readme": readme,
        "suggested_skills": suggest_skills(language, topics),
    }


def cached(owner, repo):
    """Return the cached row if it is still fresh."""
    with connection() as db:
        row = db.execute(
            "SELECT * FROM github_repos WHERE owner=%s AND repo=%s "
            "AND fetched_at > now() - interval '%s hours'",
            (owner, repo, CACHE_HOURS),
        ).fetchone()
    return row


def store(owner, repo, data):
    with connection() as db:
        db.execute(
            """INSERT INTO github_repos(owner,repo,full_name,description,language,topics,
                                        stars,forks,html_url,readme,state,fetched_at)
               VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,now())
               ON CONFLICT(owner,repo) DO UPDATE SET
                 full_name=excluded.full_name, description=excluded.description,
                 language=excluded.language, topics=excluded.topics,
                 stars=excluded.stars, forks=excluded.forks, html_url=excluded.html_url,
                 readme=excluded.readme, state=excluded.state, fetched_at=now()""",
            (
                owner, repo, data.get("full_name", f"{owner}/{repo}"),
                data.get("description", ""), data.get("language", ""),
                data.get("topics", []), data.get("stars", 0), data.get("forks", 0),
                data.get("url", f"https://github.com/{owner}/{repo}"),
                data.get("readme", ""), data["state"],
            ),
        )


def shaped(row, cached):
    """The response shape for a cached repository.

    One function, used by both the lookup and the project endpoint, so the two
    cannot drift apart.
    """
    topics = list(row["topics"])
    return {
        "state": row["state"],
        "owner": row["owner"],
        "repo": row["repo"],
        "full_name": row["full_name"],
        "description": row["description"],
        "language": row["language"],
        "topics": topics,
        "stars": row["stars"],
        "forks": row["forks"],
        "url": row["html_url"],
        "readme": row["readme"],
        "suggested_skills": suggest_skills(row["language"], topics),
        "cached": cached,
    }


def resolve(url):
    """Cached lookup for a repository URL. Returns None when the URL is not GitHub."""
    parsed = parse(url)
    if not parsed:
        return None
    owner, repo = parsed
    row = cached(owner, repo)
    if row:
        return shaped(row, cached=True)
    data = fetch(owner, repo)
    store(owner, repo, data)
    data["cached"] = False
    return data


@router.post("/github/preview")
def preview(body: RepoInput, current=Depends(user)):
    """Look up one repository. Returns state 'ok' or a readable reason."""
    if not parse(body.url):
        raise HTTPException(422, "Not a GitHub repository URL")
    result = resolve(body.url)
    if isinstance(result, dict) and result.get("state") == "ok":
        result.pop("readme", None)  # the README stays server side; it is long
    return result


@router.get("/projects/{pid}/repository")
def project_repository(pid: int, current=Depends(user)):
    """Repository metadata for a project, looked up from its stored link."""
    with connection() as db:
        row = db.execute(
            "SELECT details->>'url' AS url FROM projects WHERE id=%s AND college_id=%s",
            (pid, current["college_id"]),
        ).fetchone()
    if not row:
        raise HTTPException(404, "Project not found")
    if not row["url"]:
        return {"state": "none"}
    result = resolve(row["url"])
    if result is None:
        return {"state": "none", "url": row["url"]}
    result.pop("readme", None)
    return result
