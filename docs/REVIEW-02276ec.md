# Post-implementation review — commit `02276ec`

Reviewer scope: the 29 files in `02276ec` ("Stages 1–4: repository links, live
notifications, search, pagination, GitHub integration, security headers"), plus
everything those files touch. Priority: **simplicity and modularity** — small
single-purpose modules, no duplicated logic, no unreachable code.

No features were added and no screens were redesigned. Seven defects were found
and fixed; every finding below was proven by running the code, not by reading it.

---

## 1. Defects found and fixed

### 1.1 README stored as JSON metadata instead of text (`backend/app/github.py`)

`fetch()` called `/readme` with `Accept: application/vnd.github.raw`. GitHub's
contents endpoint ignores that for some paths and answers with its JSON
description of the file, including a base64 `content` field. The code stored the
JSON verbatim.

Proven, not assumed — the cache row for `psf/requests` held:

```
{"name":"README.md","path":"README.md","content":"IyBSZXF1ZXN0cyB..."
```

Fixed by decoding: parse the JSON, base64-decode `content`, and fall back to the
raw body when the response is already plain text.

Verified live on `:8300`: after ageing the cache row, `/api/github/preview`
returned `cached: false`, 54 877 stars, and a README of 2 894 characters
starting `# Requests` — text, not metadata.

### 1.2 Unreachable `refresh` parameter (`backend/app/github.py`)

`resolve(url, refresh=False)` had a branch that could never run: no endpoint,
route or test ever passed `refresh=True`. The cache-hit return also duplicated
the field list that `POST /github/preview` builds, so the two could drift.

Fixed by deleting the parameter and extracting `shaped(row, cached)` — one
function both call sites use. A test asserts `refresh` is gone from the
signature so it cannot creep back in.

### 1.3 Duplicated paging logic across two routers (new `backend/app/paging.py`)

`projects.py` and `reports.py` each carried their own clamp (``max(0, min(int(limit), 200))``),
their own `LIMIT/OFFSET` string, and their own `JSONResponse` with
`X-Total-Count`. Two copies of the same rule is how endpoints drift apart.

Fixed with a 55-line module exposing `window()`, `sql_limit()` and `page()`.
Both routers now call it. Side benefit: a request for `limit=500` used to be
silently cut to 200 with no way to tell; it now returns `X-Page-Limit: 200`
alongside `X-Total-Count` so a client can detect the clamp.

### 1.4 Notification timer could not restart (`src/hooks/useNotificationPoll.js`)

`stop()` called `clearInterval(timer)` but did not null the handle, so
`start()`'s `if (timer) return` guard saw a stale truthy value and refused to
schedule anything. Hide the tab once and polling was dead for the rest of the
session — the exact bug the visibility handling was added to prevent.

Also added a `running` flag: a poll slower than 30 s could previously overlap
with the next tick.

Verified with Playwright against the real app: **2 polls after sign-in, 0 polls
across 34 s while the tab was hidden, exactly 1 catch-up request on return.**

### 1.5 Dead `Forms` import (`src/App.jsx`)

Left behind when the dialogs moved into `AppDialogs.jsx`. Imported a module
that was no longer referenced. Removed.

### 1.6 Score badge denominator hardcoded in React (`ScoreCoverage.jsx`)

The UI says "Based on N of M factors". `M` was a constant, `TOTAL_FACTORS = 5`,
in JavaScript, while the factor list it describes (`WEIGHTS`) lives in
`recommendations.py`. Adding a factor in Python would have made the disclosure
silently wrong — and this badge exists specifically to be honest about how much
evidence a score rests on.

Fixed by having the scorer emit `factorTotal: len(WEIGHTS)`; the component reads
it and only falls back to the constant for old payloads. Live check: `factorTotal: 5`,
`used: 2` → badge renders "Based on 2 of 5 factors". Test added.

### 1.7 Unused import and a wrong docstring (mine, from this review)

`urlsplit` was imported but never used in `github.py`; `paging.window`'s
docstring promised to "report whether it was cut down" when it returns only two
integers. Both corrected.

---

## 2. Investigated and deliberately **not** changed

### CSP `sandbox` for evidence files — reverted
I first suspected the strict CSP (`default-src 'none'`) would break previews of
uploaded evidence. It cannot: `files.py` serves every file through
`FileResponse(..., filename=…)`, and Starlette defaults that to
`Content-Disposition: attachment`. Nothing renders in the API origin, so the
strictest policy is also the correct one. I reverted the branch I had started
and corrected the code comment to explain *why* the policy is safe. Adding it
would have been unreachable code — the opposite of this review's goal.

### Pre-existing lint, out of scope
`git blame` shows these pre-date `02276ec`:

- `ai.py` — unused `require_role`, `model` imports
- `profiles.py` — unused `json`
- `projects.py:391` — unused local `p`

Left alone deliberately: they are unrelated to this commit, and the instruction
was not to change things beyond the review. Say the word and I will do a
separate cleanup pass.

---

## 3. Verification, area by area

Every command below was run in this session against the real running app.

### GitHub integration
| Check | Result |
|---|---|
| URL parsing rejects non-GitHub hosts | `422` for a bitbucket URL |
| Nonexistent repo | `200` with `state: "not_found"` and a reason (not a 500) |
| Cache TTL honoured | row aged 25 h → refetch (`cached: false`) |
| Cache hit | second call `cached: true`, no `readme` field |
| README content | plain text, 2 894 chars (`# Requests`) |
| Credentials exposed | none — no token is sent or logged |
| Private repos | rejected by the public-API lookup path |
| Skills suggested, not saved | `/github/preview` returns `suggested_skills`; saving requires the user to submit the profile form |

### Notifications
| Check | Result |
|---|---|
| Interval | 30 s |
| Paused while hidden | 0 requests over 34 s hidden |
| Catch-up on return | exactly 1 request |
| Duplicate timers | impossible — `timer` is nulled on stop, one interval per mount |
| Unmount cleanup | `clearInterval` + listener removal in the effect teardown |
| Unread count | `items.filter(i => !i.read).length` in `Notifications.jsx` (was keyed off list length) |
| Selective read | `POST /notifications/read {ids:[1]}` flipped **only** id 1 of {1,2}; unread stayed 1 |
| Read-all | `{}` marks everything read, `200` |
| CSRF | no token → `403` |

### Project operations
| Check | Result |
|---|---|
| Non-owner delete | `403` (student deleting faculty's project) |
| Owner delete | `200` |
| Second delete | `404` |
| Soft deletion | row survives with `moderation_hidden = true`, `status = 'Archived'` |
| Sorting | `sort=title` → `['Campus API', 'REST API platform']` |
| Search hit / miss | hit returns matches; miss returns `200 []`, not an error |
| Paging headers | `limit=500` → `x-page-limit: 200`, `x-total-count: 2` |
| Unpaged compat | no `limit`, and `limit=0`, still return the full list — existing frontend unchanged |

### AI score disclosure
`factorTotal` now comes from the scorer. A score built on 2 of 5 factors renders
"Based on 2 of 5 factors" with the explanation that it is not directly
comparable to a score built on different factors. Missing factors are never
scored as zero-quality evidence; they are omitted and the remaining weights are
renormalised (`policy: "hybrid-v1; missing factors renormalized"`).

### Security headers
| Environment | Result |
|---|---|
| HTTP (local) | `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: same-origin`, `Permissions-Policy`, strict CSP, **no HSTS** |
| HTTPS (prod config) | same, **plus** `Strict-Transport-Security` |
| Frontend impact | SPA is served without a CSP, so no legitimate resource is blocked |
| API impact | none — JSON responses carry headers only |

Verified both schemes with Starlette's `TestClient` (`https://testserver` emits
HSTS, `http://testserver` does not) so local HTTP development is not pinned.

### Regression suite
```
.venv/bin/python -m pytest backend/tests -q
→ 72 passed in 19.74s          (was 66 before this review; +6 review tests)

API_URL=http://127.0.0.1:8300 BASE_URL=http://127.0.0.1:8095 node checks/run.mjs
→ PASS: 12 browser check suites
→ PASS: 23 routes render a heading with no page or console errors

node checks/accessibility.mjs
→ PASS: 9 routes have no accessibility violations

npm run build
→ ✓ built in 5.16s   (only the pre-existing react-router "use client" warning)
```

### Claim check
You cited "five roadmap stages complete, 56 backend tests, 12 E2E suites".
- Five stages: the code is present for all five.
- 12 E2E suites: **matches**.
- 56 backend tests: the actual count at `02276ec` + the profile-links commit was
  **66** (56 plus 10 link tests). This review brings it to **72**.

---

## 4. Data touched

No user data was altered. Two demo rows were temporarily changed and restored in
the same session:

- `projects.id = 3` ("Campus API") — set to `Archived`/hidden by the delete test,
  then restored to `Recruiting`/visible.
- `notifications.id = 1` — marked read by the selective-read test (id 2 was left
  untouched, proving the operation is selective), then restored to unread.
- `github_repos` rows for `psf/requests` and `torvalds/linux` — `fetch_at` aged
  to test expiry, then refetched; both now hold correct text.
- `college_connect_test` — wiped per test run, by design.

## 5. Known limitations (unchanged, not defects)

- Polling, not push: a notification can take up to 30 s to appear while the tab
  is visible. Deliberate — the app has no socket infrastructure.
- GitHub is read-only and unauthenticated: 60 requests/hour per IP, and private
  repositories cannot be resolved.
- Declared skills are self-reported and are not verified anywhere in the
  scoring path; the UI says so.
- Paging is applied to projects and notifications only, matching the endpoints
  added in this commit.
