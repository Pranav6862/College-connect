> **Current status:** This is a historical audit. Its implementation-status table is superseded by `README.md` and `docs/IMPLEMENTATION_STATUS.md`. Real FastAPI/PostgreSQL/AI services and connected UI workflows now exist. The final visual requirement is to preserve GREEN, not change it to blue.

> Historical audit: this documents the implementation before the navigation refinement. The later visual decision explicitly preserves the existing green accent and font choices—blue/typography changes listed below are superseded. Five-section student navigation and four-section faculty navigation have since been implemented. Backend, AI and other missing functional features remain planned. See README for the current demo.

# College Connect — Codebase Audit and Finalized System Design

Status: design/audit only. No application code, routes, dependencies or mock data were changed for this review.

## 1. Executive decision

Retain the React application and working workflows. Evolve it into an activity-informed collaboration system backed by Python/FastAPI/PostgreSQL. The current repository is a frontend prototype, not an implemented AI/backend system. Keep prototype labels until real services are connected.

Dynamic profiling must be a source-linked record of learning, activity and participation, not a resume parser or an automatic expertise label. Recommendations should use this evidence without equating a mention, self-confirmation, workshop registration, or attendance with verified proficiency.

Keep three workflows separate:

1. **Create Post:** personal work, learning and activities.
2. **Post a Project Requirement:** recruit for defined roles and skills.
3. **Completed Projects:** actual memberships, roles and contributions.

No mandatory CV, GitHub account, previous project or portfolio. No new native framework, infrastructure platform, vector database, collaborative filtering, GNN or LLM API.

## 2. Repository evidence and feature status

“Working” below means local frontend behavior, not production multi-user functionality.

| Area | Current evidence | Status against final requirements | Required work |
|---|---|---|---|
| Frontend stack | `package.json`: React, React Router, Vite, CSS, Lucide | Correct | Retain; no stack replacement |
| Post publishing and editing | `components/Forms.jsx`, `pages/Workspace.jsx`, `pages/StudentPosts.jsx` | Working prototype | Persist authors, visibility, typed skills, evidence and timestamps through APIs |
| Post categories | Six categories include learning, experiments, hackathons, achievements and workshops | Mostly correct | Support technical/academic activity and teaching/learning intent explicitly without requiring many new screens |
| Activity profile | `components/ActivityProfile.jsx` derives tags and a source-linked timeline from posts | Partial | Add provenance, reviewable suggestions, structured learning intent, participation sources and recommendation inputs |
| Skill provenance | Self-declared skills stay separate from post topics | Correct principle | Persist source types; acceptance must not mean verification |
| Profile-update review | No suggestion records or review workflow | Missing | Accept, edit, dismiss; handle source edits/deletions |
| Recruitment | `pages/Recruitment.jsx` plus distinct requirement form | Working prototype | Add role-specific required/desired skills, persisted ownership and API authorization |
| Recommendations | `services/recommendations.js`, `data/community.js` | Mock only | Implement extraction, embeddings, five normalized components and Python ranking |
| Project recommendations | Dashboard uses `projects.slice`; discovery “Recommended” preserves fixture order | Mock only | Consume actual per-student ranking and source-grounded explanations |
| Recommended member reasons | `components/RecommendedMembers.jsx` shows role, evidence, caveats and availability | Good UI foundation | Replace fixtures with computed explanations; distinguish direct role matches from complementary collaborators |
| Student skill gaps | No selected-project comparison service/view | Missing | Add role-aware comparison, evidence states, partners and workshops |
| Faculty skill gaps | `pages/SkillGaps.jsx`, `services/skillGaps.js`; route and dashboard link exist | Partial | Keep entry points; add cohort metrics, evidence-aware breakdown and aggregate privacy |
| Faculty privacy | Drilldown lists individual students and links profiles | Conflicts with new requirement | Remove individual drilldowns from aggregate analytics; enforce scoped reporting and small-cell protections |
| Skill Exchange | Offer/request form, search, filters, local connection notice | Partial | Structured teach/learn intents and persisted connection requests with state transitions |
| Workshops | Publish/register UI; faculty skill-gap action prefills topic; related workshops matched by skill text | Partial | Connect student gaps; persist enrollment and attendance separately; manage workshop lifecycle |
| Completed projects | Completed tab and contribution display | Partial | Per-member records; explicit completion workflow; roles currently inferred by array position for other members |
| Portfolio | Lists all personal posts plus completed team projects | Partial | Explicit featured-work selection; reference source records rather than duplicate entry |
| Authentication and permissions | “Preview as” changes navigation; routes are not protected | Missing | Server-enforced college/role/ownership rules; preview switch is not security |
| Persistence | `services/store.js` stores one browser snapshot; several pages also access local storage directly | Prototype only | Domain services/API adapters; no sensitive production data in browser-local mock state |
| Uploads | File names retained; no bytes uploaded | Missing backend | File storage and PostgreSQL metadata with access controls |
| Student navigation | Ten main destinations in `App.jsx`; mobile sidebar exists | Partial | Group into Home, Discover, Teams, Activity, Profile with functional mobile navigation |
| Faculty navigation | Projects/applicants/skill gaps/teams/workshops | Mostly correct | Four top-level destinations; put teams within Projects |
| Theme and font | `styles.css`: green accent; Inter listed in font stack, not supplied as a font file | Mismatch | User's final blue accent is a requested token change, not preservation of current color; bundle licensed Inter locally |
| Backend/database/AI | No backend, migrations, database schema, Python package manifest or implemented AI pipeline found | Planned, not implemented | Build incrementally after contracts and data model |

Existing browser check scripts cover selected local flows. This audit inspected source; it did not rerun browser tests or claim new runtime validation.

## 3. Dynamic profiling design

### 3.1 Sources and meanings

| Source | Meaning | Must not imply |
|---|---|---|
| Self-declared skill | Student says they know a skill | Independent verification |
| Learning/teaching intent | Student wants to learn or offers help | Measured proficiency |
| Post skill tag or extracted mention | Evidence that a skill occurs in learning/work context | Expertise or successful completion |
| Supporting evidence | A linked demo, document, certification claim or repository exists | Authenticity or quality unless separately reviewed |
| Workshop registration | Intent to attend | Attendance or skill acquisition |
| Recorded attendance | Participation in an event | Mastery |
| Recorded project participation | Membership and declared contribution in a real platform project | Arbitrary quality ratings or percentages |
| Reviewed profile suggestion | Student accepted/edited a proposed profile update | Verification |

Do not introduce a “verified skill” label without a real, defined verification process. A completion acknowledgement can confirm participation without certifying technical competence.

### 3.2 Flow

1. Student publishes a post with title, description, category, skills and optional evidence.
2. Store the post and source links. Update the visible timeline from those records.
3. Extract candidate concepts in the backend using the agreed keyword/skill pipeline; treat extracted values as candidates, not truth.
4. Build source-linked suggestions such as “Add IoT as an interest” or “Track React as currently learning.”
5. Student accepts, edits or dismisses suggestions. The destination field is explicit. If they choose “Add to skills I know,” it remains self-declared.
6. Refresh the recommendation representation from allowed, source-labelled activity and participation. Visible learning activity may be used as learning context without converting it into expertise; private/excluded content must not enter owner-visible recommendations.
7. Editing/deleting a source invalidates derived evidence and stale recommendation explanations. Independent user edits are not silently removed; preserve provenance and mark/review links as needed.

Offer optional controls to exclude content from recommendation use and define visibility defaults before backend implementation. Do not require GitHub or manual skill-list completion to publish, join projects, or be recommended.

For newcomers, basic academic details, interests, preferred roles, availability, learning goals and beginner-friendly project expectations are enough for an initial profile.

### 3.3 Representation

Keep stable identity/preferences separate from evidence records. Use source IDs, timestamps, student review state and visibility. Create a bounded, source-labelled profile text representation, rather than concatenating every post indefinitely. Deduplicate repeated claims; distinguish “learning Python,” “can teach Python,” and “want to learn Python.” Post volume must not be a proxy for ability.

## 4. Hybrid recommendation design

### 4.1 Technology responsibilities

- **KeyBERT:** propose important keyword/skill phrases from requirement descriptions. A skill catalog and explicit author review resolve extracted candidates into canonical skills; extraction is not automatic expertise verification.
- **Sentence Transformers / `all-MiniLM-L6-v2`:** produce 384-dimensional text embeddings for selected profile/project/role representations.
- **scikit-learn:** calculate cosine similarity. It does not calculate the entire hybrid score.
- **Custom Python code:** eligibility, component scoring, normalization, weighting, ordering, explanations and cold-start behavior.

No real ranking implementation currently exists in the repository. The JavaScript recommendation service is a mock boundary to replace, not an AI engine to rename.

### 4.2 Formula and proposed baseline

`S_hybrid = w1*S_semantic + w2*S_skills + w3*S_role + w4*S_availability + w5*S_experience`

All components in `[0,1]`; all weights nonnegative; weights sum to `1`.

A starting configuration for evaluation—not a validated accuracy claim—is:

| Component | Weight | Definition |
|---|---:|---|
| Semantic | 0.35 | `clip(cosine_similarity, 0, 1)` on bounded source-labelled representations; absent/invalid embeddings are missing data, not artificial perfect similarity |
| Skills | 0.30 | Coverage of the selected role's explicit required and desirable skills; required skills have greater importance; report self-declared and activity-supported evidence separately |
| Role | 0.15 | Preferred-role compatibility with the selected open role, using a small explicit role mapping |
| Availability | 0.15 | Numeric weekly-hours compatibility and explicit scheduling constraints where supplied |
| Experience/activity | 0.05 | Bounded relevant learning/participation evidence appropriate to role expectations—not raw post counts, CV length or number of repositories |

The exact treatment of required/desirable skills and activity evidence needs evaluation fixtures before coding. A post mention must not count as a fully satisfied expert-level requirement. Explain what is evidenced and what still needs development. Learning intent is useful for beginner-role relevance, not proof of an already-known skill.

Use numeric availability fields (`hours_min`, `hours_max`, and optional schedule preferences) rather than parsing only strings such as “4–6 hours / week.” Assess roles separately: a designer should not be expected to satisfy every backend skill in a multi-role project.

### 4.3 Missing data and newcomers

- Distinguish unknown, not evidenced and explicitly incompatible.
- Do not reject students because they have no posts, GitHub or completed projects.
- Use optional experience as an unavailable factor for cold-start candidates, not an automatic zero penalty for beginner-friendly roles. Renormalize the remaining active weights to sum to 1 and record that policy in the result.
- Missing availability should prompt a review, not silently satisfy a requirement. Only declared mandatory conflicts should become eligibility failures.
- Missing-data renormalization can unintentionally advantage sparse profiles. Evaluate comparable newcomer/experienced scenarios; track evidence coverage separately from compatibility and never present it as verified confidence.
- Apply comparable policies to both recommendation directions. Do not silently remove a mandatory experience requirement because a candidate is new. Offer beginner-friendly alternatives and learning paths.
- Allow normal browsing even when a candidate is not recommended.

### 4.4 Recommendation directions and explanations

Use the same student–project-role compatibility basis for:

1. Projects/open roles recommended to a student.
2. Students suggested for a project's open role.

Label complementary collaborators separately from direct matches for a vacancy. An IoT specialist or designer can complement a team without fulfilling an ML vacancy.

Response contract should include target IDs, selected role, score/component breakdown (internal or expandable), active weights, eligibility/caveats, source IDs, positive reasons, skill-development needs, model/config versions and representation revision. UI explanations should be concise templates grounded in those values, not generated by an LLM.

Example: “Your sensor experiment provides IoT activity evidence; Python is self-declared. Weekly availability fits. React is not yet evidenced.” No “92% accurate” claims.

Recompute/invalidate after relevant profile, post, participation or requirement updates. With the initial small dataset, embed changed records and score candidate batches in Python. Store embedding arrays and metadata in PostgreSQL; no vector database or distributed processing platform is needed. Use model/config versioning to identify stale embeddings. Initial model download may require internet; deployed inference should not depend on an LLM API.

## 5. Two separate skill-gap systems

### 5.1 Student skill gaps

Entry: selected project → selected open role → **Your Skill Gaps**.

Compare explicit role requirements against the student's evidence-aware profile. Show:

- Present: self-declared skill, clearly labelled.
- Relevant activity evidence: source links, without a proficiency guarantee.
- Currently learning: explicit learning intent or reviewed update.
- Not yet evidenced / skills to develop: not a claim that the student is incapable.

Separate required and desirable skills. Explain that lack of a listed skill is not proof of lack of ability. Offer manual clarification/review, not a forced resume upload.

For development topics, link to Skill Exchange offers and relevant upcoming workshops using canonical skill IDs. Partners should consent to discoverability and be offering the skill, not merely mentioning it in a post. Workshop relevance is not evidence of proficiency. No results should have useful alternatives: request help or view broader workshops.

### 5.2 Faculty skill gaps

Retain `/faculty/skill-gaps` and the faculty dashboard entry. Redesign the analytic output for aggregate privacy.

Keep distinct metrics:

- **Demand:** distinct active recruiting projects/roles requesting a skill; display which unit is counted. Current project counts are valid demand signals, not vacancy counts.
- **Representation:** distinct in-scope students declaring the skill, with separate aggregated learning/activity/participation signals where permitted. Do not merge these into a verified-skill headcount.
- **Common unmet requirements:** among students who chose or were evaluated for relevant project roles in an authorized cohort, count distinct students with no sufficient recorded signal for a required skill. State cohort, denominator and coverage. Do not assume every student should possess every campus skill.
- **Learning interest:** aggregated explicit want-to-learn intents can help prioritize workshops separately from proficiency representation.

The current `max(project_count - student_count, 0)` is a rough signal comparing different units, not a scientifically meaningful shortage estimate. Prefer separate demand and representation values/rates with clear denominators and a transparent planning-priority rule. Do not invent exact numbers of people needed without role/seat-level requirements.

Privacy requirements:

- Enforce college/cohort/role scopes on the server.
- Remove individual student names/profile links from skill-gap report drilldowns.
- Supply project-demand detail only within authorization; never disclose restricted project text.
- Apply a documented minimum reporting-group policy (for example, configurable `k=5`) with small-cell suppression/grouping and protections against filter-differencing/complementary inference. This is a minimum safeguard, not a guarantee of anonymity.
- Apply identical rules to CSV export; do not expose raw student rows via an API hidden behind aggregated UI.
- For a tiny demo cohort, display a clearly fictional aggregate fixture or suppress sensitive cells; do not present five-person real data as privacy-safe analytics.
- Distinguish absent evidence from actual lack of skill; disclose incomplete profile coverage.

Workshop topics can be deterministic suggestions based on high demand, low representation, repeated unmet requirements and learning interest. Faculty choose/publish the workshop. A workshop's creation or attendance does not automatically close the gap.

## 6. Proposed PostgreSQL model — not yet implemented

No existing schema or migrations were found. The following is a proposed target, not a description of tables already present.

| Entity group | Proposed records | Important constraints |
|---|---|---|
| Identity | colleges, users, college memberships/roles, student profiles | College scope, ownership, minimal private academic data |
| Skills and roles | skills, skill aliases, role catalog, student skill declarations/preferences | Canonical IDs; explicit aliases; no inference of proficiency from spelling similarity |
| Activity | posts, post skills with intent, evidence files/links | Author, visibility, source version, category, publication state, timestamps |
| Dynamic profile | skill/activity signals, profile suggestions | Source type/ID; learning/teaching intent; pending/accepted/edited/dismissed; no automatic verified label |
| Recruitment | projects, requirements, open roles, role skills | Required vs desirable; vacancies; hours; beginner expectations; owner and status |
| Applications | applications, project invitations | Unique active application/invitation rules and authorized transitions |
| Team participation | teams, memberships, project completions, member contributions | Explicit member ID/role/contribution; references to original project; participation acknowledgements rather than scores |
| Skill Exchange | offers/requests, connection requests | Teach/learn direction, discoverability, availability, sender/recipient and status |
| Workshops | workshops, workshop skills, registrations, attendance | Registration separate from attendance and proficiency |
| Portfolio | featured-work references | Reference posts/participation; do not copy every activity into separate portfolio records |
| Recommendation cache | embedding/representation records, optional result revisions | 384-value arrays, entity/source revision, model/config version and timestamps |
| Operations | notifications, reports, audit records | Server-controlled roles, relevant state changes, privacy-aware retention |

Prefer typed relational columns/junction tables for identities, skills, roles and memberships; use JSONB only where flexible provenance/configuration is appropriate. A 384-element PostgreSQL numeric/real array with dimension checks is sufficient initially. Keep application-level ownership and state-transition checks on the server, backed by foreign keys and uniqueness constraints.

Store uploaded file bytes separately (a protected filesystem is sufficient for local development); store owner, storage key, original filename, MIME type, size, visibility and source reference in PostgreSQL. Enforce upload limits, safe filenames/paths, content checks and authorized download access. Do not store arbitrary attachments in browser local storage or expose private storage paths publicly.

GitHub REST API remains optional for connected-account evidence enrichment. Manual URLs work without integration. Keep tokens server-side and scoped; repository ownership/activity is not a measure of ability by itself.

## 7. UI and navigation reconciliation

### Student

- **Home:** pending actions, current team activity, a few relevant opportunities; no wall of equal-priority features.
- **Discover:** Projects / People / Skill Exchange, with applications accessible in context.
- **Teams:** current teams / recruitment / completed projects; keep separate forms and data.
- **Activity:** Student Posts / My Posts; contextual Create Post.
- **Profile:** skills/preferences, Activity & Learning, review suggestions, featured portfolio and participation history.

Preserve existing deep links through nested routes, redirects or consistent entry points. Mobile should provide five functional primary destinations, with labelled secondary tabs. Do not lose project search/filter state unnecessarily.

### Faculty

**Projects / Applicants / Skill Gaps / Workshops.** Project teams belong under Projects. Aggregate skill-gap information remains easy to reach from faculty Home/Projects. Administrators keep a separate role layout.

### Visual direction

Keep the light theme and Lucide. The existing accent is green (`--green: #276549`), not blue; moving to the requested restrained blue requires an intentional token change. Inter is currently only named in a fallback stack; bundle its font files locally if guaranteed typography is required. No theme/font change was made during the audit.

Reduce duplicated post/profile/portfolio entry points and excessive cards while preserving actions. Use compact lists/tabs where appropriate. Keep genuinely necessary provenance, privacy, error and empty-state text.

## 8. Revised software requirements table

No separate existing software-requirements table was found. Use this as its corrected baseline; do not describe planned backend components as implemented.

| Category | Technology | Current status / responsibility |
|---|---|---|
| Frontend | React.js, JavaScript | Implemented prototype |
| Routing | React Router | Implemented; navigation grouping needs revision |
| Styling | CSS | Implemented; design tokens, responsive rules; blue/Inter reconciliation pending |
| Icons | Lucide React | Implemented |
| Build tool | Vite | Implemented |
| Backend runtime | Python 3.10+ | Planned; pin a compatible supported version and dependency versions |
| API framework | FastAPI | Planned; validation, permissions and domain endpoints |
| Database | PostgreSQL | Planned; source-linked entities, constraints and aggregate queries |
| Keyword extraction | KeyBERT | Planned; candidate keyword/skill extraction, not whole-score calculation |
| Embedding library | Sentence Transformers | Planned |
| Pretrained model | all-MiniLM-L6-v2 | Planned; 384-dimensional semantic embeddings |
| Similarity | scikit-learn | Planned; cosine similarity |
| Hybrid ranking | Custom Python logic | Planned; normalized five-factor compatibility, weights, cold-start and explanations |
| GitHub integration | GitHub REST API, optional | Not implemented; not needed for basic profiles or recommendations |
| Evidence storage | Separate protected file storage + PostgreSQL metadata | Filenames only in current prototype; storage implementation pending |
| Mobile | Responsive React web app | Current responsive foundation; five-destination navigation pending |
| Later only | PWA or Capacitor evaluation | Not an implementation dependency now |

Do not add React Native, Flutter, Docker, Kubernetes, vector databases, collaborative filtering, GNNs or LLM APIs for this stage. Authentication and database access will require selecting minimal compatible implementation libraries, but those choices are not a replacement technology stack.

## 9. Revised project work plan and acceptance gates

### Phase 1 — Contract and UX consolidation

- Approve these source/proficiency distinctions and privacy rules as requirements.
- Define canonical skills, role-specific requirements, numeric availability and API DTOs.
- Group navigation and add mock student-gap/suggestion-review interactions without losing routes or local workflows.
- Align blue/Inter intentionally; no redesign of the product identity beyond the stated requirements.

Gate: all three creation/record workflows remain distinct; student navigation has five primary destinations; newcomer can begin without a CV, GitHub or completed project.

### Phase 2 — Backend foundation and lifecycle integrity

- Implement FastAPI, PostgreSQL migrations, college-scoped authentication/authorization and validation.
- Connect recruitment, applications, invitations, membership and completions through consistent transactional state transitions.
- Persist explicit member roles and contributions, not array-position labels.
- Add protected uploads and ownership checks.

Gate: unauthorized reads/writes fail; accepting an invitation updates the correct team once; duplicate active applications are prevented; completion records contain actual membership and contributions.

### Phase 3 — Activity-informed profiles

- Persist posts, evidence, teach/learn intent and source-linked signals.
- Implement reviewable profile suggestions and edit/delete invalidation.
- Define recommendation visibility/consent rules; keep expertise declarations separate.

Gate: publishing/editing/deleting updates activity and derived data; accepting a suggestion does not create “verified” expertise; private/excluded evidence never leaks in recommendations.

### Phase 4 — Student learning pathways

- Implement selected-project/role gaps, Skill Exchange partners and relevant workshops.
- Persist connection requests, registrations and attendance independently.

Gate: distinguish known/learning/activity-only/not-evidenced skills; no-match states work; attendance never automatically becomes proficiency.

### Phase 5 — Hybrid recommendations

- Implement and test KeyBERT candidates, SBERT embeddings, cosine similarity and custom Python components.
- Validate component bounds and weight sums; configure missing-data/cold-start policy.
- Connect both recommendation directions and source-grounded reasons.

Gate: embeddings have 384 values; component scores stay in `[0,1]`; active weights sum to 1; newcomers receive fair useful opportunities; duplicate posts do not artificially inflate ranking; no unexpected external AI API calls.

### Phase 6 — Faculty aggregates and workshop planning

- Extend current reporting to scoped demand/representation/common-gap/learning-interest metrics.
- Remove individual drilldowns and enforce suppression on API and CSV.
- Retain dashboard/nav entry and workshop-topic actions.

Gate: report and export reveal no disallowed individual information; denominators and coverage are visible; new workshops do not falsely erase gaps.

### Phase 7 — Integration, accessibility and evaluation

- Regression-test all existing flows, loading/error/empty states and mobile keyboard/touch use.
- Evaluate realistic newcomer/experienced profiles across domains and project expectations.
- Test privacy filters, deletions, stale embeddings, evidence access, transactions and security boundaries.
- Pin dependencies and document local startup/model setup and demo data.

Gate: ranking explanations correspond to actual component/source data; stale/deleted evidence is not returned; no fabricated performance/accuracy or contribution scores.

## 10. Highest-priority corrections

1. Faculty analytics must stop exposing individual students under the finalized privacy requirement.
2. Introduce evidence/provenance and review states before building AI on a flattened profile text or comma-separated skill list.
3. Add role-specific student gap analysis and learning pathways.
4. Replace inferred team roles with actual member records.
5. Keep mock recommendations labelled until the Python system exists.
6. Consolidate navigation; resolve green-vs-blue and unbundled Inter explicitly.
7. Treat cold-start behavior and privacy as acceptance criteria, not later enhancements.

The existing frontend is worth retaining. Most required work extends its domain model and service boundaries; a wholesale replacement is neither necessary nor recommended.
