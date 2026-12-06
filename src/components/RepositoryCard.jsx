/**
 * RepositoryCard.jsx — what a linked GitHub repository actually contains.
 *
 * The URL field in the project form used to be stored and never shown. This
 * component reads it back through GET /projects/{id}/repository, which is cached
 * server-side for 24 hours, and offers the language and topics as *suggested*
 * skills. Nothing is written to a profile until the student presses Accept.
 */
import React, { useEffect, useState } from "react";
import { Github, Star, GitFork, RefreshCw, Check } from "lucide-react";
import { get, post } from "../services/api";

const MESSAGES = {
  none: "",
  not_found: "Repository not found, or it is private.",
  rate_limited: "GitHub rate limit reached. Try again later.",
  unreachable: "Could not reach GitHub.",
  error: "GitHub returned an unexpected response.",
};

export default function RepositoryCard({ projectId, url, remote }) {
  const [repo, setRepo] = useState(null);
  const [busy, setBusy] = useState(false);
  const [accepted, setAccepted] = useState([]);

  useEffect(() => {
    if (!remote || !projectId) return;
    let live = true;
    get(`/projects/${projectId}/repository`)
      .then((data) => live && setRepo(data))
      .catch(() => live && setRepo({ state: "error" }));
    return () => {
      live = false;
    };
  }, [projectId, remote]);

  if (!url) return null;

  const refresh = async () => {
    setBusy(true);
    try {
      setRepo(await post("/github/preview", { url }));
    } catch (error) {
      setRepo({ state: "error", detail: error.message });
    } finally {
      setBusy(false);
    }
  };

  const accept = (skill) => setAccepted((list) => [...list, skill]);

  const loading = remote && !repo;

  return (
    <section className="panel repository-card" id="repository">
      <h2>
        <Github size={18} /> Repository
      </h2>

      <p className="repository-link">
        <a href={url} target="_blank" rel="noreferrer noopener">
          {url}
        </a>
      </p>

      {!remote && <p className="muted">Sign in to load repository details.</p>}
      {loading && <p className="muted">Loading repository details…</p>}

      {repo && MESSAGES[repo.state] && (
        <p className="muted">{repo.detail || MESSAGES[repo.state]}</p>
      )}

      {repo?.state === "ok" && (
        <>
          <p className="repository-name">
            <strong>{repo.full_name}</strong>
            {repo.description && <span> — {repo.description}</span>}
          </p>
          <ul className="repository-facts">
            {repo.language && (
              <li>
                <strong>{repo.language}</strong> primary language
              </li>
            )}
            <li>
              <Star size={14} /> {repo.stars} stars
            </li>
            <li>
              <GitFork size={14} /> {repo.forks} forks
            </li>
          </ul>
          {repo.topics?.length > 0 && (
            <p className="muted small">Topics: {repo.topics.join(" · ")}</p>
          )}

          {repo.suggested_skills?.length > 0 && (
            <div className="suggested-skills">
              <h3>Suggested skills</h3>
              <p className="muted small">
                Read from the repository, not from your profile. Accept the ones
                you actually used.
              </p>
              <div className="tag-row">
                {repo.suggested_skills.map((skill) => (
                  <button
                    key={skill}
                    type="button"
                    className={`tag ${accepted.includes(skill) ? "tag-on" : ""}`}
                    onClick={() => accept(skill)}
                    disabled={accepted.includes(skill)}
                  >
                    {accepted.includes(skill) ? <Check size={12} /> : null} {skill}
                  </button>
                ))}
              </div>
              {accepted.length > 0 && (
                <p className="muted small">
                  {accepted.length} selected. Add them on your profile page — this
                  card never edits your skills for you.
                </p>
              )}
            </div>
          )}

          <button
            type="button"
            className="text-link"
            onClick={refresh}
            disabled={busy}
          >
            <RefreshCw size={13} /> {busy ? "Refreshing…" : "Refresh from GitHub"}
          </button>
        </>
      )}
    </section>
  );
}
