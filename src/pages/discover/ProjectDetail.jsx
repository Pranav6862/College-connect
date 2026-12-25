import React from "react";
import { Link, useParams, useLocation } from "react-router-dom";
import {
  ArrowLeft,
  Check,
  Clock,
  Users,
  ArrowUpRight,
} from "lucide-react";
import RecommendedMembers from "../../components/RecommendedMembers";
import RepositoryCard from "../../components/RepositoryCard";
import { allProjects } from "../../services/workspaceCatalog";
import {
  Heading,
  Avatar,
  Tags,
  Empty,
} from "../../components/UI";
import { Button } from "../../components/ui/button";

export default function ProjectDetail({ data, open }) {
  const location = useLocation();
  const from = location.state?.from || "/projects";
  const { id } = useParams();
  const p = allProjects(data).find((x) => String(x.id) === id);
  if (!p)
    return (
      <Empty title="Project not found">
        <Link to="/projects">Explore projects</Link>
      </Empty>
    );
  const joined = data.remote && data.teams.some((t) => t.projectId === p.id);
  const openRoles = p.roles.filter(
    (role) =>
      !data.remote ||
      p.roleRequirements[role].vacancies > p.roleRequirements[role].filled,
  );
  const applied = data.applications.some(
    (x) => x.projectId === p.id && x.status !== "Withdrawn",
  );
  return (
    <>
      <Link className="back-link" to={from}>
        <ArrowLeft size={16} />
        {from.startsWith("/recruitment")
          ? "Project Recruitment"
          : from.startsWith("/faculty")
            ? "Project Requirements"
            : from === "/"
              ? "Home"
              : "Explore Projects"}
      </Link>
      <Heading title={p.title}>
        <span className="status">
          <i />
          {p.status}
        </span>
      </Heading>
      <div className="detail-grid">
        <section className="panel detail-main">
          <span className="eyebrow">{p.category}</span>
          <h2>Project objective</h2>
          <p>{p.summary}</p>
          {!data.remote && <h2>What we'll build</h2>}
          <p hidden={data.remote}>
            A working prototype, tested with students and documented so the next
            team can keep building. We work in weekly milestones, share
            progress, and learn from one another.
          </p>
          <h2>Skills & technologies</h2>
          <Tags items={p.skills} />
          <h2>{data.remote ? "Roles" : "Open roles"}</h2>
          {p.roles.map((r) => (
            <div className="list-row" key={r}>
              <strong>{r}</strong>
              <span>
                {data.remote
                  ? Math.max(
                      0,
                      p.roleRequirements[r].vacancies -
                        p.roleRequirements[r].filled,
                    )
                  : p.roleRequirements?.[r]?.vacancies || 1}{" "}
                openings
              </span>
            </div>
          ))}
          <RepositoryCard projectId={p.id} url={p.url} remote={data.remote} />
          <h2>{data.remote ? "Project owner" : "Current members"}</h2>
          <div className="member-list">
            <Avatar name={p.initials} />
            <div>
              <strong>{p.owner}</strong>
              <p>Project owner</p>
            </div>
            {!data.remote && (
              <>
                <Avatar name="AM" />
                <span>Student collaborators</span>
              </>
            )}
          </div>
        </section>
        <aside>
          <section className="panel">
            <h2>
              {data.requirements.some((x) => x.id === p.id)
                ? "Your recruitment"
                : "Join the team"}
            </h2>
            {(!data.remote || p.ownerId === data.user.id) && (
              <a className="recommend-jump" href="#recommended-members">
                <Users size={16} />
                Recommended Members <ArrowUpRight size={15} />
              </a>
            )}
            <div className="fact">
              <Users size={18} />
              {p.members} of {p.size} members
            </div>
            <div className="fact">
              <Clock size={18} />
              {p.availability}
            </div>
            <div className="fact">
              <Check size={18} />
              {p.level}
            </div>
            {p.reason && <div className="match-reason">{p.reason}</div>}
            <Button asChild variant="secondary" className="w-full"><Link style={{ marginBottom: 12 }} to={`/projects/${p.id}/skill-gaps`}>
              Your Skill Gaps <ArrowUpRight size={15} />
            </Link></Button>
            <Button
               className="w-full"
              disabled={
                applied ||
                (data.remote && data.user.role !== "student") ||
                p.members >= p.size ||
                (data.remote && !openRoles.length) ||
                (data.remote &&
                  (p.members >= p.size ||
                    data.teams.some((t) => t.projectId === p.id))) ||
                p.status !== "Recruiting" ||
                data.requirements.some((x) => x.id === p.id)
              }
              onClick={() =>
                open("apply", data.remote ? { ...p, roles: openRoles } : p)
              }
            >
              {data.requirements.some((x) => x.id === p.id)
                ? "You own this requirement"
                : joined
                  ? "Already on this team"
                  : data.remote && data.user.role !== "student"
                    ? "Student applications only"
                    : data.remote && !openRoles.length
                      ? "No open roles"
                      : applied
                        ? "Application sent"
                        : p.status !== "Recruiting"
                          ? "Recruitment closed"
                          : p.members >= p.size
                            ? "Team is full"
                            : "Apply to project"}
            </Button>
          </section>
        </aside>
      </div>
      {data.remote && (
        <button
           className="text-link"
          onClick={() =>
            open("report", { entity_type: "project", id: p.id, title: p.title })
          }
        >
          Report requirement
        </button>
      )}
      <RecommendedMembers project={p} data={data} open={open} />
    </>
  );
}
