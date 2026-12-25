import React, { useEffect, useState } from "react";
import { get } from "../services/api";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, CalendarDays, Users, ArrowUpRight } from "lucide-react";
import { allProjects } from "../services/workspaceCatalog";
import { Heading, Empty } from "../components/UI";
import useQueryState from "../hooks/useQueryState";
import { studentGaps, mentionsSkill } from "../services/studentGapAnalysis";
import { Button } from "../components/ui/button";
export default function StudentSkillGaps({ data, open }) {
  const { id } = useParams();
  const p = allProjects(data).find((p) => String(p.id) === id);
  const [role, setRole] = useQueryState("role", p?.roles[0] || "");
  const selected = p?.roles.includes(role) ? role : p?.roles[0];
  const [remoteGaps, setRemoteGaps] = useState(null);
  const [gapError, setGapError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!data.remote || !p || !selected) return;
    let active = true;
    setRemoteGaps(null);
    setGapError("");
    get(`/projects/${p.id}/my-skill-gaps?role=${encodeURIComponent(selected)}`)
      .then((result) => { if (active) setRemoteGaps({ ...result, projectId: p.id }); })
      .catch((error) => { if (active) setGapError(error.message); });
    return () => { active = false; };
  }, [data.remote, p, selected, data.profile, data.posts, data.profileReviews, retry]);
  if (!p) return <Empty title="Project not found" />;
  if (data.remote && gapError) return <div className="panel" role="alert"><p>{gapError}</p><Button  variant="secondary" onClick={() => setRetry((n) => n + 1)}>Retry skill gaps</Button></div>;
  if (data.remote && (!remoteGaps || remoteGaps.role !== selected || remoteGaps.projectId !== p.id)) return <div className="panel" role="status">Loading skill gaps…</div>;
  const gaps = data.remote ? {
    ...remoteGaps,
    skills: remoteGaps.skills.map((row) => ({
      ...row,
      evidence: row.source_post_ids.map((id) => ({ id })),
    })),
  } : studentGaps(data, p, selected);
  const develop = gaps.skills.filter((s) => s.status !== "Self-declared");
  return (
    <>
      <Link className="back-link" to={`/projects/${p.id}`}>
        <ArrowLeft size={16} />
        {p.title}
      </Link>
      <Heading title="Your Skill Gaps">
        <Button asChild variant="secondary"><Link to="/profile#profile-updates">
          Review profile updates
        </Link></Button>
      </Heading>
      <div className="panel">
        <label className="field-label">
          Project role
          <select
            aria-label="Project role"
            value={selected}
            onChange={(e) => setRole(e.target.value)}
          >
            {p.roles.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </label>
        <p className="evidence-notice">
          Self-declared skills and activity evidence are shown separately. An
          unlisted skill does not mean you cannot do it.
        </p>
        {gaps.projectWide && (
          <p className="evidence-notice">
            This requirement has no role-specific skill list yet. Showing
            project-wide skills.
          </p>
        )}
        {gaps.skills.map((row) => (
          <div className="list-row" key={row.skill}>
            <div>
              <strong>{row.skill}</strong>
              <p>
                {row.required ? "Required" : "Desirable"}
                {row.evidence.length > 0 && (
                  <>
                    {" "}
                    ·{" "}
                    <Link
                      className="text-link"
                      to={`/posts#post-${row.evidence[0].id}`}
                    >
                      View activity evidence
                    </Link>
                  </>
                )}
              </p>
            </div>
            <span
              className={`state ${row.status === "Not yet evidenced" ? "amber" : ""}`}
            >
              {row.status}
            </span>
          </div>
        ))}
      </div>
      <div className="detail-grid">
        <section className="panel">
          <h2>
            <Users size={18} /> Skill Exchange partners
          </h2>
          {develop.length === 0 && (
            <p>
              No additional skills identified for this role. You can still
              explore peer learning.
            </p>
          )}
          {develop.map((row) => {
            const offers = data.exchanges.filter(
              (x) =>
                x.type === "Offering" &&
                (!data.remote || gaps.partners.some((partner) => partner.id === x.id)) &&
                mentionsSkill(
                  (x.skills || []).join?.(",") || x.skill,
                  row.skill,
                ),
            );
            return (
              <div key={row.skill} className="learning-path">
                <h3>{row.skill}</h3>
                {offers.length ? (
                  offers.map((offer) => (
                    <div className="list-row" key={offer.id}>
                      <div>
                        <strong>{offer.name}</strong>
                        <p>
                          {offer.skill} · {offer.availability}
                        </p>
                      </div>
                      <Button
                         variant="secondary"
                        onClick={() => open("connect", offer)}
                      >
                        Connect
                      </Button>
                    </div>
                  ))
                ) : (
                  <p>
                    No matching help offers.{" "}
                    <Link className="text-link" to="/skills">
                      Request help <ArrowUpRight size={13} />
                    </Link>
                  </p>
                )}
              </div>
            );
          })}
          <Link className="text-link" to="/skills">
            Explore Skill Exchange <ArrowUpRight size={15} />
          </Link>
        </section>
        <section className="panel">
          <h2>
            <CalendarDays size={18} /> Relevant workshops
          </h2>
          {data.workshops
            .filter(
              (w) =>
                (data.remote ? gaps.workshops.some((workshop) => workshop.id === w.id) : w.status !== "Cancelled") &&
                develop.some((row) => mentionsSkill(w.skills, row.skill)),
            )
            .map((w) => (
              <Link className="activity-link" to="/workshops" key={w.id}>
                <h3>{w.title}</h3>
                <span className="muted">
                  {w.date} · {w.skills}
                </span>
              </Link>
            ))}
          {!data.workshops.some(
            (w) =>
              (data.remote ? gaps.workshops.some((workshop) => workshop.id === w.id) : w.status !== "Cancelled") &&
              develop.some((row) => mentionsSkill(w.skills, row.skill)),
          ) && <p>No matching workshops currently listed.</p>}
          <Link className="text-link" to="/workshops">
            All workshops <ArrowUpRight size={15} />
          </Link>
        </section>
      </div>
    </>
  );
}
