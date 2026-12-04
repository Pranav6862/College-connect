/**
 * skillGapReport.js — faculty aggregate skill-gap report (prototype side).
 *
 * Groups demand (skills projects ask for) against supply (skills students
 * declare) and suppresses groups smaller than MIN_REPORT_GROUP so a single
 * student cannot be identified. The connected version of this report is computed
 * by backend/app/reports.py; this file keeps the local demo consistent with it.
 */
import { projects, people } from "../data/mock";
import { communityPosts } from "../data/community";
import { splitSkills, normalize } from "./profileSignals";
export const normalizeSkill = normalize;
export const MIN_REPORT_GROUP = 5;
export function buildSkillGaps(data) {
  if (data.remote) return data.facultyRows || [];
  const recruiting = [...projects, ...data.requirements].filter(
    (p) => p.status === "Recruiting" && p.members < p.size,
  );
  const profiles = [
    ...people,
    { ...data.profile, id: "self", skills: splitSkills(data.profile.skills) },
  ];
  const rows = new Map();
  for (const p of recruiting)
    for (const skill of splitSkills(p.skills)) {
      const key = normalize(skill);
      if (!rows.has(key)) rows.set(key, { key, name: skill, projects: [] });
      rows.get(key).projects.push(p);
    }
  return [...rows.values()]
    .map((row) => {
      const count = profiles.filter((p) =>
        splitSkills(p.skills).some((s) => normalize(s) === row.key),
      ).length;
      const absent = profiles.length - count;
      const suppressed =
        profiles.length < MIN_REPORT_GROUP ||
        (count > 0 && count < MIN_REPORT_GROUP) ||
        (absent > 0 && absent < MIN_REPORT_GROUP);
      return {
        ...row,
        demand: row.projects.length,
        supply: suppressed ? null : count,
        suppressed,
        cohort: profiles.length,
        gap: suppressed ? null : Math.max(0, row.projects.length - count),
        status: suppressed
          ? "Small group — suppressed"
          : count === 0
            ? "No students listed"
            : row.projects.length > count
              ? "Demand exceeds supply"
              : "Representation available",
      };
    })
    .sort((a, b) => b.demand - a.demand || a.name.localeCompare(b.name));
}
