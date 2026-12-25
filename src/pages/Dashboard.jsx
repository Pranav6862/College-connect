import React from "react";
import DashboardHero from "../components/DashboardHero";
import LiveRecommendations from "../components/LiveRecommendations";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  Clock,
  Users,
  CalendarDays,
  ChevronRight,
  Sparkles,
  CircleCheck as CheckCircleIcon,
} from "lucide-react";
import { allProjects, allPeople, campusActivity } from "../services/workspaceCatalog";
import { Avatar, ProjectCard } from "../components/UI";
import { Button } from "../components/ui/button";
export default function Dashboard({ data, open }) {
  const projects = allProjects(data),
    people = allPeople(data).filter(
      (p) => !data.remote || p.id !== data.user.id,
    ),
    communityPosts = campusActivity(data);
  const currentTeam = data.teams.find((t) => t.status !== "Completed");
  const pendingInvites = data.invitations.filter(
    (i) => i.status === "Pending",
  ).length;
  const pendingApplications = data.applications.filter(
    (i) => i.status === "Under review",
  ).length;
  return (
    <>
      <DashboardHero name={data.profile.name} open={open} />
      {(pendingInvites > 0 || pendingApplications > 0) && (
        <div className="home-attention-links">
          {pendingInvites > 0 && (
            <Link to="/applications?tab=invitations">
              <span className="notification-count">{pendingInvites}</span>{" "}
              {pendingInvites === 1 ? "Team invitation" : "Team invitations"}
              <ArrowRight size={14} />
            </Link>
          )}
          {pendingApplications > 0 && (
            <Link to="/applications">
              <Clock size={15} />
              {pendingApplications}{" "}
              {pendingApplications === 1 ? "application" : "applications"} under
              review
              <ArrowRight size={14} />
            </Link>
          )}
        </div>
      )}
      <div className="dashboard-columns">
        <div className="main-column">
          <section className="team-section home-workspace">
            <div className="section-heading">
              <h2>Your workspace</h2>
              <Link to="/teams">
                My teams <ArrowRight size={15} />
              </Link>
            </div>
            {currentTeam ? (
              <div className="workspace">
                <div className="workspace-icon">
                  <BookIcon />
                </div>
                <div>
                  <strong>{currentTeam.title}</strong>
                  <p>{currentTeam.activity}</p>
                  <span>{currentTeam.date}</span>
                </div>
                <div className="stack">
                  {currentTeam.members.slice(0, 3).map((name) => (
                    <Avatar
                      key={name}
                      name={name
                        .split(" ")
                        .map((n) => n[0])
                        .join("")}
                      small
                    />
                  ))}
                </div>
                <Link to="/teams" aria-label="Open team">
                  <ChevronRight size={19} />
                </Link>
              </div>
            ) : (
              <div className="workspace">
                <Users size={20} />
                <div>
                  <strong>No current team</strong>
                  <p>Find a project or recruit your teammates.</p>
                </div>
                <Link className="text-link" to="/projects">
                  Explore Projects <ArrowRight size={15} />
                </Link>
              </div>
            )}
          </section>

          {data.remote ? (
            <LiveRecommendations data={data} open={open} />
          ) : (
            <section>
              <div className="section-heading">
                <h2>
                  Projects for you{" "}
                  <span className="count">{projects.length}</span>
                </h2>
                <Link to="/projects">
                  Explore all <ArrowRight size={15} />
                </Link>
              </div>
              <div className="recommend-note">
                <Sparkles size={15} /> Curated project preview{" "}
                <Link to="/profile">Edit profile</Link>
              </div>
              <div className="project-grid">
                {projects.slice(0, 2).map((p) => (
                  <ProjectCard key={p.id} project={p} />
                ))}
              </div>
            </section>
          )}
          {communityPosts.length > 0 && (
          <section className="dashboard-posts-section">
            <div className="section-heading">
              <h2>Student Posts</h2>
              <Link to="/student-posts">
                View posts <ArrowRight size={15} />
              </Link>
            </div>
            <div className="dashboard-post-list">
              {communityPosts.slice(0, 2).map((post) => {
                const author = people.find((x) => x.id === post.authorId) || {
                  name: post.authorName || "Campus member",
                  initials: "CM",
                };
                return (
                  <Link key={post.id} to={`/student-posts#post-${post.id}`}>
                    <Avatar name={author.initials} color={author.color} />
                    <div>
                      <span>
                        {author.name} · {post.category}
                      </span>
                      <strong>{post.title}</strong>
                      <small>{post.skills}</small>
                    </div>
                    <ArrowUpRight size={16} />
                  </Link>
                );
              })}
            </div>
          </section>
          )}
          {people.length > 0 && (
          <section className="teammate-section">
            <div className="section-heading">
              <h2>Meet your next teammate</h2>
              <Link to="/teammates">
                Find teammates <ArrowRight size={15} />
              </Link>
            </div>
            <div className="people-row">
              {people.slice(0, 3).map((p) => (
                <Link to={`/people/${p.id}`} className="person-mini" key={p.id}>
                  <Avatar name={p.initials} color={p.color} />
                  <strong>{p.name}</strong>
                  <span>{p.role}</span>
                  <div className="mini-skill">
                    {p.skills.slice(0, 2).join(" · ")}
                  </div>
                  <span className="person-link">
                    View profile <ArrowUpRight size={14} />
                  </span>
                </Link>
              ))}
            </div>
          </section>
          )}
        </div>
        <aside className="right-column">
          <section className="attention-panel">
            <div className="section-heading">
              <h2>Needs your attention</h2>
              <span className="notification-count">
                {data.invitations.filter((x) => x.status === "Pending").length +
                  data.applications.filter((x) => x.status === "Under review")
                    .length}
              </span>
            </div>
            {data.invitations
              .filter((x) => x.status === "Pending")
              .slice(0, 1)
              .map((x) => (
                <div className="attention-item" key={x.id}>
                  <div className="attention-type">
                    <span className="tiny-icon">
                      <Users size={15} />
                    </span>
                    TEAM INVITATION
                  </div>
                  <strong>{x.title}</strong>
                  <p>
                    {x.from} invited you as a {x.role.toLowerCase()}.
                  </p>
                  <Button asChild variant="secondary" className="w-full"><Link to="/applications?tab=invitations">
                    Review invitation <ArrowRight size={15} />
                  </Link></Button>
                </div>
              ))}
            {pendingApplications > 0 ? (
              <Link to="/applications" className="application-note">
                <Clock size={18} />
                <div>
                  <strong>
                    {
                      data.applications.filter(
                        (x) => x.status === "Under review",
                      ).length
                    }{" "}
                    {pendingApplications === 1 ? "application" : "applications"}{" "}
                    under review
                  </strong>
                  <span>View application status</span>
                </div>
                <ChevronRight size={16} />
              </Link>
            ) : (
              <div className="attention-clear">
                <CheckCircleIcon />
                <div>
                  <strong>
                    {pendingInvites
                      ? "No applications in review"
                      : "You’re all caught up"}
                  </strong>
                  <p>
                    {pendingInvites
                      ? "Review your invitation above."
                      : "Explore a project when you’re ready."}
                  </p>
                </div>
              </div>
            )}
          </section>
          <section className="workshop-panel">
            <div className="section-heading">
              <h2>On campus</h2>
              <CalendarDays size={17} />
            </div>
            <div className="workshop-date">
              <strong>
                {data.remote
                  ? data.workshops[0]?.date?.slice(8, 10) || "—"
                  : "02"}
              </strong>
              <span>
                {data.remote
                  ? data.workshops[0]?.date?.slice(0, 7) || ""
                  : "NOV"}
              </span>
            </div>
            <div className="workshop-info">
              <span className="eyebrow">WORKSHOP</span>
              <h3>
                {data.workshops[0]?.title ||
                  (data.remote
                    ? "No workshops published"
                    : "Intro to practical machine learning")}
              </h3>
              <p>
                {data.remote
                  ? data.workshops[0]?.location || ""
                  : "3:00 PM · Innovation Lab"}
              </p>
            </div>
            <Link to="/workshops" className="text-link">
              {data.remote && !data.workshops[0]
                ? "Browse workshops"
                : "View workshop"}{" "}
              <ArrowUpRight size={16} />
            </Link>
          </section>
        </aside>
      </div>
      <footer className="page-footer">
        <span>
          {data.remote
            ? "Connected account · Changes saved to PostgreSQL"
            : "Local prototype · Changes saved in this browser"}
        </span>
        <span>
          College Connect <span className="footer-dot">·</span> Campus workspace
        </span>
      </footer>
    </>
  );
}
function BookIcon() {
  return <Users size={22} />;
}
