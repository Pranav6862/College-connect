"""
Hybrid candidate ranking for a project role.

Pipeline, in order:

  1. Extract keywords from the project text with KeyBERT.
  2. Embed the project text and the candidate profile with all-MiniLM-L6-v2.
     Each text becomes a 384-number vector.
  3. Compare the two vectors with cosine similarity. This measures meaning, so
     "built a React dashboard" is close to "frontend developer".
  4. Score four more factors from stored records: declared skills, role fit,
     weekly availability and recorded activity.
  5. Combine the factors with the weights in WEIGHTS.

Everything runs on the CPU with local models. There is no external AI service
and no collaborative filtering.

Two deliberate rules:

  * A factor with no data is dropped and the remaining weights are renormalised
    (`active` below). A student with no activity record is not punished for it;
    they simply are not scored on experience.
  * Declared skills are self-reported. The explanation always says so, and a
    high score is a matching hint, never a claim of verified expertise.
"""

import os
import re
from functools import lru_cache
from pathlib import Path

import numpy as np
from sklearn.metrics.pairwise import cosine_similarity

WEIGHTS = {
    "semantic": 0.35,
    "skills": 0.30,
    "role": 0.15,
    "availability": 0.15,
    "experience": 0.05,
}
MODEL_NAME = "sentence-transformers/all-MiniLM-L6-v2"


def skills(value):
    values = value if isinstance(value, list) else str(value or "").split(",")
    return {str(s).strip().casefold() for s in values if str(s).strip()}


@lru_cache(maxsize=1)
def model():
    import torch

    torch.set_num_threads(2)
    from sentence_transformers import SentenceTransformer

    return SentenceTransformer(
        MODEL_NAME,
        device="cpu",
        cache_folder=os.getenv("MODEL_CACHE", str(Path.home() / ".cache" / "college-connect-models")),
    )


@lru_cache(maxsize=1)
def extractor():
    from keybert import KeyBERT

    return KeyBERT(model=model())


@lru_cache(maxsize=512)
def embedding(text):
    return model().encode([text], normalize_embeddings=True)


@lru_cache(maxsize=256)
def extract_keywords(text):
    return [
        {"phrase": k, "relevance": float(v)}
        for k, v in extractor().extract_keywords(
            text, keyphrase_ngram_range=(1, 2), stop_words="english", top_n=6
        )
    ]


def hours(value):
    if isinstance(value, (int, float)):
        return max(0, float(value))
    found = re.findall(r"\d+(?:\.\d+)?", str(value or ""))
    return max(map(float, found)) if found else None


def rank_pair(profile, project, role=None):
    role = role or (project.get("roles") or [""])[0]
    config = project.get("roleRequirements", {}).get(role, {})
    required = skills(config.get("required", project.get("skills", [])))
    desired = skills(config.get("desired", project.get("desiredSkills", []))) - required
    declared = skills(profile.get("skills", []))
    posts = [p for p in profile.get("posts", []) if p.get("recommendationUse", True)]
    unique = {
        str((p.get("title"), p.get("description"), p.get("skills"))): p for p in posts
    }
    posts = list(unique.values())[:30]
    participation = profile.get("participation", [])[:20]
    # Label source types in bounded texts; do not insert names or private contact data.
    text = " ".join(
        [str(profile.get(k, "") or "") for k in ["course", "bio", "interests", "role"]]
    )
    text += " Self-declared skills: " + ", ".join(sorted(declared)) if declared else ""
    for post in posts:
        text += (
            " Source intent "
            + str(post.get("intent", "activity"))
            + ": "
            + str(post.get("title", ""))[:160]
            + " "
            + str(post.get("description", ""))[:500]
        )
    for review in profile.get("reviews", []):
        text += (
            " Reviewed "
            + str(review.get("destination", "interest"))
            + " interest: "
            + str(review.get("reviewed_skill", ""))
        )
    for p in participation:
        text += (
            " Recorded contribution: "
            + str(p.get("role", ""))
            + " "
            + str(p.get("contribution", ""))[:400]
        )
    target = f"{project.get('title','')} {project.get('summary','')} Role: {role}. Required skills: {', '.join(sorted(required))}"
    parts = {}
    reasons = []
    limitations = []
    if text.strip():
        vectors = np.concatenate([embedding(text[:12000]), embedding(target[:6000])])
        if vectors.shape[1] != 384:
            raise ValueError("Unexpected embedding dimension")
        parts["semantic"] = float(
            np.clip(cosine_similarity(vectors[:1], vectors[1:])[0, 0], 0, 1)
        )
    if required or desired:
        parts["skills"] = (len(required & declared) + 0.5 * len(desired & declared)) / (
            len(required) + 0.5 * len(desired)
        )
        if required & declared:
            reasons.append(
                "Self-declared matching skills: "
                + ", ".join(sorted(required & declared))
            )
        if required - declared:
            limitations.append(
                "Not self-declared: " + ", ".join(sorted(required - declared))
            )
    preferred = str(profile.get("role", "")).strip().casefold()
    if preferred and role:
        a = set(re.findall(r"[a-z]+", preferred))
        b = set(re.findall(r"[a-z]+", role.casefold()))
        parts["role"] = (
            1.0 if preferred == role.casefold() else len(a & b) / max(1, len(a | b))
        )
        if parts["role"] >= 0.5:
            reasons.append("Preferred role aligns with " + role)
    available = hours(profile.get("availability"))
    needed = hours(project.get("availability"))
    if available is not None and needed is not None and needed > 0:
        parts["availability"] = min(1.0, available / needed)
        (reasons if available >= needed else limitations).append(
            "Weekly availability "
            + (
                "upper estimate covers the requested upper estimate; confirm schedule"
                if available >= needed
                else "upper estimate is below the requested upper estimate"
            )
        )
    else:
        limitations.append("Availability needs confirmation")
    evidence = [
        p
        for p in posts
        if p.get("intent", "activity") in ("activity", "teaching")
        and skills(p.get("skills", [])) & required
    ]
    relevant = [p for p in participation if skills(p.get("skills", [])) & required]
    if evidence or relevant:
        parts["experience"] = min(
            1.0, (0.35 * min(2, len(evidence))) + (0.5 * min(2, len(relevant)))
        )
        reasons.append(
            f"{len(evidence)} relevant activity source(s), {len(relevant)} recorded participation source(s); not verified expertise"
        )
    else:
        limitations.append(
            "No relevant activity record; experience weight omitted for cold-start ranking"
        )
    # Only the factors we actually measured; their weights are rescaled to sum
    # to 1 so a missing factor cannot lower or raise the total score.
    total_weight = sum(WEIGHTS[name] for name in parts)
    active = {name: WEIGHTS[name] / total_weight for name in parts}
    score = sum(parts[name] * active[name] for name in parts) if parts else 0.0
    keywords = extract_keywords(target)
    return {
        "score": round(score, 6),
        "factorTotal": len(WEIGHTS),
        "components": {k: round(v, 6) for k, v in parts.items()},
        "weights": active,
        "reasons": reasons,
        "limitations": limitations,
        "role": role,
        "keywords": keywords,
        "sourcePostIds": [p.get("id") for p in evidence],
        "model": MODEL_NAME,
        "dimensions": 384,
        "policy": "hybrid-v1; missing factors renormalized; declared skills are not verified",
    }
