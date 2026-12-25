import React, { useState } from "react";
import { Link } from "react-router-dom";
import { get } from "../services/api";
import { Compass } from "lucide-react";
import { ScoreCoverage } from "./ScoreCoverage";
import { Tags } from "./UI";
import { Button } from "./ui/button";
const labels = {
  semantic: "Semantic relevance",
  skills: "Self-declared skill alignment",
  role: "Preferred role",
  availability: "Weekly availability",
  experience: "Relevant activity / recorded participation",
};
export function MatchExplanation({ match }) {
  return (
    <>
      <div className="compatibility-depth">
        <span className="compatibility-score">
          {match.score.toFixed(3)}
          <small> / 1</small>
        </span>
        <div>
          <strong>Hybrid compatibility</strong>
          <span>Not ability or probability</span>
            <ScoreCoverage match={match} />
        </div>
      </div>
      <p>
        {match.reasons.join(" · ") ||
          "Limited profile evidence. Review this opportunity rather than treating it as a strong match."}
      </p>
      <ul className="evidence-notice">
        {match.limitations.map((s, i) => (
          <li key={i}>{s}</li>
        ))}
      </ul>
      {match.sourcePostIds.length > 0 && (
        <p>
          Activity sources:{" "}
          {match.sourcePostIds.map((id) => (
            <Link
              key={id}
              className="text-link"
              to={`/student-posts#post-${id}`}
            >
              Post #{id}{" "}
            </Link>
          ))}
        </p>
      )}
      <details>
        <summary>How this ordering was calculated</summary>
        <p>
          Five-factor weighted sum, 0–1 scale. Missing factors are omitted and
          remaining weights sum to 1. This is compatibility, not ability or
          performance.
        </p>
        {Object.entries(match.components).map(([key, value]) => (
          <div className="list-row" key={key}>
            <span>{labels[key]}</span>
            <span>
              {value.toFixed(3)} × {match.weights[key].toFixed(3)}
            </span>
          </div>
        ))}
        <p>
          Hybrid compatibility: {match.score.toFixed(3)}. MiniLM-L6-v2, 384
          dimensions; cosine similarity and KeyBERT.
        </p>
      </details>
    </>
  );
}
export default function LiveRecommendations({ data, project, open }) {
  const [matches, setMatches] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const owned = project?.ownerId === data.user.id;
  async function load() {
    setBusy(true);
    setError("");
    try {
      setMatches(
        await get(
          project
            ? `/projects/${project.id}/recommended-members`
            : "/recommendations/projects",
        ),
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  if (project && !owned) return null;
  return (
    <section className="panel recommended-members" id="recommended-members">
      <div className="section-heading">
        <h2>{project ? "Recommended Members" : "Projects for you"}</h2>
        <Button  variant="secondary" disabled={busy} onClick={load}>
          {busy
            ? "Analysing activity…"
            : matches
              ? "Refresh recommendations"
              : "Find matches"}
        </Button>
      </div>
      <p className="evidence-notice">
        Uses saved campus activity, reviewed interests and self-declared
        information. No verified expertise is inferred.
      </p>
      {!project && !matches && !busy && !error && (
        <div className="recommendations-placeholder">
          <span>
            <Compass size={25} />
          </span>
          <div>
            <h3>A good fit is more than a keyword.</h3>
            <p>
              Find opportunities using your saved profile and campus activity.
            </p>
          </div>
        </div>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {matches?.length === 0 && (
        <p>
          No suitable matches yet. Recommendation needs at least one skill you
          have declared or shown in your activity that this requirement asks
          for.
        </p>
      )}
      {matches?.slice(0, 12).map((match) => {
        const person = project
          ? data.catalog.people.find((p) => p.id === match.student_id)
          : null;
        const requirement =
          project ||
          data.catalog.projects.find((p) => p.id === match.project_id);
        if (!requirement) return null;
        return (
          <article
            className="member-recommendation"
            key={`${match.student_id || match.project_id}:${match.role}`}
          >
            <div className="section-heading">
              <div>
                <h3>
                  {person ? (
                    <Link to={`/people/${person.id}`}>{person.name}</Link>
                  ) : (
                    <Link to={`/projects/${requirement.id}`}>
                      {requirement.title}
                    </Link>
                  )}
                </h3>
                <p>{match.role}</p>
              </div>
              {person && (
                <Button
                  
                  disabled={data.sentInvitations.some(
                    (i) =>
                      i.personId === person.id &&
                      i.projectId === project.id &&
                      i.status === "Sent",
                  )}
                  onClick={() =>
                    open("invite", { ...person, project, role: match.role })
                  }
                >
                  Invite to team
                </Button>
              )}
            </div>
            {person && <Tags items={person.skills} />}
            <MatchExplanation match={match} />
          </article>
        );
      })}
    </section>
  );
}
