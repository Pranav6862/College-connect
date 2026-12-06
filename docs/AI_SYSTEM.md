# AI and recommendation system

How College Connect decides who to recommend for a project, and what the system does not do. Every statement here is traceable to the code that implements it.

The implementation lives in `backend/app/recommendations.py` and `backend/app/ai.py`.

## Summary

Recommendations are produced by a **hybrid ranking function** that combines pretrained semantic embeddings with structured compatibility scoring. It is not a trained predictive model, and it does not learn from historical team outcomes.

Five factors are combined with fixed weights:

| Factor | Weight | Source |
|---|---|---|
| Semantic similarity | 0.35 | Cosine similarity between project and profile embeddings |
| Skills compatibility | 0.30 | Overlap between required skills and declared skills |
| Role compatibility | 0.15 | Candidate's preferred role against the requested role |
| Availability | 0.15 | Weekly hours against the role requirement |
| Experience | 0.05 | Recorded activity and participation |

These weights are defined once in `recommendations.py` as `WEIGHTS` and sum to 1.0. They are hand-chosen defaults, not empirically calibrated.

## Embeddings

`sentence-transformers/all-MiniLM-L6-v2` converts project text and profile text into vectors. The model name is set in `recommendations.py:41` as `MODEL_NAME`.

- Each text becomes a **384-dimension** vector. The code enforces this: if the model ever returned a different width, `recommendations.py` raises rather than scoring silently.
- The model runs on the CPU. No GPU is required.
- It is loaded lazily on first use and cached for the lifetime of the process (`@lru_cache`). API startup does not load it, so a request that never touches recommendations never pays the memory cost.
- The weights are downloaded once (about 88 MB) into the directory named by `MODEL_CACHE`.

Because the model is pretrained, no training data, no labelled examples and no fine-tuning are involved.

## Keyword extraction

KeyBERT pulls candidate keyphrases from project descriptions and profile text. It is imported lazily inside `extractor()` in `recommendations.py`.

KeyBERT here is a **suggestion tool, not a scoring input**. Extracted phrases are returned alongside a recommendation so a project author can see which topics drove the match. They do not silently modify anyone's skills: a student's declared skills only change when the student accepts a suggestion.

## Scoring

`rank_pair(profile, project, role)` in `recommendations.py:92` returns a dictionary containing `score`, `components`, `weights`, `reasons`, `limitations`, `keywords`, `model`, `dimensions` and `policy`.

### Cosine similarity

`sklearn.metrics.pairwise.cosine_similarity` compares the two embeddings. The result is clipped to the range 0–1 so a negative correlation cannot depress a score below zero.

### Missing factors are renormalised

If a factor has no data, it is dropped and the remaining weights are rescaled to sum to 1:

```python
total_weight = sum(WEIGHTS[name] for name in parts)
active = {name: WEIGHTS[name] / total_weight for name in parts}
score = sum(parts[name] * active[name] for name in parts) if parts else 0.0
```

This matters. A new student with no recorded activity scores on the factors that exist rather than being penalised for the one that does not.

Worked example: with only semantic similarity (0.90) and skills (0.80) available, the renormalised weights become 0.538 and 0.462, giving **0.854**. Applying the base weights to the same inputs would have given 0.555 — nearly a third lower.

**The consequence is worth stating plainly.** Two students with the same final score may have been scored on different factor sets and are therefore not directly comparable. The response always reports `weights`, so the caller can see which factors were actually used.

### Explanation

Every result carries `reasons` and `limitations`. `reasons` records what contributed, for example:

> Self-declared matching skills: postgresql, python

`limitations` records what was missing or weak, for example:

> No relevant activity record; experience weight omitted for cold-start ranking

The interface renders both in `MatchExplanation` (`src/components/LiveRecommendations.jsx`), together with an explicit note that the number describes compatibility, not ability or probability.

## What the system does not do

- It does not train or fine-tune a model.
- It does not use a graph neural network, collaborative filtering, or a neural network trained on historical team success.
- It does not predict whether a team will succeed.
- It does not verify that a student actually has a skill. Declared skills are self-reported, and the API says so in its `policy` field.
- It does not treat workshop attendance or recorded contributions as certified proficiency. These are declared participation records.

## Skill-gap analysis

Separate from member recommendations, and computed differently.

`GET /projects/{pid}/my-skill-gaps` compares a project role's requirements against the student's declared skills, reviewed signals and activity. It distinguishes:

- **required** skills, which the role needs
- **desired** skills, which strengthen an application

Each skill is classified as self-declared, currently learning, evidenced by activity, or not yet evidenced. The response also suggests scheduled workshops and skill-exchange partners that cover the missing skills, and sets `verified: false`.

The browser-side equivalent is `src/services/studentGapAnalysis.js`. Both sides handle required and desired skills.

## Endpoints

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/api/ai/compatibility` | Score one candidate against one project |
| `GET` | `/api/recommendations/projects` | Projects ranked for the current student |
| `GET` | `/api/projects/{pid}/recommended-members` | Students ranked for one project |
| `GET` | `/api/projects/{pid}/my-skill-gaps` | Skill gaps for the current student on one project |
| `POST` | `/api/ai/keywords` | Keyword candidates for author review |

All require an authenticated session. `/api/recommendations/projects` and the member ranking are bounded by `LIMIT 50` projects and `LIMIT 100` students so a single request cannot scan an entire institution.

Rate limiting applies: 20 AI requests per minute per user, held in memory. It resets when the process restarts.

## Known limits

- **Weights are defaults.** No offline evaluation, no fairness audit, no calibration against real outcomes.
- **Unbounded history.** Candidate selection is capped at 50 projects and 100 students. A department fits; a whole university would not.
- **Deletion is not retraining.** Hiding a post or removing a skill changes the next score, because scoring reads current data on every call. Nothing is cached between requests except the model itself.
- **No persisted embeddings.** The `embeddings` table exists but recommendations do not read from it; vectors are computed per request.
- **Memory.** Loading the model costs roughly 420 MB on top of the base application, about 546 MB in total. This is the reason the application does not fit inside a 512 MB free hosting tier.

## Reproducing these results

```sh
export TEST_DATABASE_URL='postgresql://USER:PASSWORD@127.0.0.1:5432/college_connect_test'
python -m pytest backend/tests/test_recommendations.py -q
```

`test_recommendations.py` exercises real embeddings against a real database, including cold-start profiles and profiles with no learning signal recorded, rather than mocking the model.
