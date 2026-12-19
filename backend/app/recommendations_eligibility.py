"""
Eligibility gate for member recommendations.

Scoring answers "how well does this person fit?". It cannot answer "does this
person fit at all?", because a missing factor is dropped and the remaining
weights are renormalised. That rule is right for ranking, but it means an empty
profile still receives a score: with only `skills` measured, a student who
declared nothing scores exactly 0.0 and is still returned. Add a course name and
the semantic factor produces a small non-zero score from generic wording such as
"Computer Science" matching almost any project text.

This module decides whether there is any evidence at all before a candidate is
scored or shown. Evidence means a skill the role asks for, found in a record the
student actually created:

  * a self-declared skill,
  * a skill on one of their recommendation-eligible posts,
  * a skill on a project they contributed to.

Names, course titles and free-text bio are deliberately excluded. They describe
what someone studies rather than what they can do, and they match nearly any
project text - exactly the noise this gate removes.

The gate only filters. Ranking for candidates that pass is untouched.
"""

from .recommendations import skills

# A "want-to-learn" post lists the skill its author is asking for help with, so
# it must never count as evidence of having that skill.
EVIDENCE_INTENTS = ("activity", "teaching")


def required_for(project, role):
    """Skills this role asks for, required first and desired as a fallback."""
    config = (project.get("roleRequirements") or {}).get(role, {})
    required = skills(config.get("required", project.get("skills", [])))
    desired = skills(config.get("desired", project.get("desiredSkills", []))) - required
    return required | desired


def evidenced(profile):
    """Skills backed by a post the student wrote or work they contributed to."""
    found = skills(profile.get("skills", []))
    for post in profile.get("posts", []):
        if post.get("intent", "activity") in EVIDENCE_INTENTS:
            found |= skills(post.get("skills", []))
    for contribution in profile.get("participation", []):
        found |= skills(contribution.get("skills", []))
    return found


def eligible(profile, project, role):
    """True when the student has evidence to offer this role.

    When the role asks for no skills at all, the requirement is unscoped, so any
    evidenced skill counts. Filtering such projects out entirely would leave
    them permanently unmatched, which is worse than ranking them on the other
    factors.
    """
    evidence = evidenced(profile)
    wanted = required_for(project, role)
    return bool(evidence) if not wanted else bool(evidence & wanted)
