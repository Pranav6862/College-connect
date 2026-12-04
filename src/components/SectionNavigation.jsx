import React from "react";
import { Link } from "react-router-dom";
export default function SectionNavigation({ section, pathname, pending }) {
  if (!section?.items.length) return null;
  const selectedPath = pathname.startsWith("/projects/")
    ? section.id === "teams"
      ? "/recruitment"
      : section.id === "projects"
        ? "/faculty"
        : "/projects"
    : pathname.startsWith("/people/")
      ? "/teammates"
      : pathname;
  return (
    <nav
      className="section-navigation"
      aria-label={`${section.label} sections`}
    >
      {section.items.map(([url, label]) => (
        <Link
          to={url}
          key={url}
          className={url === selectedPath ? "active" : ""}
          aria-current={url === selectedPath ? "page" : undefined}
        >
          {label}
          {url === "/applications" && pending > 0 && (
            <span className="count">{pending}</span>
          )}
        </Link>
      ))}
    </nav>
  );
}
