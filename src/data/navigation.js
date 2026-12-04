import {
  LayoutDashboard,
  Compass,
  FolderKanban,
  FileText,
  Users,
  Send,
  CalendarDays,
  Shield,
  Activity,
} from "lucide-react";
// Route URLs remain stable. This file controls grouping, not authorization.
export const studentSections = [
  { id: "home", path: "/", icon: LayoutDashboard, label: "Home", items: [] },
  {
    id: "discover",
    path: "/projects",
    icon: Compass,
    label: "Discover",
    items: [
      ["/projects", "Explore Projects"],
      ["/teammates", "Find Teammates"],
      ["/skills", "Skill Exchange"],
      ["/workshops", "Workshops"],
    ],
  },
  {
    id: "teams",
    path: "/teams",
    icon: FolderKanban,
    label: "Teams",
    items: [
      ["/teams", "My Teams"],
      ["/recruitment", "Project Recruitment"],
      ["/applications", "Applications & Invitations"],
    ],
  },
  {
    id: "activity",
    path: "/student-posts",
    icon: FileText,
    label: "Activity",
    items: [
      ["/student-posts", "Student Posts"],
      ["/posts", "My Posts"],
    ],
  },
  {
    id: "profile",
    path: "/profile",
    icon: Users,
    label: "Profile",
    items: [
      ["/profile", "My Profile"],
      ["/portfolio", "My Portfolio"],
    ],
  },
];
const facultySections = [
  {
    id: "projects",
    path: "/faculty",
    icon: FolderKanban,
    label: "Projects",
    items: [
      ["/faculty", "Project Requirements"],
      ["/teams", "Project Teams"],
    ],
  },
  {
    id: "applicants",
    path: "/faculty/applicants",
    icon: Send,
    label: "Applicants",
    items: [],
  },
  {
    id: "gaps",
    path: "/faculty/skill-gaps",
    icon: Activity,
    label: "Skill Gaps",
    items: [],
  },
  {
    id: "workshops",
    path: "/workshops",
    icon: CalendarDays,
    label: "Workshops",
    items: [],
  },
];
const adminSections = [
  {
    id: "users",
    path: "/admin",
    icon: Users,
    label: "Users & Roles",
    items: [],
  },
  {
    id: "records",
    path: "/admin/projects",
    icon: FolderKanban,
    label: "Project Records",
    items: [],
  },
  {
    id: "reports",
    path: "/admin/reports",
    icon: Shield,
    label: "Reports & Activity",
    items: [],
  },
];
export function sectionsFor(role) {
  return role === "faculty"
    ? facultySections
    : role === "admin"
      ? adminSections
      : studentSections;
}
export function sectionFor(role, path, search = "") {
  const sections = sectionsFor(role);
  const direct = sections.find(
    (s) => s.path === path || s.items.some(([url]) => url === path),
  );
  if (direct) return direct;
  if (path.startsWith("/projects/"))
    return sections.find(
      (s) =>
        s.id ===
        (role === "faculty"
          ? "projects"
          : new URLSearchParams(search).get("context") === "recruitment"
            ? "teams"
            : "discover"),
    );
  if (path.startsWith("/people/"))
    return sections.find((s) => s.id === "discover");
  return undefined;
}
export function pageTitle(path) {
  const titles = {
    "/": "Home",
    "/account": "Account",
    "/projects": "Explore Projects",
    "/teammates": "Find Teammates",
    "/skills": "Skill Exchange",
    "/workshops": "Workshops",
    "/teams": "My Teams",
    "/recruitment": "Project Recruitment",
    "/applications": "Applications & Invitations",
    "/student-posts": "Student Posts",
    "/posts": "My Posts",
    "/profile": "My Profile",
    "/portfolio": "My Portfolio",
    "/faculty": "Project Requirements",
    "/faculty/applicants": "Review Applicants",
    "/faculty/skill-gaps": "Skill Gaps",
    "/admin": "Users & Roles",
    "/admin/projects": "Project Records",
    "/admin/reports": "Reports & Activity",
  };
  return (
    titles[path] ||
    (path.endsWith("/skill-gaps")
      ? "Your Skill Gaps"
      : path.startsWith("/projects/")
        ? "Project Details"
        : path.startsWith("/people/")
          ? "Student Profile"
          : "Workspace")
  );
}
