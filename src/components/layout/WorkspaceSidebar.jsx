import React from "react";
import { Link } from "react-router-dom";
import { GraduationCap, Plus, Settings, X } from "lucide-react";
import { Avatar } from "../UI";
import initials from "../../utils/initials";
import { Button } from "../ui/button";

/**
 * WorkspaceSidebar
 *
 * The left-hand navigation panel. It has two modes that share one markup tree:
 *
 *   - Desktop: a persistent column that can be collapsed (`sidebar-collapsed`
 *     on the app shell) or shown.
 *   - Mobile (<= 700px): an overlay drawer opened by the topbar menu button.
 *
 * Accessibility is handled by the caller through `inert` / `aria-hidden` while
 * the sidebar is off-screen, so the markup stays identical in both modes.
 *
 * Props
 *   role            "student" | "faculty" | "admin" — controls labels and nav items
 *   data            workspace data (read-only here)
 *   nav             navigation sections from data/navigation.js
 *   activeSection   the section matching the current URL
 *   pending         number of pending team invitations, shown as a badge
 *   drawerOpen      true when the mobile drawer is open
 *   navigationHidden true when the panel is collapsed/off-screen
 *   onNavigate      called after a link is followed (closes the mobile drawer)
 *   onClose         called by the close button / role switch
 *   onOpenModal     opens a create dialog, e.g. onOpenModal("post")
 *   onRoleChange    changes the preview role (local prototype mode only)
 *   signInLabel     text for the account link at the bottom
 */
export default function WorkspaceSidebar({
  role,
  data,
  nav,
  activeSection,
  pending,
  drawerOpen,
  navigationHidden,
  onNavigate,
  onClose,
  onOpenModal,
  onRoleChange,
  signInLabel,
}) {
  return (
    <aside
      id="workspace-navigation"
      inert={navigationHidden ? true : undefined}
      aria-hidden={navigationHidden ? true : undefined}
      role={drawerOpen ? "dialog" : undefined}
      aria-modal={drawerOpen ? true : undefined}
      aria-label="Workspace navigation"
      className={`sidebar ${drawerOpen ? "is-open" : ""}`}
    >
      <Button
         variant="ghost" className="icon-button sidebar-close"
        aria-label="Close navigation"
        onClick={onClose}
      >
        <X size={20} />
      </Button>
      <Link className="brand" to="/">
        <span className="brand-mark">
          <GraduationCap size={24} />
        </span>
        <span>
          college<span className="brand-light">connect</span>
          <small>CAMPUS COLLABORATION</small>
        </span>
      </Link>
      <div className="campus-switch">
        <span className="campus-icon">
          <GraduationCap size={17} />
        </span>
        <div>
          <strong>Campus workspace</strong>
          <span>
            {role === "student"
              ? "Discover. Build. Learn."
              : role === "faculty"
                ? "Academic management"
                : "Platform management"}
          </span>
        </div>
      </div>
      <div className="nav-label">WORKSPACE</div>
      <nav className="main-nav" aria-label="Main navigation">
        {nav.map(({ id, path, icon: Icon, label }) => (
          <Link
            key={id}
            to={path}
            onClick={onNavigate}
            className={activeSection?.id === id ? "active" : ""}
            aria-current={activeSection?.id === id ? "page" : undefined}
          >
            <Icon size={19} />
            <span>{label}</span>
            {id === "teams" && pending > 0 && (
              <span className="nav-count">{pending}</span>
            )}
          </Link>
        ))}
      </nav>
      {role === "student" && (
        <button
           className="sidebar-create"
          onClick={() => {
            onNavigate();
            onOpenModal("post");
          }}
        >
          <Plus size={17} />
          Create Post
        </button>
      )}
      <div className="sidebar-bottom">
        <div className="prototype-label">
          <span />
          {data.remote ? "CONNECTED · POSTGRESQL" : "LOCAL PROTOTYPE"}
        </div>
        <label className="role-switch">
          {data.remote ? "Account role" : "Preview as"}
          <select
            aria-label="Preview role"
            disabled={!!data.remote}
            value={role}
            onChange={(e) => {
              onRoleChange(e.target.value);
              onClose();
            }}
          >
            <option value="student">Student</option>
            <option value="faculty">Faculty</option>
            <option value="admin">Administrator</option>
          </select>
        </label>
        <Link to="/account" className="text-link">
          {signInLabel}
        </Link>
        <Link className="sidebar-profile" to="/profile" onClick={onNavigate}>
          <Avatar name={initials(data.profile.name)} color="sage" />
          <div>
            <strong>{data.profile.name}</strong>
            {(data.profile.course || data.profile.year) && (
              <span>
                {[data.profile.course, data.profile.year]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            )}
          </div>
          <Settings size={16} />
        </Link>
      </div>
    </aside>
  );
}
