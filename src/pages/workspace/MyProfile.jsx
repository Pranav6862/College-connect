import React, { useState } from "react";
import { Button } from "../../components/ui/button";
import { Link } from "react-router-dom";
import { Pencil, ExternalLink, ArrowUpRight } from "lucide-react";
import { ownParticipation } from "../../services/teamParticipation";
import ProfileSuggestions from "../../components/ProfileSuggestions";
import { LinkEditor, LinkList } from "../../components/ProfileLinks";
import ActivityProfile from "../../components/ActivityProfile";
import { Heading, Tags, Avatar, AvailabilityBadge } from "../../components/UI";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export default function MyProfile({ data, update, notify }) {
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState(""),
    [saving, setSaving] = useState(false);
  // Links are a list, so they cannot ride along in FormData like a text field.
  const [links, setLinks] = useState(() => data.profile.links || []);
  // A checkbox also cannot ride along in FormData the way a text field can:
  // an unchecked box is simply absent, which would read as "cleared" on every
  // save. Keep it in state so the saved value is always explicit.
  const [openToProjects, setOpenToProjects] = useState(
    data.profile.open_to_projects !== false,
  );
  const p = data.profile;
  return (
    <>
      <Heading title="My Profile">
        <Button variant="secondary" onClick={() => setEditing(!editing)}>
          <Pencil size={16} />
          {editing ? "Cancel" : "Edit profile"}
        </Button>
      </Heading>
      <div className="profile-header panel">
        <Avatar
          name={p.name
            .split(" ")
            .map((x) => x[0])
            .join("")}
          color="sage"
        />
        <div>
          <h1>{p.name}</h1>
          {(p.course || p.year) && (
            <p>{[p.course, p.year].filter(Boolean).join(" · ")}</p>
          )}
        </div>
        <AvailabilityBadge open={p.open_to_projects !== false} />
      </div>
      {editing ? (
        <form
          className="panel profile-form"
          onSubmit={async (e) => {
            e.preventDefault();
            setSaving(true);
            setError("");
            try {
              await update("profile", {
                ...data.profile,
                ...Object.fromEntries(new FormData(e.currentTarget)),
                links,
                open_to_projects: openToProjects,
              });
              setEditing(false);
              notify("Profile saved");
            } catch (error) {
              setError(error.message);
            } finally {
              setSaving(false);
            }
          }}
        >
          <div className="form-grid">
            {[
              ["name", "Full name"],
              ["course", "Course"],
              ["year", "Academic year"],
              ["role", "Preferred role"],
              ["skills", "Skills (comma separated)"],
              ["interests", "Interests"],
              ["availability", "Weekly availability"],
              ["portfolio", "Portfolio URL"],
            ].map(([key, label]) => (
              <label key={key}>
                {label}
                <Input
                  name={key}
                  defaultValue={p[key]}
                  required={["name", "course", "year"].includes(key)}
                  type={key === "portfolio" ? "url" : "text"}
                />
              </label>
            ))}
          </div>
          <label>
            About you
            <Textarea name="bio" defaultValue={p.bio} />
          </label>
          <LinkEditor value={links} onChange={setLinks} />
          <label className="checkbox-label">
            <input
              type="checkbox"
              name="open_to_projects"
              checked={openToProjects}
              onChange={(e) => setOpenToProjects(e.target.checked)}
            />
            Available for new projects. Unchecked shows "Not available" on your
            profile and hides you from Find Teammates.
          </label>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <Button disabled={saving}>
            {saving ? "Saving…" : "Save profile"}
          </Button>
        </form>
      ) : (
        <div className="detail-grid">
          <section className="panel">
            {p.bio && (
              <>
                <h2>About</h2>
                <p>{p.bio}</p>
              </>
            )}
            {p.skills.trim() && (
              <>
                <h2>Self-declared skills</h2>
                <Tags items={p.skills.split(",").map((x) => x.trim())} />
              </>
            )}
            {p.interests && (
              <>
                <h2>Interests</h2>
                <p>{p.interests}</p>
              </>
            )}
            {p.role && (
              <>
                <h2>Preferred role</h2>
                <p>{p.role}</p>
              </>
            )}
            {p.availability && (
              <>
                <h2>Availability</h2>
                <p>{p.availability}</p>
              </>
            )}
            {p.portfolio && (
              <a
                href={p.portfolio}
                target="_blank"
                rel="noreferrer"
                className="text-link"
              >
                Portfolio <ExternalLink size={15} />
              </a>
            )}
              {p.links?.length > 0 && (
                <>
                  <h2>Links</h2>
                  <LinkList links={p.links} />
                </>
              )}
              {/* An empty panel is worse than a prompt: say what is missing. */}
              {!p.bio &&
                !p.skills.trim() &&
                !p.interests &&
                !p.role &&
                !p.availability &&
                !p.portfolio &&
                !(p.links?.length > 0) && (
                  <p className="muted">
                    Your profile is empty. Add a course, your skills and
                    availability so teammates can find you.
                  </p>
                )}
          </section>
          <section>
            <div className="panel">
              <h2>Recent work & activity</h2>
              {data.posts.slice(0, 3).map((post) => (
                <Link className="activity-link" to="/posts" key={post.id}>
                  <span className="eyebrow">{post.category}</span>
                  <h3>{post.title}</h3>
                  <span className="muted">{post.date}</span>
                </Link>
              ))}
              {!data.posts.length && (
                <Link to="/posts">Add your first post</Link>
              )}
              {/* Kept inside the panel so it shares the panel's padding and
                  lines up with the content above instead of floating below. */}
              <Button asChild variant="secondary" className="portfolio-link">
                <Link to="/portfolio">
                  View portfolio <ArrowUpRight size={15} />
                </Link>
              </Button>
            </div>
          </section>
        </div>
      )}
      {!editing && (
        <>
          <ProfileSuggestions data={data} update={update} notify={notify} />
          <ActivityProfile posts={data.posts} own />
          <section className="panel">
            <h2>Recorded project participation</h2>
            {!data.teams.some((t) => t.status === "Completed") && (
              <p className="muted">
                No completed team projects yet. Contributions appear here once a
                project you joined is completed.
              </p>
            )}
            {data.teams
              .filter((t) => t.status === "Completed")
              .map((t) => {
                const member = ownParticipation(t, data.profile);
                return (
                  <div className="activity-link" key={t.id}>
                    <h3>{t.title}</h3>
                    <p>
                      {member?.role || t.role} ·{" "}
                      {member?.contribution || "Contribution not recorded"}
                    </p>
                    <Link className="text-link" to="/teams?tab=completed">
                      View participation record
                    </Link>
                  </div>
                );
              })}
          </section>
        </>
      )}
    </>
  );
}
