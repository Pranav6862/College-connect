import EvidenceFiles from "../components/EvidenceFiles";
import React from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { Plus, Search, ArrowUpRight, FileText, Users } from "lucide-react";
import useQueryState from "../hooks/useQueryState";
import { allPeople, campusActivity } from "../services/workspaceCatalog";
import { Heading, Avatar, Tags, Empty } from "../components/UI";
import { Button } from "../components/ui/button";
import { Input } from "@/components/ui/input";
export default function StudentPosts({ data, open }) {
  const people = allPeople(data),
    communityPosts = campusActivity(data);
  const location = useLocation();
  const [, setParams] = useSearchParams();
  const [q, setQ] = useQueryState("q", "");
  const [category, setCategory] = useQueryState("category", "All categories");
  const own = data.posts.map((p) => ({
    ...p,
    isOwn: true,
    author: {
      name: data.profile.name,
      initials: data.profile.name
        .split(" ")
        .map((s) => s[0])
        .join(""),
      course: [data.profile.course, data.profile.year]
        .filter(Boolean)
        .join(" · "),
    },
  }));
  const all = [
    ...own,
    ...communityPosts.map((p) => ({
      ...p,
      author: people.find((s) => s.id === p.authorId) || {
        name: p.authorName || "Campus member",
        initials: "CM",
        course: "",
      },
    })),
  ].sort((a, b) => b.date.localeCompare(a.date));
  const filtered = all.filter(
    (p) =>
      (category === "All categories" || p.category === category) &&
      (p.title + " " + p.description + " " + p.skills + " " + p.author.name)
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  return (
    <>
      <Heading title="Student Posts">
        <Button  onClick={() => open("post")}>
          <Plus size={16} />
          Create Post
        </Button>
      </Heading>
      <div className="posts-layout">
        <div>
          <div className="filter-panel student-post-filters">
            <div className="search-field">
              <Search size={17} />
              <Input
                aria-label="Search student posts"
                placeholder="Search posts, skills, or students"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
            <select
              aria-label="Filter student post category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {["All categories", ...new Set(all.map((p) => p.category))].map(
                (c) => (
                  <option key={c}>{c}</option>
                ),
              )}
            </select>
          </div>
          <div className="feed">
            {filtered.map((p) => (
              <article
                className="panel post campus-post"
                id={`post-${p.id}`}
                key={p.id}
              >
                <div className="post-author">
                  <Link
                    to={p.isOwn ? "/profile" : `/people/${p.authorId}`}
                    state={{ from: location.pathname + location.search }}
                  >
                    <Avatar name={p.author.initials} color={p.author.color} />
                  </Link>
                  <div>
                    <Link
                      to={p.isOwn ? "/profile" : `/people/${p.authorId}`}
                      state={{ from: location.pathname + location.search }}
                    >
                      <strong>{p.author.name}</strong>
                    </Link>
                    <span>{p.author.course}</span>
                  </div>
                  <time>{p.date}</time>
                </div>
                <div className="post-meta">
                  <span>{p.category}</span>
                  {p.visibility === "private" && <span>Only me</span>}
                  {p.status && <span className="post-status">{p.status}</span>}
                </div>
                <h2>{p.title}</h2>
                <p>{p.description}</p>
                <Tags
                  items={p.skills
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean)}
                />
                {data.remote && <EvidenceFiles files={p.files} />}
                <div className="campus-post-footer">
                  <Link
                    className="text-link"
                    to={p.isOwn ? "/profile" : `/people/${p.authorId}`}
                    state={{ from: location.pathname + location.search }}
                  >
                    View activity profile <ArrowUpRight size={15} />
                  </Link>
                  {data.remote && !p.isOwn && (
                    <button
                       className="text-link"
                      onClick={() =>
                        open("report", {
                          entity_type: "post",
                          id: p.id,
                          title: p.title,
                        })
                      }
                    >
                      Report
                    </button>
                  )}
                  {p.isOwn && (
                    <Link className="text-link" to="/posts">
                      Edit post
                    </Link>
                  )}
                </div>
              </article>
            ))}
            {!filtered.length && (
              <Empty title="No matching posts">
                <button
                   className="text-link"
                  onClick={() => {
                    setParams({});
                  }}
                >
                  Reset filters
                </button>
              </Empty>
            )}
          </div>
        </div>
        <aside className="posts-aside">
          <section className="panel">
            <span className="aside-icon">
              <FileText size={21} />
            </span>
            <h2>Your evolving profile</h2>
            <p>
              Published work and learning updates appear on your profile
              automatically.
            </p>
            <div className="profile-source-row">
              <span>Published posts</span>
              <strong>{data.posts.length}</strong>
            </div>
            <div className="profile-source-row">
              <span>Activity topics</span>
              <strong>
                {
                  new Set(
                    data.posts.flatMap((p) =>
                      p.skills
                        .split(",")
                        .map((s) => s.trim())
                        .filter(Boolean),
                    ),
                  ).size
                }
              </strong>
            </div>
            <Button asChild variant="secondary" className="w-full"><Link to="/profile">
              View Activity & Learning <ArrowUpRight size={15} />
            </Link></Button>
            <p className="evidence-notice">
              Post topics stay separate from your self-declared skills.
            </p>
          </section>
          <section className="panel">
            <span className="aside-icon">
              <Users size={21} />
            </span>
            <h2>Looking for teammates?</h2>
            <Button asChild className="w-full"><Link to="/recruitment">
              Project Recruitment <ArrowUpRight size={15} />
            </Link></Button>
          </section>
        </aside>
      </div>
    </>
  );
}
