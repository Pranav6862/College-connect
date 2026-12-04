/**
 * AppRoutes.jsx — every screen in the app, in one readable list.
 *
 * Each Route maps a URL to one page component and forwards the shared workspace
 * contract { data, update, open, notify, role, pending }. Add a screen here and
 * it becomes reachable; the sidebar labels live in data/navigation.js.
 */
import React from "react";
import { Routes, Route, Link } from "react-router-dom";
import { Empty } from "./components/UI";
import Account from "./pages/Account";
import Dashboard from "./pages/Dashboard";
import StudentPosts from "./pages/StudentPosts";
import Recruitment from "./pages/Recruitment";
import StudentSkillGaps from "./pages/StudentSkillGaps";
import SkillGaps from "./pages/SkillGaps";
import ExploreProjects from "./pages/discover/ExploreProjects";
import ProjectDetail from "./pages/discover/ProjectDetail";
import FindTeammates from "./pages/discover/FindTeammates";
import PersonProfile from "./pages/discover/PersonProfile";
import MyPosts from "./pages/workspace/MyPosts";
import MyApplications from "./pages/workspace/MyApplications";
import MyTeams from "./pages/workspace/MyTeams";
import MyPortfolio from "./pages/workspace/MyPortfolio";
import MyProfile from "./pages/workspace/MyProfile";
import SkillExchange from "./pages/workspace/SkillExchange";
import FacultyWorkspace from "./pages/manage/FacultyWorkspace";
import AdminConsole from "./pages/manage/AdminConsole";
import Workshops from "./pages/Workshops";

/**
 * canOpenRoute(role, pathname)
 *
 * Mirrors the server-side role checks. This is a convenience guard for the UI
 * only — the FastAPI routers still enforce permissions on every request.
 */
export function canOpenRoute(role, pathname) {
  const isAdminArea = pathname.startsWith("/admin");
  const isFacultyArea = pathname.startsWith("/faculty");
  if (isAdminArea) return role === "admin";
  if (isFacultyArea) return role === "faculty" || role === "admin";
  return true;
}

/**
 * AppRoutes
 *
 * Every screen in the app, in one readable list. `props` carries the shared
 * workspace contract: { data, update, open, notify, role, pending }.
 *
 * The root route "/" is role-aware for signed-in users:
 *   faculty -> Faculty dashboard, admin -> Admin dashboard, student -> Dashboard
 */
export default function AppRoutes({ props, data, role }) {
  return (
    <Routes>
      <Route
        path="/account"
        element={
          <Account
            data={data}
            pending={props.pending}
            onConnect={props.onConnect}
            onDisconnect={props.onDisconnect}
            notify={props.notify}
          />
        }
      />

      {/* Role-aware home */}
      <Route
        path="/"
        element={
          data.remote && role === "faculty" ? (
            <FacultyWorkspace {...props} />
          ) : data.remote && role === "admin" ? (
            <AdminConsole {...props} />
          ) : (
            <Dashboard {...props} />
          )
        }
      />

      {/* Student: discovery */}
      <Route path="/projects" element={<ExploreProjects {...props} />} />
      <Route
        path="/projects/:id/skill-gaps"
        element={<StudentSkillGaps {...props} />}
      />
      <Route path="/projects/:id" element={<ProjectDetail {...props} />} />
      <Route path="/teammates" element={<FindTeammates {...props} />} />
      <Route path="/people/:id" element={<PersonProfile {...props} />} />

      {/* Student: own workspace */}
      <Route path="/profile" element={<MyProfile {...props} />} />
      <Route path="/posts" element={<MyPosts {...props} />} />
      <Route path="/student-posts" element={<StudentPosts {...props} />} />
      <Route path="/recruitment" element={<Recruitment {...props} />} />
      <Route path="/applications" element={<MyApplications {...props} />} />
      <Route path="/teams" element={<MyTeams {...props} />} />
      <Route path="/portfolio" element={<MyPortfolio {...props} />} />
      <Route path="/skills" element={<SkillExchange {...props} />} />
      <Route path="/workshops" element={<Workshops {...props} />} />

      {/* Faculty */}
      <Route path="/faculty" element={<FacultyWorkspace {...props} />} />
      <Route path="/faculty/skill-gaps" element={<SkillGaps {...props} />} />
      <Route
        path="/faculty/applicants"
        element={<FacultyWorkspace {...props} view="applicants" />}
      />

      {/* Administrator */}
      <Route path="/admin" element={<AdminConsole {...props} />} />
      <Route path="/admin/projects" element={<AdminConsole {...props} view="projects" />} />
      <Route path="/admin/reports" element={<AdminConsole {...props} view="reports" />} />

      <Route
        path="*"
        element={
          <Empty level={1} title="Page not found">
            <Link to="/">Back to overview</Link>
          </Empty>
        }
      />
    </Routes>
  );
}
