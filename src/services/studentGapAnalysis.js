/**
 * studentGapAnalysis.js — a student's own role-specific skill gaps.
 *
 * For one project and one role, compares the required skills against the
 * student's declared skills and evidence, and suggests workshops that would close
 * a gap. The connected calculation comes from the /my-skill-gaps endpoint in
 * backend/app/ai.py.
 */
import {
  normalize,
  splitSkills,
  evidenceForSkill,
  reviewedSignals,
} from "./profileSignals";
// Explicit sample role requirements; new requirements can supply their own mapping.
const sampleRoles = {
  1: { "Frontend developer": ["React"], "IoT developer": ["Python", "IoT"] },
  2: { "Frontend developer": ["React"], "ML developer": ["Python", "NLP"] },
  3: {
    "UI designer": ["UI/UX"],
    "JavaScript developer": ["JavaScript", "Cybersecurity"],
  },
  4: { "Mobile developer": ["Flutter"] },
  5: {
    "Data analyst": ["Python", "Pandas", "Data visualization"],
    "Research assistant": ["Data visualization"],
  },
  6: { "Frontend developer": ["React", "Accessibility", "CSS"] },
};
export function roleSkills(project, role) {
  const configured = project.roleRequirements?.[role];
  return {
    required: splitSkills(
      configured?.required || sampleRoles[project.id]?.[role] || project.skills,
    ),
    desired: splitSkills(configured?.desired || project.desiredSkills || []),
    projectWide: !configured && !sampleRoles[project.id]?.[role],
  };
}
export function studentGaps(data, project, role) {
  const requirements = roleSkills(project, role),
    known = new Set(splitSkills(data.profile.skills).map(normalize)),
    reviews = reviewedSignals(data);
  return {
    ...requirements,
    skills: [
      ...requirements.required.map((skill) => ({ skill, required: true })),
      ...requirements.desired
        .filter(
          (s) =>
            !requirements.required.some((r) => normalize(r) === normalize(s)),
        )
        .map((skill) => ({ skill, required: false })),
    ].map((row) => {
      const evidence = evidenceForSkill(data, row.skill),
        review = reviews.find(
          (r) => normalize(r.skill) === normalize(row.skill),
        );
      return {
        ...row,
        evidence,
        status: known.has(normalize(row.skill))
          ? "Self-declared"
          : review?.destination === "learning"
            ? "Currently learning"
            : evidence.length
              ? "Activity evidence"
              : "Not yet evidenced",
      };
    }),
  };
}
export function mentionsSkill(text, skill) {
  const escaped = normalize(skill).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9])${escaped}($|[^a-z0-9])`, "i").test(
    normalize(text),
  );
}
