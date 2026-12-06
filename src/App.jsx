import React, { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { isNative } from "./mobile/config.js";
import useMediaQuery from "./hooks/useMediaQuery";
import useBodyScrollLock from "./hooks/useBodyScrollLock";
import useWorkspaceData from "./hooks/useWorkspaceData";
import useNotificationPoll from "./hooks/useNotificationPoll";
import { saveData } from "./services/localWorkspaceStore";
import { get } from "./services/api";
import { trapFocus } from "./services/focusTrap";
import { sectionsFor, sectionFor, pageTitle } from "./data/navigation";
import AppRoutes, { canOpenRoute } from "./AppRoutes";
import SectionNavigation from "./components/SectionNavigation";
import WorkspaceSidebar from "./components/layout/WorkspaceSidebar";
import WorkspaceTopbar from "./components/layout/WorkspaceTopbar";
import MobileBottomNav from "./components/layout/MobileBottomNav";
import NativeSignInGate from "./components/layout/NativeSignInGate";
import Toast from "./components/layout/Toast";
import AppDialogs from "./components/layout/AppDialogs";
import Forms from "./components/Forms";
import { Empty } from "./components/UI";
import LandingPage from "./pages/manage/LandingPage";

/** The preview role a URL belongs to, or "" when the URL is role-neutral. */
function roleForPath(pathname) {
  if (pathname.startsWith("/faculty")) return "faculty";
  if (pathname.startsWith("/admin")) return "admin";
  return "";
}

/** The role the user last previewed, so a refresh keeps the sidebar stable. */
function savedPreviewRole() {
  return sessionStorage.getItem("cc-preview-role") || "student";
}

/**
 * App — the application shell.
 *
 * This file deliberately does one job: wire the shell together. Everything with
 * real logic lives in a focused module so it can be studied on its own:
 *
 *   Data + saving ............ hooks/useWorkspaceData.js
 *   Screens + routes ......... AppRoutes.jsx
 *   Sidebar panel ............ components/layout/WorkspaceSidebar.jsx
 *   Header / breadcrumb ...... components/layout/WorkspaceTopbar.jsx
 *   Mobile tab bar ........... components/layout/MobileBottomNav.jsx
 *   Native sign-in gate ...... components/layout/NativeSignInGate.jsx
 *   Toasts ................... components/layout/Toast.jsx
 *   Create/edit dialogs ...... components/Forms.jsx
 *   Menu structure ........... data/navigation.js
 *   API transport ............ services/api.js
 *   Row -> UI mapping ........ services/workspaceApi.js
 *   Local prototype storage .. services/localWorkspaceStore.js
 */
export default function App() {
  const location = useLocation();
  const navigate = useNavigate();

  /* ------------------------------------------------------------------ *
   * Toasts
   * ------------------------------------------------------------------ */
  const [toast, setToast] = useState("");
  const [toastError, setToastError] = useState(false);

  /** Show an error toast. Wrapped in useCallback so children can depend on it. */
  const fail = useCallback((message) => {
    setToastError(true);
    setToast(message);
  }, []);

  /**
   * Show a success message. If a save is still in flight the toast waits for the
   * queue to drain, so users never see "Saved" before the server agreed.
   */
  const notify = (message) => {
    const show = () => {
      setToastError(false);
      setToast(message);
    };
    afterWrites(show);
  };

  /* ------------------------------------------------------------------ *
   * Workspace data, saving and session restore
   * ------------------------------------------------------------------ */
  const {
    data,
    update,
    saving,
    restoring,
    connect,
    disconnect,
    settleRestore,
    afterWrites,
    applyData,
  } = useWorkspaceData(fail);

  /* ------------------------------------------------------------------ *
   * Role
   *
   * Local prototype: the URL decides the preview role so /faculty and /admin
   * deep links keep working, and the choice survives a refresh.
   * Signed in: the account role from PostgreSQL always wins.
   * ------------------------------------------------------------------ */
  const [role, setRole] = useState(() => {
    if (isNative()) return "student";
    return roleForPath(window.location.pathname) || savedPreviewRole();
  });

  useEffect(() => {
    sessionStorage.setItem("cc-preview-role", role);
  }, [role]);

  // In the local prototype the URL decides the role, so /faculty and /admin
  // deep links keep working. A signed-in account always keeps its own role.
  useEffect(() => {
    if (data.remote || isNative()) return;
    const fromPath = roleForPath(location.pathname);
    if (fromPath) setRole(fromPath);
  }, [location.pathname]);

  /** After a successful sign in, adopt the role stored on the account. */
  const handleConnect = async (session) => {
    const workspace = await connect(session);
    if (workspace?.user?.role) setRole(workspace.user.role);
  };

  const handleDisconnect = () => {
    disconnect();
    setRole("student");
    navigate("/account");
  };

  /* ------------------------------------------------------------------ *
   * Layout: mobile drawer vs desktop collapsed column
   * ------------------------------------------------------------------ */
  const [mobile, setMobile] = useState(false);
  const [desktopCollapsed, setDesktopCollapsed] = useState(
    () => sessionStorage.getItem("cc-sidebar-collapsed") === "true",
  );
  useEffect(() => {
    sessionStorage.setItem("cc-sidebar-collapsed", String(desktopCollapsed));
  }, [desktopCollapsed]);

  const smallScreen = useMediaQuery("(max-width:700px)");
  const drawerOpen = smallScreen && mobile;
  const navigationHidden = smallScreen ? !drawerOpen : desktopCollapsed;
  useBodyScrollLock(drawerOpen);

  useEffect(() => {
    if (!smallScreen) setMobile(false);
  }, [smallScreen]);

  // Close the drawer and scroll to the top whenever the page changes.
  useEffect(() => {
    setMobile(false);
    window.scrollTo(0, 0);
  }, [location.pathname]);

  /* ------------------------------------------------------------------ *
   * Session restore on first load
   *
   * Ask the API whether a session cookie is still valid, and critically, adopt
   * the role stored on the account. On a hard reload of /admin the role has just
   * been guessed from the URL, so a signed-in student would otherwise be shown
   * the admin screen. The server still rejects every request, but the UI must
   * not advertise access it does not have.
   * ------------------------------------------------------------------ */
  useEffect(() => {
    const wasConnected = sessionStorage.getItem("cc-connected") === "true";
    get("/auth/session")
      .then((session) => {
        if (session.user) return handleConnect(session);
        settleRestore();
      })
      .catch((error) => {
        if (wasConnected) fail(error.message);
        sessionStorage.removeItem("cc-connected");
        settleRestore();
      });
  }, []);

  /* ------------------------------------------------------------------ *
   * Prototype persistence (browser localStorage, local mode only)
   * ------------------------------------------------------------------ */
  useEffect(() => {
    if (!isNative() && !data.remote && !saveData(data))
      fail("Browser storage is full. Changes may not persist.");
  }, [data]);

  /* ------------------------------------------------------------------ *
   * Toast auto-dismiss
   * ------------------------------------------------------------------ */
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(""), 4500);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  /* ------------------------------------------------------------------ *
   * `#anchor` in the URL scrolls to that element
   * ------------------------------------------------------------------ */
  useEffect(() => {
    if (!location.hash) return;
    const timer = setTimeout(
      () =>
        document
          .getElementById(decodeURIComponent(location.hash.slice(1)))
          ?.scrollIntoView({ block: "start" }),
      80,
    );
    return () => clearTimeout(timer);
  }, [location.pathname, location.hash]);

  /* ------------------------------------------------------------------ *
   * Keyboard handling for the mobile drawer: Escape closes, Tab is trapped
   * inside the panel, and focus returns to the trigger on close.
   * ------------------------------------------------------------------ */
  useEffect(() => {
    if (!drawerOpen) return;
    const sidebar = document.getElementById("workspace-navigation");
    const previous = document.activeElement;
    const onKey = (e) => {
      if (e.key === "Escape") {
        setMobile(false);
        return;
      }
      trapFocus(e, sidebar);
    };
    document.addEventListener("keydown", onKey);
    sidebar.querySelector(".sidebar-close")?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      if (
        previous?.isConnected &&
        !previous.closest("[inert]") &&
        previous.getClientRects().length
      )
        previous.focus({ preventScroll: true });
    };
  }, [drawerOpen]);

  /* ------------------------------------------------------------------ *
   * Modals
   * ------------------------------------------------------------------ */
  const [modal, setModal] = useState(null);
  const open = (type, item) => setModal({ type, item });

  /* ------------------------------------------------------------------ *
   * Derived navigation state
   * ------------------------------------------------------------------ */
  const nav = sectionsFor(role);
  const activeSection = sectionFor(role, location.pathname, location.search);
  const activeTitle = pageTitle(location.pathname);
  const pendingInvitations = data.invitations.filter(
    (x) => x.status === "Pending",
  ).length;

  /**
   * Keep notifications current.
   *
   * The server already writes notification rows; without this poll they were
   * only visible after a manual reload. Items are replaced by the fresh list,
   * which always reflects the server's own read flags.
   */
  useNotificationPoll({
    enabled: Boolean(data.remote),
    onMerge: (latest) => {
      if (!data.remote) return;
      applyData({ ...data, notifications: latest });
    },
  });

  /**
   * The shared contract every page receives. Keeping it in one object means a
   * new screen needs one line in AppRoutes.jsx and nothing else.
   */
  const props = {
    data,
    update,
    open,
    notify,
    role,
    pending: saving, // surfaces show a busy state while a save is queued
    onConnect: handleConnect,
    onDisconnect: handleDisconnect,
  };

  /* ------------------------------------------------------------------ *
   * Render
   * ------------------------------------------------------------------ */

  // 1. Session restore in progress.
  if (restoring)
    return (
      <main className="panel" role="status">
        Loading your connected workspace…
      </main>
    );

  // 2. Native app with no session: sign in before anything else.
  if (isNative() && !data.remote)
    return (
      <NativeSignInGate
        saving={saving}
        onConnect={handleConnect}
        onDisconnect={handleDisconnect}
        notify={notify}
        toast={toast}
        toastError={toastError}
      />
    );

  // 3. Public marketing page keeps its own full-width layout.
  if (location.pathname === "/welcome") return <LandingPage />;

  // 4. The workspace shell.
  return (
    <>
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <div
        className={`app-shell workspace-v2 ${desktopCollapsed ? "sidebar-collapsed" : ""}`}
        inert={modal ? true : undefined}
      >
        {drawerOpen && (
          <div className="sidebar-overlay" onClick={() => setMobile(false)} />
        )}

        <WorkspaceSidebar
          role={role}
          data={data}
          nav={nav}
          activeSection={activeSection}
          pending={pendingInvitations}
          drawerOpen={drawerOpen}
          navigationHidden={navigationHidden}
          onNavigate={() => setMobile(false)}
          onClose={() => setMobile(false)}
          onOpenModal={open}
          onRoleChange={(next) => {
            setRole(next);
            navigate(next === "student" ? "/" : "/" + next);
          }}
          signInLabel={
            data.remote
              ? "Account & sign out"
              : "Sign in to save campus records"
          }
        />

        <div className="app-body" inert={drawerOpen ? true : undefined}>
          <WorkspaceTopbar
            role={role}
            data={data}
            activeSection={activeSection}
            activeTitle={activeTitle}
            smallScreen={smallScreen}
            drawerOpen={drawerOpen}
            desktopCollapsed={desktopCollapsed}
            onToggleMenu={() => {
              if (smallScreen) setMobile((value) => !value);
              else setDesktopCollapsed((value) => !value);
            }}
            update={update}
            saving={saving}
            dismissKey={`${drawerOpen}:${desktopCollapsed}`}
          />

          <main id="main-content" key={location.pathname}>
            <SectionNavigation
              section={activeSection}
              pathname={location.pathname}
              pending={pendingInvitations}
            />
            {saving && (
              <p role="status" className="evidence-notice">
                Saving to PostgreSQL…
              </p>
            )}

            {data.remote && !canOpenRoute(role, location.pathname) ? (
              <Empty level={1} title="This page is restricted to your account role">
                <Link to="/">Back to your workspace</Link>
              </Empty>
            ) : (
              <AppRoutes props={props} data={data} role={role} />
            )}
          </main>
        </div>

        {smallScreen && !drawerOpen && !modal && (
          <MobileBottomNav
            nav={nav}
            activeSection={activeSection}
            pending={pendingInvitations}
          />
        )}
      </div>

      {/* Dialogs render outside the inert shell so they stay interactive. */}
      <AppDialogs modal={modal} props={props} close={() => setModal(null)} />

      <Toast
        message={toast}
        error={toastError}
        onDismiss={() => setToast("")}
      />
    </>
  );
}
