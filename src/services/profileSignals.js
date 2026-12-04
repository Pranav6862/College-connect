/**
 * profileSignals.js — derive reviewable signals from a student's own activity.
 *
 * Turns posts and evidence into suggested skills/topics and decides which
 * signals a reviewer has actually confirmed. A suggestion is never treated as a
 * verified skill until a source review exists.
 */
// Source-linked suggestions: review confirms intent, never verifies expertise.
export const normalize = (value) =>
  String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
export const splitSkills = (value) => [
  ...new Map(
    (Array.isArray(value) ? value : String(value || "").split(","))
      .map((s) => [normalize(s), String(s).trim()])
      .filter(([key]) => key),
  ).values(),
];
export function activitySuggestions(data) {
  const known = new Set(splitSkills(data.profile.skills).map(normalize));
  return data.posts
    .filter((p) => p.recommendationUse !== false)
    .flatMap((post) =>
      splitSkills(post.skills)
        .filter((skill) => !known.has(normalize(skill)))
        .map((skill) => {
          const id = `${post.id}:${normalize(skill)}`;
          const revision = JSON.stringify([
            post.title,
            post.description,
            post.category,
            post.skills,
            post.intent,
          ]);
          const saved = data.profileReviews?.[id];
          return {
            id,
            skill,
            post,
            revision,
            review: saved?.revision === revision ? saved : null,
          };
        }),
    );
}
export function reviewedSignals(data) {
  return activitySuggestions(data)
    .filter((s) => s.review?.status === "Accepted")
    .map((s) => ({
      ...s,
      skill: s.review.skill,
      destination: s.review.destination,
    }));
}
export function evidenceForSkill(data, skill) {
  const key = normalize(skill);
  return data.posts.filter(
    (p) =>
      p.recommendationUse !== false &&
      splitSkills(p.skills).some((s) => normalize(s) === key),
  );
}
