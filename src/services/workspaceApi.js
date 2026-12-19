/**
 * workspaceApi.js — translate between the database and the UI.
 *
 * The API returns snake_case database columns (owner_id, created_at, ...) while
 * components expect camelCase UI objects (ownerId, date). This module is the only
 * place that translation happens, so a change to a column name breaks in one file
 * instead of across every screen.
 *
 * Three responsibilities:
 *   fetchWorkspace()      load and assemble the signed-in workspace
 *   applySavedProfile()   merge a committed profile row back into local state
 *   persistField()        turn one UI field change into the right API call
 */
import { mapConcurrent } from "./concurrency.js";
import * as api from "./api";
import { splitSkills } from "./profileSignals";
const initialFor = (name) =>
  String(name || "")
    .split(" ")
    .map((s) => s[0])
    .join("");
// Join the profile subtitle without leaving a dangling separator when one half
// is blank (e.g. a course with no year yet).
const courseLine = (course, year) => {
  const parts = [course, year].map((x) => String(x || "").trim()).filter(Boolean);
  return parts.length ? parts.join(" · ") : "Course not provided";
};
/**
 * Confirm the browser really kept the session before loading anything.
 *
 * A sign-in can succeed and still leave no usable session if the browser
 * refuses the cookie (most often a Secure cookie delivered over http from a
 * LAN address). Checking here means that case is reported as a session problem
 * rather than surfacing as a confusing 401 half way through loading.
 *
 * The server's own explanation wins when it has one, because it knows why the
 * cookie was marked the way it was.
 */
async function confirmedSession(knownSession) {
  try {
    return await api.get("/auth/session");
  } catch (error) {
    const warning = api.getSessionWarning();
    if (knownSession?.user && error && /sign in required/i.test(error.message)) {
      throw new api.AccessError(
        "session",
        warning ||
          "The browser did not keep the session cookie, so every request is still unauthorised. " +
            "Allow cookies for this site and sign in again.",
      );
    }
    throw error;
  }
}

export async function fetchWorkspace(knownSession) {
  const session = await confirmedSession(knownSession);
  const user = session.user;
  /**
   * Every collection the workspace needs, with the key each one is stored under.
   * Naming the endpoint here (instead of relying on the order of a destructuring
   * list) means a newly added collection cannot silently shift the others.
   */
  const endpoints = {
    profile: "/profile",
    posts: "/posts",
    projects: "/projects",
    students: "/students",
    applications: "/applications",
    invitations: "/invitations",
    teams: "/teams",
    exchanges: "/exchanges",
    connections: "/connections",
    workshops: "/workshops",
    registrations: "/registrations",
    reviews: "/profile/reviews",
    notifications: "/notifications",
  };

  // Load them with a bounded number of parallel requests.
  const keys = Object.keys(endpoints);
  let responses;
  try {
    responses = await mapConcurrent(
      keys.map((key) => endpoints[key]),
      4,
      api.get,
    );
  } catch (error) {
    // The account and session are fine at this point; only the data load failed.
    throw new api.AccessError("workspace", error.message);
  }
  const loaded = Object.fromEntries(keys.map((key, i) => [key, responses[i]]));

  const {
    profile,
    posts,
    projects,
    students,
    applications,
    invitations,
    teams,
    exchanges,
    connections,
    workshops,
    registrations,
    reviews,
    notifications,
  } = loaded;
  const person = (p) => ({
    ...p.details,
    id: p.id,
    name: p.name,
    initials: initialFor(p.name),
    skills: p.skills,
    course: courseLine(p.details?.course, p.details?.year),
    experience: "View activity evidence",
    color: "sage",
  });
  const project = (p) => ({
    ...p.details,
    id: p.id,
    title: p.title,
    createdAt: p.created_at,
    summary: p.summary,
    category: p.category,
    skills: p.skills,
    size: p.capacity,
    members: Number(p.members),
    owner: p.owner,
    ownerId: p.owner_id,
    initials: initialFor(p.owner),
    status: p.status,
    color: "sage",
    icon: "book",
    roles: p.roles.map((r) => r.name),
    openRoleCount:
      p.status === "Recruiting" && Number(p.members) < p.capacity
        ? p.roles.filter((r) => Number(r.filled) < r.vacancies).length
        : 0,
    roleRequirements: Object.fromEntries(
      p.roles.map((r) => [
        r.name,
        {
          required: r.required_skills,
          desired: r.desired_skills,
          vacancies: r.vacancies,
          filled: Number(r.filled || 0),
        },
      ]),
    ),
  });
  const mappedProjects = projects.map(project);
  const mappedPosts = posts.map((p) => ({
    ...p.details,
    id: p.id,
    authorId: p.author_id,
    authorName: p.author_name,
    title: p.title,
    description: p.description,
    category: p.category,
    skills: p.skills.join(", "),
    intent: p.intent,
    recommendationUse: p.recommendation_use,
    visibility: p.visibility,
    serverRevision: p.updated_at,
    files: p.files || [],
    attachments: (p.files || []).map((f) => f.original_name),
    date: p.details.date || p.updated_at.slice(0, 10),
  }));
  const ownPosts = mappedPosts.filter((p) => p.authorId === user.id);
  const profileReviews = Object.fromEntries(
    reviews.map((r) => {
      const p = ownPosts.find((p) => p.id === r.post_id);
      return [
        `${r.post_id}:${r.skill.toLowerCase()}`,
        {
          status: r.status,
          skill: r.reviewed_skill,
          destination: r.destination,
          revision: p
            ? JSON.stringify([
                p.title,
                p.description,
                p.category,
                p.skills,
                p.intent,
              ])
            : "",
        },
      ];
    }),
  );
  let reports = [],
    facultyRows = [],
    users = [];
  if (["faculty", "admin"].includes(user.role)) {
    const report = await api.get("/faculty/skill-gaps");
    facultyRows = report.rows.map((r) => ({
      key: r.skill,
      name: r.skill,
      demand: r.projects_requesting,
      supply: r.students_declaring,
      suppressed: r.representation_suppressed,
      cohort: report.cohort_size,
      unmet: r.unmet_among_applicants,
      applicantCohort: report.applicant_cohort,
      gap:
        r.students_declaring === null
          ? null
          : Math.max(0, r.projects_requesting - r.students_declaring),
      projects: mappedProjects.filter((p) => r.project_ids.includes(p.id)),
      status: r.representation_suppressed
        ? "Small group — suppressed"
        : r.students_declaring === 0
          ? "No students listed"
          : r.projects_requesting > r.students_declaring
            ? "Demand exceeds supply"
            : "Representation available",
    }));
  }
  if (user.role === "admin") users = await api.get("/admin/users");
  if (user.role === "admin")
    reports = (await api.get("/admin/reports")).map((r) => ({
      ...r,
      title: r.reason,
      content: `${r.entity_type} #${r.entity_id}`,
    }));
  return {
    remote: true,
    sessionTransport:
      session.transport || (session.preview_session ? "preview" : "cookie"),
    user,
    profile: { ...profile, skills: profile.skills.join(", ") },
    posts: ownPosts,
    requirements: mappedProjects.filter((p) => p.ownerId === user.id),
    catalog: {
      projects: mappedProjects,
      people: students.map(person),
      posts: mappedPosts.filter((p) => p.authorId !== user.id),
    },
    applications: applications.map((a) => ({
      ...a,
      projectId: a.project_id,
      studentId: a.student_id,
      date: a.created_at.slice(0, 10),
    })),
    invitations: invitations
      .filter((i) => i.recipient_id === user.id)
      .map((i) => ({ ...i, projectId: i.project_id, from: "Project owner" })),
    sentInvitations: invitations
      .filter((i) => i.sender_id === user.id)
      .map((i) => ({
        ...i,
        projectId: i.project_id,
        personId: i.recipient_id,
        projectTitle: i.title,
        status: i.status === "Pending" ? "Sent" : i.status,
      })),
    teams: teams.map((t) => ({
      ...t.details,
      id: t.id,
      projectId: t.id,
      ownerId: t.owner_id,
      title: t.title,
      category: t.category,
      status: t.status,
      completedAt: t.completed_on,
      members: t.members.map((m) => m.name),
      participants: t.members.map((m) => ({
        userId: m.id === user.id ? "self" : m.id,
        name: m.name,
        role: m.role,
        contribution: m.contribution || "",
      })),
      role: t.members.find((m) => m.id === user.id)?.role || "",
      contribution: t.members.find((m) => m.id === user.id)?.contribution || "",
      activity: t.details.activity || "No updates yet",
      date: t.completed_on || t.created_at.slice(0, 10),
    })),
    exchanges: exchanges.map((e) => ({
      ...e,
      type: e.kind,
      ownerId: e.owner_id === user.id ? "self" : e.owner_id,
      initials: initialFor(e.name),
    })),
    connections: connections.map((c) => ({
      ...c,
      exchangeId: c.exchange_id,
      name: c.sender_id === user.id ? c.recipient_name : c.sender_name,
      direction: c.sender_id === user.id ? "outgoing" : "incoming",
    })),
    workshops: workshops.map((w) => ({ ...w, skills: w.skills.join(", ") })),
    registrations: registrations.map((r, i) => ({
      ...r,
      id: `${r.workshop_id}:${r.user_id}`,
      workshopId: r.workshop_id,
      userId: r.user_id === user.id ? "self" : r.user_id,
    })),
    profileReviews,
    notifications,
    reports,
    facultyRows,
    users,
  };
}
// A profile mutation affects only the current person's display data. Use the
// canonical server response; unrelated resources keep their current references.
export function applySavedProfile(data, saved) {
  const id = data.user.id;
  const ownedProject = (project) =>
    project.ownerId === id
      ? { ...project, owner: saved.name, initials: initialFor(saved.name) }
      : project;
  return {
    ...data,
    user: { ...data.user, name: saved.name },
    profile: { ...saved, skills: saved.skills.join(", ") },
    posts: data.posts.map((post) => ({ ...post, authorName: saved.name })),
    requirements: data.requirements.map(ownedProject),
    catalog: {
      ...data.catalog,
      projects: data.catalog.projects.map(ownedProject),
      people: data.catalog.people.map((person) =>
        person.id === id
          ? {
              ...person,
              ...saved,
              initials: initialFor(saved.name),
              course: courseLine(saved.course, saved.year),
            }
          : person,
      ),
    },
    teams: data.teams.map((team) => {
      const participants = team.participants.map((member) =>
        member.userId === "self" ? { ...member, name: saved.name } : member,
      );
      return {
        ...team,
        participants,
        members: participants.map((member) => member.name),
      };
    }),
    applications: data.applications.map((application) =>
      application.studentId === id
        ? { ...application, student_name: saved.name }
        : application,
    ),
    users: data.users.map((person) =>
      person.id === id ? { ...person, name: saved.name } : person,
    ),
  };
}
const projectBody = (row) => ({
  title: row.title,
  summary: row.summary,
  category: row.category,
  skills: row.skills,
  capacity: Number(row.size),
  availability: row.availability || "",
  level: row.level || "Beginners welcome",
  roles: row.roles.map((name) => ({
    name,
    required_skills: row.roleRequirements?.[name]?.required || row.skills,
    desired_skills: row.roleRequirements?.[name]?.desired || [],
    vacancies: row.roleRequirements?.[name]?.vacancies || 1,
  })),
});
const different = (a, b) => JSON.stringify(a) !== JSON.stringify(b);
export async function persistField(key, next, previous, data) {
  const user = data.user;
  if (key === "users") {
    for (const row of next) {
      const before = previous.find((u) => u.id === row.id);
      if (before && before.role !== row.role)
        await api.patch(`/admin/users/${row.id}/role`, { status: row.role });
    }
    return;
  }
  if (key === "profile")
    return api.put("/profile", {
      name: next.name,
      course: next.course || "",
      year: next.year || "",
      skills: splitSkills(next.skills),
      interests: next.interests || "",
      role: next.role || "",
      availability: next.availability || "",
      bio: next.bio || "",
      portfolio: next.portfolio || "",
      links: next.links || [],
      // Not "|| true": an explicit false must survive, otherwise unchecking the
      // box could never be saved.
      open_to_projects: next.open_to_projects !== false,
    });
  if (key === "profileReviews") {
    for (const [id, review] of Object.entries(next))
      if (different(review, previous?.[id])) {
        const source = data.posts.find(
          (p) => String(p.id) === id.split(":")[0],
        );
        if (source)
          await api.put(`/posts/${source.id}/review`, {
            skill: id.slice(id.indexOf(":") + 1),
            revision: source.serverRevision,
            status: review.status,
            destination: review.destination,
            reviewed_skill: review.skill,
          });
      }
    return;
  }
  if (key === "notifications") {
    if (next.some((n) => n.read && !previous.find((p) => p.id === n.id)?.read))
      await api.post("/notifications/read");
    return;
  }
  const old = Array.isArray(previous) ? previous : [];
  let created;
  for (const row of next) {
    const before = old.find((r) => r.id === row.id);
    if (before && !different(row, before)) continue;
    if (key === "posts") {
      if (
        before &&
        row.featured !== before.featured &&
        Object.keys(row).every(
          (k) => k === "featured" || !different(row[k], before[k]),
        )
      ) {
        await api.patch(`/posts/${row.id}/featured`, {
          featured: row.featured,
        });
        continue;
      }
      const body = {
        title: row.title,
        description: row.description,
        category: row.category,
        skills: splitSkills(row.skills),
        intent: row.intent || "activity",
        recommendation_use: row.recommendationUse !== false,
        visibility: row.visibility || "campus",
        url: row.url || "",
        date: row.date || "",
        status: row.status || null,
        featured:
          row.featured ??
          ["Project showcase", "Personal experiment"].includes(row.category),
      };
      created = before
        ? await api.put(`/posts/${row.id}`, body)
        : await api.post("/posts", body);
      created.uploadErrors = [];
      for (const file of row.pendingFiles || []) {
        try {
          const form = new FormData();
          form.append("file", file);
          await api.post(`/posts/${created.id}/files`, form);
        } catch (error) {
          created.uploadErrors.push(`${file.name}: ${error.message}`);
        }
      }
    } else if (key === "requirements") {
      if (before) {
        if (different(projectBody(row), projectBody(before)))
          created = await api.put(`/projects/${row.id}`, projectBody(row));
        if (row.status !== before.status)
          await api.patch(`/projects/${row.id}/status`, { status: row.status });
      } else created = await api.post("/projects", projectBody(row));
    } else if (key === "applications") {
      created = before
        ? await api.patch(`/applications/${row.id}`, { status: row.status })
        : await api.post(`/projects/${row.projectId}/applications`, {
            role: row.role,
            note: row.note,
          });
    } else if (key === "invitations") {
      if (before)
        await api.patch(`/invitations/${row.id}`, { status: row.status });
    } else if (key === "sentInvitations") {
      created = before
        ? await api.patch(`/invitations/${row.id}`, { status: row.status })
        : await api.post(`/projects/${row.projectId}/invitations`, {
            recipient_id: row.personId,
            role: row.role,
            message: row.message,
          });
    } else if (key === "teams") {
      if (before && row.status === "Completed" && before.status !== "Completed")
        await api.post(`/projects/${row.id}/completion`, {
          completed_on: row.completedAt,
          members: row.participants.map((m) => ({
            user_id: m.userId === "self" ? user.id : m.userId,
            role: m.role,
            contribution: m.contribution,
          })),
        });
      else if (before && row.activity !== before.activity)
        await api.post(`/projects/${row.id}/updates`, {
          message: row.activity,
        });
      // Accepted invitations/applications create memberships transactionally server-side.
    } else if (key === "exchanges") {
      const body = {
        kind: row.type,
        skill: row.skill,
        description: row.description,
        availability: row.availability,
      };
      created = before
        ? await api.put(`/exchanges/${row.id}`, body)
        : await api.post("/exchanges", body);
    } else if (key === "connections") {
      created = before
        ? await api.patch(`/connections/${row.id}`, { status: row.status })
        : await api.post(`/exchanges/${row.exchangeId}/connections`, {
            message: row.message,
          });
    } else if (key === "workshops") {
      if (before && before.status !== row.status)
        await api.patch(`/workshops/${row.id}/status`, { status: row.status });
      else {
        const body = {
          title: row.title,
          date: row.date,
          skills: splitSkills(row.skills),
          location: row.location || "",
          description: row.description || "",
        };
        created = before
          ? await api.put(`/workshops/${row.id}`, body)
          : await api.post("/workshops", body);
      }
    } else if (key === "registrations") {
      if (row.status === "Attended")
        await api.post(
          `/workshops/${row.workshopId}/attendance/${row.userId === "self" ? user.id : row.userId}`,
        );
      else if (row.status === "Cancelled")
        await api.remove(`/workshops/${row.workshopId}/registration`);
      else await api.post(`/workshops/${row.workshopId}/registration`);
    } else if (key === "reports" && before) {
      if (row.moderation_hidden !== before.moderation_hidden)
        await api.post(`/admin/reports/${row.id}/moderation`, {
          action: row.moderation_hidden ? "hide" : "restore",
          reason: row.moderation_reason || row.reason,
        });
      if (row.status === "Resolved" && before.status !== "Resolved")
        await api.patch(`/admin/reports/${row.id}`);
    }
  }
  for (const row of old)
    if (!next.some((r) => r.id === row.id)) {
      if (key === "posts") await api.remove(`/posts/${row.id}`);
      if (key === "exchanges") await api.remove(`/exchanges/${row.id}`);
    }
  return created;
}
