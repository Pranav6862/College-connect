import React from "react";
import DepthMark from "./experience/DepthMark";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  Compass,
  FolderKanban,
  Handshake,
  Plus,
  Search,
  Users,
} from "lucide-react";
import { Button } from "./ui/button";
import { Input } from "@/components/ui/input";

const shortcuts = [
  {
    to: "/projects",
    icon: Compass,
    title: "Explore projects",
    subtitle: "Find your next opportunity",
  },
  {
    to: "/teams",
    icon: FolderKanban,
    title: "Your teams",
    subtitle: "Keep your work moving",
  },
  {
    to: "/skills",
    icon: Handshake,
    title: "Skill Exchange",
    subtitle: "Learn something. Share something.",
  },
];

export default function DashboardHero({ name, open }) {
  const navigate = useNavigate();
  return (
    <>
      <section className="dashboard-hero" aria-label="Workspace overview">
        <DepthMark className="dashboard-depth-mark" />
        <div className="hero-eyebrow">
          <span className="workspace-label">
            <span /> YOUR CAMPUS WORKSPACE
          </span>
          <span className="date-label">
            {new Intl.DateTimeFormat("en", {
              weekday: "long",
              month: "short",
              day: "numeric",
            }).format(new Date())}
          </span>
        </div>
        <div className="dashboard-heading">
          <div>
            <h1>
              Welcome back, {name.split(" ")[0]}
              <span className="greeting-dot">.</span>
            </h1>
            <p className="dashboard-subtitle">
              Good ideas start with the right people.
            </p>
          </div>
          <div className="heading-actions home-create-actions">
            <Button  variant="secondary" onClick={() => open("requirement")}>
              <Users size={16} />
              Post a Project Requirement
            </Button>
            <Button  onClick={() => open("post")}>
              <Plus size={16} />
              Create Post
            </Button>
          </div>
        </div>
        <form
          className="dashboard-search"
          onSubmit={(event) => {
            event.preventDefault();
            const search = new FormData(event.currentTarget)
              .get("search")
              .trim();
            navigate(
              search
                ? `/projects?q=${encodeURIComponent(search)}`
                : "/projects",
            );
          }}
        >
          <Search size={20} />
          <Input
            name="search"
            aria-label="Search projects"
            placeholder="What would you like to work on?"
          />
          <button
            type="submit"
             className="search-submit"
            aria-label="Find projects"
          >
            <ArrowRight size={19} />
          </button>
        </form>
      </section>
      <nav className="workspace-shortcuts" aria-label="Workspace shortcuts">
        {shortcuts.map(({ to, icon: Icon, title, subtitle }) => (
          <Link to={to} key={to}>
            <span className="shortcut-icon">
              <Icon size={21} />
            </span>
            <span>
              <strong>{title}</strong>
              <small>{subtitle}</small>
            </span>
            <ArrowUpRight size={16} />
          </Link>
        ))}
      </nav>
    </>
  );
}
