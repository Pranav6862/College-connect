import React from "react";
import { Link } from "react-router-dom";
import { Menu } from "lucide-react";
import { Avatar } from "../UI";
import initials from "../../utils/initials";
import Notifications from "../Notifications";

/**
 * WorkspaceTopbar
 *
 * The header above the page content. On small screens the menu button opens
 * the sidebar drawer; on desktop it collapses/expands the sidebar column.
 *
 * Props
 *   role, data        workspace role and data
 *   activeSection     current navigation section (breadcrumb prefix)
 *   activeTitle       human-readable page title (breadcrumb tail)
 *   smallScreen       true below the 700px breakpoint
 *   drawerOpen        mobile drawer state
 *   desktopCollapsed  desktop sidebar state
 *   onToggleMenu      switches between drawer and collapse behaviour
 *   saving            true while a save is in flight
 *   dismissKey        changes when the layout changes, used by Notifications
 */
export default function WorkspaceTopbar({
  role,
  data,
  activeSection,
  activeTitle,
  smallScreen,
  drawerOpen,
  desktopCollapsed,
  onToggleMenu,
  update,
  saving,
  dismissKey,
}) {
  return (
    <header className="topbar">
      <button
        className={`icon-button ${smallScreen ? "mobile-menu" : "desktop-menu"}`}
        aria-label={
          smallScreen
            ? "Open navigation"
            : desktopCollapsed
              ? "Show sidebar"
              : "Hide sidebar"
        }
        aria-expanded={smallScreen ? drawerOpen : !desktopCollapsed}
        aria-controls="workspace-navigation"
        onClick={onToggleMenu}
      >
        <Menu size={22} />
      </button>
      <div className="breadcrumb">
        {activeSection?.label !== activeTitle && (
          <>
            {activeSection?.label || "Workspace"}
            <span>/</span>
          </>
        )}
        <strong>{activeTitle}</strong>
      </div>
      <div className="topbar-right">
        <Link className="workspace-context" to="/account">
          <span
            className={`connection-dot ${data.remote ? "connected" : ""}`}
          />
          {role === "admin"
            ? "Admin"
            : role === "faculty"
              ? "Faculty"
              : "Student"}{" "}
          workspace
        </Link>
        <span className="topbar-divider" />
        <Notifications
          items={data.notifications}
          update={update}
          saving={saving}
          dismissKey={dismissKey}
        />
        <Link
          to="/profile"
          aria-label={`My profile — ${initials(data.profile.name)}`}
        >
          <Avatar name={initials(data.profile.name)} small />
        </Link>
      </div>
    </header>
  );
}
