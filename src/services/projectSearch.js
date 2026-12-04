/**
 * projectSearch.js — filter projects by text, skill and interest.
 *
 * Pure function over the record list: no network, no storage. Kept separate so
 * the search rules can be unit-tested (checks/project-discovery.mjs) without a
 * browser.
 */
// Pure discovery logic: URL state and rendering stay in the page; no API calls.
export function discoverProjects(
  projects,
  { q, category, status, skill, size, sort },
) {
  const query = q.trim().toLowerCase();
  const selectedSkill = skill.trim().toLowerCase();
  const results = projects.filter(
    (project) =>
      `${project.title} ${project.summary} ${project.skills.join(" ")}`
        .toLowerCase()
        .includes(query) &&
      (category === "All categories" || project.category === category) &&
      (status === "All statuses" || project.status === status) &&
      (!selectedSkill ||
        project.skills.join(" ").toLowerCase().includes(selectedSkill)) &&
      (size === "Any team size" ||
        (size === "Small teams (2–4)" ? project.size <= 4 : project.size > 4)),
  );
  if (sort === "Title A–Z")
    results.sort((a, b) => a.title.localeCompare(b.title));
  if (sort === "Most open seats")
    results.sort(
      (a, b) =>
        Math.max(0, b.size - b.members) - Math.max(0, a.size - a.members),
    );
  if (sort === "Newest")
    results.sort(
      (a, b) =>
        (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0) ||
        b.id - a.id,
    );
  return results;
}
