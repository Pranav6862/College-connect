import React from "react";
import { Link } from "react-router-dom";

/**
 * MobileBottomNav
 *
 * Thumb-reachable tab bar shown on small screens. It mirrors the primary
 * sidebar sections but is capped at a few items by data/navigation.js so the
 * bar stays readable on a phone.
 *
 * Props
 *   nav             navigation sections
 *   activeSection   the section for the current route
 *   pending         pending invitation count (dot badge on Teams)
 */
export default function MobileBottomNav({ nav, activeSection, pending }) {
  return (
    <nav className="mobile-bottom-nav" aria-label="Mobile main navigation">
      {nav.map(({ id, path, icon: Icon, label }) => (
        <Link
          key={id}
          to={path}
          className={activeSection?.id === id ? "active" : ""}
          aria-current={activeSection?.id === id ? "page" : undefined}
        >
          <span>
            <Icon size={20} />
            {id === "teams" && pending > 0 && <i />}
          </span>
          {label}
        </Link>
      ))}
    </nav>
  );
}
