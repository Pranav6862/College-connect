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
