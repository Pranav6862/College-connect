from backend.app.recommendations import rank_pair, model


def test_real_embeddings_hybrid_and_cold_start():
    project = {
        "title": "Energy sensors",
        "summary": "Collect campus sensor readings with Python and IoT.",
        "skills": ["Python", "IoT"],
        "roles": ["IoT developer"],
        "availability": "4–6 hours / week",
    }
    post = {
        "id": 1,
        "title": "My sensor experiment",
        "description": "Logged Arduino sensor readings using Python.",
        "skills": "Python, IoT",
    }
    student = {
        "skills": ["Python"],
        "role": "IoT developer",
        "interests": "Sustainability and embedded systems",
        "availability": "6 hours / week",
        "posts": [post],
    }
    result = rank_pair(student, project)
    assert model().encode(["Test"]).shape == (1, 384)
    assert 0 <= result["score"] <= 1
    assert all(0 <= x <= 1 for x in result["components"].values())
    assert abs(sum(result["weights"].values()) - 1) < 1e-9
    assert result["keywords"] and result["sourcePostIds"] == [1]
    repeated = rank_pair({**student, "posts": [post] * 10}, project)
    assert repeated["components"] == result["components"]
    newcomer = rank_pair(
        {
            "role": "IoT developer",
            "interests": "Learning sensors",
            "availability": "6 hours / week",
        },
        project,
    )
    assert "experience" not in newcomer["weights"]
    assert abs(sum(newcomer["weights"].values()) - 1) < 1e-9
    assert newcomer["score"] >= 0


def test_empty_and_learning_only_profiles_do_not_gain_experience():
    project = {
        "title": "Python sensor charts",
        "summary": "Build sensor data visualizations",
        "roles": ["Developer"],
        "skills": ["Python"],
    }
    result = rank_pair({}, project)
    assert "semantic" not in result["components"]
    assert "experience" not in result["components"]
    assert result["score"] == 0
    learning = {
        "id": 2,
        "title": "Want to learn Python",
        "description": "I am looking for Python help",
        "skills": ["Python"],
        "intent": "want-to-learn",
    }
    result = rank_pair({"posts": [learning]}, project)
    assert "semantic" in result["components"]
    assert "experience" not in result["components"]
    assert result["sourcePostIds"] == []


# --- Eligibility gate -------------------------------------------------------
# A candidate may only be recommended when they can evidence a skill the role
# asks for. Names, course titles and bio are not evidence.

from backend.app.recommendations_eligibility import eligible, required_for

ROLE_PROJECT = {
    "title": "React dashboard",
    "summary": "Build an accessible dashboard with charts.",
    "skills": ["React"],
    "roles": ["Frontend"],
    "roleRequirements": {
        "Frontend": {"required": ["React", "JavaScript"], "desired": ["CSS"]}
    },
}


def test_empty_profile_is_not_eligible():
    assert eligible({}, ROLE_PROJECT, "Frontend") is False
    assert eligible({"skills": []}, ROLE_PROJECT, "Frontend") is False


def test_course_name_alone_is_not_evidence():
    """Requirement 2: a course title must not create a match."""
    profile = {
        "course": "Computer Science",
        "bio": "Interested in React dashboards and JavaScript",
        "interests": "Web development",
        "role": "Frontend developer",
    }
    assert eligible(profile, ROLE_PROJECT, "Frontend") is False


def test_one_matching_declared_skill_is_eligible():
    assert eligible({"skills": ["React"]}, ROLE_PROJECT, "Frontend") is True


def test_matching_is_case_insensitive_and_ignores_whitespace():
    assert eligible({"skills": ["  react "]}, ROLE_PROJECT, "Frontend") is True


def test_desired_skill_counts_but_unrelated_skill_does_not():
    assert eligible({"skills": ["CSS"]}, ROLE_PROJECT, "Frontend") is True
    assert eligible({"skills": ["Gardening"]}, ROLE_PROJECT, "Frontend") is False


def test_want_to_learn_post_is_not_evidence():
    """A learner listing React is asking for help, not offering it."""
    profile = {
        "posts": [
            {"intent": "want-to-learn", "title": "Learning React", "skills": ["React"]}
        ]
    }
    assert eligible(profile, ROLE_PROJECT, "Frontend") is False


def test_activity_post_and_contribution_are_evidence():
    post = {"intent": "activity", "title": "Built a dashboard", "skills": ["React"]}
    assert eligible({"posts": [post]}, ROLE_PROJECT, "Frontend") is True
    contribution = {"role": "Developer", "contribution": "Chart work", "skills": ["JavaScript"]}
    assert eligible({"participation": [contribution]}, ROLE_PROJECT, "Frontend") is True


def test_role_falls_back_to_project_skills():
    """A project with no per-role requirements still gates on its own skills."""
    bare = {"title": "Sensors", "skills": ["Python"], "roles": ["Developer"]}
    assert required_for(bare, "Developer") == {"python"}
    assert eligible({"skills": ["Python"]}, bare, "Developer") is True
    assert eligible({"skills": ["React"]}, bare, "Developer") is False


def test_ineligible_candidates_are_excluded_from_the_endpoint(account):
    """The empty and course-only newcomer must not be recommended at all."""
    owner, _ = account("owner-gate@test.edu")
    project = owner.post("/api/projects", json={
        "title": "React dashboard",
        "summary": "Build a dashboard.",
        "category": "Web",
        "skills": ["React"],
        "capacity": 4,
        "roles": [{"name": "Frontend", "required_skills": ["React", "JavaScript"],
                   "desired_skills": ["CSS"], "vacancies": 2}],
    }).json()

    empty, empty_id = account("empty-gate@test.edu")
    course_only, course_id = account("course-gate@test.edu")
    course_only.put("/api/profile", json={"name": "course-gate",
                                          "course": "Computer Science", "skills": []})
    skilled, skilled_id = account("skilled-gate@test.edu")
    skilled.put("/api/profile", json={"name": "skilled-gate", "course": "Computer Science",
                                      "skills": ["React"]})
    unrelated, unrelated_id = account("unrelated-gate@test.edu")
    unrelated.put("/api/profile", json={"name": "unrelated-gate", "skills": ["Gardening"]})

    rows = owner.get(f"/api/projects/{project['id']}/recommended-members").json()
    returned = {r["student_id"] for r in rows}
    assert skilled_id in returned
    assert empty_id not in returned
    assert course_id not in returned
    assert unrelated_id not in returned
    # The eligible student keeps the full hybrid explanation.
    match = next(r for r in rows if r["student_id"] == skilled_id)
    assert {"score", "components", "weights", "reasons", "limitations"} <= set(match)
    assert abs(sum(match["weights"].values()) - 1) < 1e-9


def test_no_eligible_candidates_returns_empty_list(account):
    """Requirement 5: nobody qualifies -> an empty list, not zero scores."""
    owner, _ = account("owner-none@test.edu")
    project = owner.post("/api/projects", json={
        "title": "Rust systems work",
        "summary": "Low level systems programming.",
        "category": "Systems",
        "skills": ["Rust"],
        "capacity": 2,
        "roles": [{"name": "Systems", "required_skills": ["Rust"], "vacancies": 1}],
    }).json()
    newcomer, _ = account("newcomer-none@test.edu")
    newcomer.put("/api/profile", json={"name": "newcomer-none",
                                       "course": "Computer Science", "skills": []})
    assert owner.get(f"/api/projects/{project['id']}/recommended-members").json() == []


def test_unavailable_student_is_still_filtered_out(account):
    """Requirement 4: the existing availability filter keeps working."""
    owner, _ = account("owner-avail@test.edu")
    project = owner.post("/api/projects", json={
        "title": "Python tooling",
        "summary": "Small Python tools.",
        "category": "Tools",
        "skills": ["Python"],
        "capacity": 2,
        "roles": [{"name": "Developer", "required_skills": ["Python"], "vacancies": 1}],
    }).json()
    away, away_id = account("away-avail@test.edu")
    away.put("/api/profile", json={"name": "away-avail", "skills": ["Python"],
                                   "open_to_projects": False})
    rows = owner.get(f"/api/projects/{project['id']}/recommended-members").json()
    assert away_id not in {r["student_id"] for r in rows}


def test_eligible_student_ranking_is_unchanged():
    """Requirement 3: scores for eligible students are untouched by the gate."""
    profile = {"skills": ["React"], "role": "Frontend", "availability": "6 hours / week",
               "course": "Computer Science"}
    before = rank_pair(profile, ROLE_PROJECT, "Frontend")
    assert eligible(profile, ROLE_PROJECT, "Frontend") is True
    after = rank_pair(profile, ROLE_PROJECT, "Frontend")
    assert before["score"] == after["score"]
    assert before["components"] == after["components"]


def test_unscoped_project_requires_evidence_but_not_a_specific_skill():
    """A requirement naming no skills must not be permanently unmatchable."""
    bare = {"title": "Open ended", "skills": [], "roles": ["Helper"]}
    assert required_for(bare, "Helper") == set()
    assert eligible({"skills": ["Python"]}, bare, "Helper") is True
    assert eligible({}, bare, "Helper") is False
    assert eligible({"course": "Computer Science"}, bare, "Helper") is False
