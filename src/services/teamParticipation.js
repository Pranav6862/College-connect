/**
 * teamParticipation.js — who is on a team and what each person contributed.
 *
 * Small helpers used by the team, portfolio and completion screens. Kept pure so
 * the rules are easy to read: membership, own participation, and whether a post
 * is featured.
 */
// Legacy records are shown honestly: missing member roles are not guessed.
export function teamParticipants(team, profile) {
  if (team.participants)
    return team.participants.map((p) => ({
      ...p,
      name: p.userId === "self" ? profile.name : p.name,
    }));
  return team.members.map((name, index) => ({
    userId: index === 0 ? "self" : null,
    name: index === 0 ? profile.name : name,
    role: index === 0 ? team.role : "",
    contribution: index === 0 ? team.contribution || "" : "",
  }));
}
export function ownParticipation(team, profile) {
  return teamParticipants(team, profile).find((p) => p.userId === "self");
}
export function isFeatured(post) {
  return (
    post.featured ??
    ["Project showcase", "Personal experiment"].includes(post.category)
  );
}
