# API reference

All 62 endpoints, generated from the route decorators in `backend/app/` at `67f9bbd`.

FastAPI also serves an interactive reference at **`/docs`** (Swagger UI) and a machine
readable schema at **`/openapi.json`** while the API is running. Both are generated from
the same decorators, so they cannot drift from this table.

## Authentication

- Endpoints marked **session** require a valid `cc_session` cookie.
- Every mutating request also requires the `X-CSRF-Token` header. The token is returned
  as `csrf` by `POST /api/auth/login` and by `GET /api/auth/session`.
- Endpoints marked **faculty** or **admin** call `require_role()` on the server. The
  guard in `AppRoutes.jsx` is a convenience for the UI only.

## Endpoints

| Module | Method | Path | Access | Handler |
|---|---|---|---|---|
| `ai` | `POST` | `/api/ai/compatibility` | session | `preview` |
| `ai` | `GET` | `/api/recommendations/projects` | session | `recommend_projects` |
| `ai` | `GET` | `/api/projects/{pid}/recommended-members` | session | `recommend_members` |
| `ai` | `GET` | `/api/projects/{pid}/my-skill-gaps` | session | `my_gaps` |
| `ai` | `POST` | `/api/ai/keywords` | session | `keywords` |
| `auth` | `POST` | `/api/auth/register` | public | `register` |
| `auth` | `POST` | `/api/auth/login` | public | `login` |
| `auth` | `GET` | `/api/auth/session` | session | `current_session` |
| `auth` | `POST` | `/api/auth/logout` | session | `logout` |
| `files` | `POST` | `/api/posts/{pid}/files` | session | `upload` |
| `files` | `GET` | `/api/files/{fid}` | session | `download` |
| `files` | `DELETE` | `/api/files/{fid}` | session | `remove` |
| `github` | `POST` | `/api/github/preview` | session | `preview` |
| `github` | `GET` | `/api/projects/{pid}/repository` | session | `project_repository` |
| `learning` | `GET` | `/api/exchanges` | session | `exchanges` |
| `learning` | `POST` | `/api/exchanges` | session | `create_exchange` |
| `learning` | `PUT` | `/api/exchanges/{eid}` | session | `edit_exchange` |
| `learning` | `DELETE` | `/api/exchanges/{eid}` | session | `delete_exchange` |
| `learning` | `POST` | `/api/exchanges/{eid}/connections` | session | `connect` |
| `learning` | `GET` | `/api/connections` | session | `connections` |
| `learning` | `PATCH` | `/api/connections/{cid}` | session | `decide_connection` |
| `learning` | `GET` | `/api/workshops` | session | `workshops` |
| `learning` | `POST` | `/api/workshops` | faculty · admin | `create_workshop` |
| `learning` | `PUT` | `/api/workshops/{wid}` | faculty · admin | `edit_workshop` |
| `learning` | `PATCH` | `/api/workshops/{wid}/status` | faculty · admin | `workshop_status` |
| `learning` | `POST` | `/api/workshops/{wid}/registration` | session | `register` |
| `learning` | `DELETE` | `/api/workshops/{wid}/registration` | session | `cancel_registration` |
| `learning` | `GET` | `/api/registrations` | session | `registrations` |
| `learning` | `POST` | `/api/workshops/{wid}/attendance/{uid}` | faculty · admin | `attendance` |
| `profiles` | `GET` | `/api/profile` | session | `profile` |
| `profiles` | `PUT` | `/api/profile` | session | `edit_profile` |
| `profiles` | `GET` | `/api/students` | session | `students` |
| `profiles` | `GET` | `/api/posts` | session | `posts` |
| `profiles` | `POST` | `/api/posts` | session | `create_post` |
| `profiles` | `PUT` | `/api/posts/{post_id}` | session | `edit_post` |
| `profiles` | `DELETE` | `/api/posts/{post_id}` | session | `delete_post` |
| `profiles` | `PUT` | `/api/posts/{post_id}/review` | session | `review` |
| `profiles` | `GET` | `/api/profile/reviews` | session | `reviews` |
| `profiles` | `PATCH` | `/api/posts/{post_id}/featured` | session | `feature` |
| `projects` | `GET` | `/api/projects` | session | `all_projects` |
| `projects` | `POST` | `/api/projects` | session | `create` |
| `projects` | `PATCH` | `/api/projects/{pid}/status` | session | `project_status` |
| `projects` | `POST` | `/api/projects/{pid}/applications` | student | `apply` |
| `projects` | `GET` | `/api/applications` | session | `applications` |
| `projects` | `PATCH` | `/api/applications/{aid}` | session | `decide_application` |
| `projects` | `POST` | `/api/projects/{pid}/invitations` | session | `invite` |
| `projects` | `GET` | `/api/invitations` | session | `invitations` |
| `projects` | `PATCH` | `/api/invitations/{iid}` | session | `decide_invitation` |
| `projects` | `GET` | `/api/teams` | session | `teams` |
| `projects` | `POST` | `/api/projects/{pid}/completion` | session | `complete` |
| `projects` | `POST` | `/api/projects/{pid}/updates` | session | `team_update` |
| `projects` | `DELETE` | `/api/projects/{pid}` | session | `delete_project` |
| `projects` | `PUT` | `/api/projects/{pid}` | session | `edit_project` |
| `reports` | `GET` | `/api/faculty/skill-gaps` | faculty · admin | `faculty_gaps` |
| `reports` | `GET` | `/api/notifications` | session | `notifications` |
| `reports` | `POST` | `/api/notifications/read` | session | `read_notifications` |
| `reports` | `GET` | `/api/admin/users` | admin | `admin_users` |
| `reports` | `PATCH` | `/api/admin/users/{uid}/role` | admin | `role_change` |
| `reports` | `POST` | `/api/reports` | session | `report` |
| `reports` | `GET` | `/api/admin/reports` | admin | `reports` |
| `reports` | `PATCH` | `/api/admin/reports/{rid}` | admin | `resolve` |
| `reports` | `POST` | `/api/admin/reports/{rid}/moderation` | admin | `moderate` |

## Rate limits

| Action | Limit | Window | Scope |
|---|---|---|---|
| Register | 30 | 900 s | per IP |
| Login | 60 | 900 s | per IP |
| Any AI endpoint | 20 | 60 s | per user |

Limits are held in memory in a single process: they reset on restart and are not shared
between workers. See `backend/app/rate_limit.py`.

## Diagrams

See [`docs/diagrams/`](diagrams/) — system architecture, AI pipeline, database ER,
use cases and the join-request sequence. Each has a `.drawio` file that opens in
[diagrams.net](https://app.diagrams.net) and an `.svg` that renders anywhere.
