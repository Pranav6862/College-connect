# Architecture diagrams

Five diagrams, all derived from the source tree. Plain black text on white, no colour, no
themes — so they render the same everywhere.

Every diagram exists in two forms:

| File | Purpose |
|---|---|
| `*.svg` | Renders in GitHub, in this preview, and in any browser |
| `*.drawio` | Opens in [diagrams.net](https://app.diagrams.net) or the draw.io desktop app for editing |

Both are written by `scripts/make_diagrams.py` from one layout model, so the picture and the
editable file cannot disagree.

```sh
python3 scripts/make_diagrams.py
```

## System architecture

![System architecture](diagrams/system-architecture.svg)

[Editable version](diagrams/system-architecture.drawio)

The GitHub box is no longer dashed: `backend/app/github.py` now reads public repository
metadata through the GitHub REST API, cached in `github_repos` for 24 hours. Regenerate
the diagrams with `python3 scripts/make_diagrams.py` after changing that behaviour.

## AI recommendation pipeline

![AI pipeline](diagrams/ai-pipeline.svg)

[Editable version](diagrams/ai-pipeline.drawio)

The model is loaded once and cached per process. Cold load is about 7.6 seconds; a warm
request is about 7 milliseconds.

## Database ER diagram

![Database ER diagram](diagrams/database-er.svg)

[Editable version](diagrams/database-er.drawio)

All 24 tables from `backend/sql/`. Dashed chips repeat a table that is defined in the Identity
column so that lines do not have to cross the whole page. Arrows point from the foreign key to
the row it references.

## Use cases

![Use cases](diagrams/use-cases.svg)

[Editable version](diagrams/use-cases.drawio)

The three roles in `users.role`. Authorisation is enforced on the server by `require_role()`;
the route guard in `AppRoutes.jsx` is a convenience for the interface only.

## Join request sequence

![Join request sequence](diagrams/join-request-sequence.svg)

[Editable version](diagrams/join-request-sequence.drawio)

Dashed arrows are responses. Both the project row and the application row are locked before the
decision is validated, which is what stops two faculty members accepting the last vacancy at the
same moment.
