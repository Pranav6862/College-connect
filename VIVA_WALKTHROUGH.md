# Viva walkthrough — module by module

How to explain each part of College Connect to a guide or examiner, with the file
to open for each answer. The longer system description is `PROJECT_GUIDE.md`;
this page is the short version to rehearse.

---

## 1. The 30-second overview

College Connect helps students and faculty find project collaborators. A project
owner publishes a requirement with roles and skills, students apply, the owner
accepts, and accepted students become team members. AI ranks which candidates
suit a role and explains why, so the owner can judge the recommendation.

The system has three layers: a React browser app (`src/`), a FastAPI server
(`backend/app/`) and PostgreSQL. The browser never touches the database directly.

---

## 2. The questions you will be asked

### "How does sign-up work?"

Open `src/hooks/useAccountAccess.js` then `backend/app/auth.py`.

1. The form checks name, email and password length for instant feedback.
2. `POST /api/auth/register` repeats the same checks on the server. The server
   check is the one that matters.
3. The password is hashed with PBKDF2-HMAC-SHA256, 210,000 iterations and a
   random salt. The database stores `salt:hash`, never the password.
4. A random session token is created. Only its SHA-256 digest is stored in the
   `sessions` table, and the raw token goes to the browser in an **HttpOnly**
   cookie, which JavaScript cannot read.
5. A public sign-up always creates a `student`. It cannot choose its own role.

### "How do you stop one student opening the admin page?"

Open `src/AppRoutes.jsx` and `backend/app/auth.py`.

There are two checks on purpose:

* `canOpenRoute()` hides the page in the browser.
* `require_role()` rejects the request on the server.

The server check is the real security boundary. `checks/role-reload-guard.mjs`
proves a student who types `/admin`, even after a hard reload, gets the denied
page and a `403` from the API.

### "What is CSRF and where is it handled?"

A cookie is sent automatically by the browser, so another website could trigger a
request. Every non-GET request therefore has to repeat a CSRF token in the
`X-CSRF-Token` header, which another site cannot read. `src/services/api.js`
attaches it; `backend/app/auth.py` verifies it.

### "Where is the AI?"

Open `backend/app/recommendations.py`. It is a classic NLP pipeline, all local:

| Step | Technique | Why |
|---|---|---|
| Keywords | KeyBERT | Finds the important terms in a project description |
| Meaning | SentenceTransformers `all-MiniLM-L6-v2` | Turns text into a 384-number vector |
| Comparison | scikit-learn cosine similarity | Measures how close two vectors are |
| Combination | Custom weighted sum | Adds structured facts the text does not contain |

The five factors are semantic similarity, declared skills, role fit, availability
and recorded activity. A factor with no data is dropped and the remaining weights
are rescaled, so a new student with no activity history is not penalised.

### "Why is the score not just the text similarity?"

Because meaning alone misses hard facts. A candidate can write about frontend
work but have no availability this month. The hybrid score fixes that, and each
factor is returned separately so the UI can explain the ranking rather than show
one unexplainable number.

### "Is the recommendation proof the student is good?"

No, and the response says so. Declared skills are self-reported, and the
explanation lists them as declared. The score is a matching hint, not a measure
of ability. The API returns `limitations` alongside `reasons`.

### "How do you prove two acceptances cannot overfill a role?"

Open `backend/app/projects.py`. Capacity is re-checked inside a transaction with a
row lock, so a second simultaneous acceptance sees the updated count and is
rejected.

### "How is faculty reporting private?"

Open `backend/app/reports.py`. Faculty see aggregate numbers only. Any group
smaller than five is suppressed, so an individual student cannot be identified
from the report or the CSV.

---

## 3. Where each feature lives

| Feature | Frontend | Backend |
|---|---|---|
| Sign in / sign up | `pages/Account.jsx`, `hooks/useAccountAccess.js`, `components/account/AccountForm.jsx` | `auth.py` |
| Dashboard | `pages/Dashboard.jsx`, `components/DashboardHero.jsx` | — |
| Discover projects | `pages/discover/ExploreProjects.jsx` | `projects.py` |
| Project detail | `pages/discover/ProjectDetail.jsx` | `projects.py`, `ai.py` |
| Find teammates | `pages/discover/FindTeammates.jsx` | `profiles.py` |
| My posts | `pages/workspace/MyPosts.jsx` | `profiles.py` |
| My applications | `pages/workspace/MyApplications.jsx` | `projects.py` |
| My teams | `pages/workspace/MyTeams.jsx` | `projects.py` |
| My profile | `pages/workspace/MyProfile.jsx` | `profiles.py` |
| Skill Exchange | `pages/workspace/SkillExchange.jsx` | `learning.py` |
| Workshops | `pages/Workshops.jsx` | `learning.py` |
| Skill gaps (student) | `pages/StudentSkillGaps.jsx` | `ai.py` |
| Skill gaps (faculty) | `pages/SkillGaps.jsx` | `reports.py` |
| Faculty workspace | `pages/manage/FacultyWorkspace.jsx` | `reports.py` |
| Admin console | `pages/manage/AdminConsole.jsx`, `components/AdminUsers.jsx` | `reports.py`, `manage.py` |
| Create / edit dialogs | `components/Forms.jsx` | per resource |
| File upload / download | `components/EvidenceFiles.jsx` | `files.py` |

Shared plumbing every screen relies on:

| File | Responsibility |
|---|---|
| `App.jsx` | The shell: role, layout, modals, toasts |
| `AppRoutes.jsx` | Every URL and the screen it opens |
| `hooks/useWorkspaceData.js` | Load, save and restore the workspace |
| `services/api.js` | One HTTP layer: CSRF, timeouts, errors |
| `services/workspaceApi.js` | Database rows → UI objects |
| `services/workspaceCatalog.js` | Which records a screen should show |
| `components/layout/` | Sidebar, header, mobile tab bar, toasts |

---

## 4. Quick demonstrations

| Show | Do this | Expected |
|---|---|---|
| Sign-up validation | Enter a 6-character password | Field message; nothing is sent |
| Duplicate email | Register the same email twice | "This email already has an account" |
| Session persistence | Sign in, then press F5 | Still signed in |
| Session security | Open DevTools → Application → Cookies | `cc_session` is HttpOnly |
| Role security | As a student, type `/admin` and reload | Restricted page, `403` from the API |
| Recommendations | Open a project as the owner | Ranked candidates with reasons |
| Skill gaps | Student opens a project's gap page | Required vs declared skills |
| Capacity rule | Accept applicants until the role is full | Further acceptance rejected |

---

## 5. Numbers worth knowing

| Item | Value |
|---|---|
| Embedding model | `all-MiniLM-L6-v2` |
| Vector size | 384 dimensions |
| Password hashing | PBKDF2-HMAC-SHA256, 210,000 iterations, random salt |
| Session storage | Digest only; HttpOnly cookie; CSRF on writes |
| Faculty report privacy | Groups under 5 suppressed |
| Test suites | 31 backend tests, 12 browser suites, 3 connected suites |
