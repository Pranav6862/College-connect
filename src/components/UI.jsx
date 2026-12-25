import { trapFocus } from "../services/focusTrap";
import useBodyScrollLock from "../hooks/useBodyScrollLock";
import React, { useEffect, useRef } from "react";
import {
  X,
  ArrowUpRight,
  Leaf,
  Brain,
  Shield,
  Bus,
  ChartNoAxesCombined,
  BookOpen,
  Users,
  ArrowRight,
} from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { Button } from "./ui/button";
const icons = {
  leaf: Leaf,
  brain: Brain,
  shield: Shield,
  bus: Bus,
  chart: ChartNoAxesCombined,
  book: BookOpen,
};
export const Avatar = ({ name = "", color = "", small = false }) => (
  <span className={`avatar ${color} ${small ? "small" : ""}`}>{name}</span>
);
// Empty entries are dropped so a blank skill never renders as an empty pill.
export const Tags = ({ items = [] }) => {
  const clean = items.filter((x) => String(x ?? "").trim());
  if (!clean.length) return null;
  return (
    <div className="tags">
      {clean.map((x) => (
        <span key={x}>{x}</span>
      ))}
    </div>
  );
};
// Whether a person wants to be put forward for new projects. One component so
// the wording and the amber "not available" styling stay the same everywhere.
export const AvailabilityBadge = ({ open = true }) => (
  <span className={`state${open ? "" : " amber"}`}>
    {open ? "Available for projects" : "Not available"}
  </span>
);
export function ProjectCard({ project: p }) {
  const location = useLocation();
  const source = { from: location.pathname + location.search };
  const openRoles =
    p.status === "Recruiting" && p.members < p.size
      ? (p.openRoleCount ?? p.roles.length)
      : 0;
  let Icon = icons[p.icon] || BookOpen;
  return (
    <article className="project-card">
      <div className="project-cover" data-theme={p.icon || "book"}>
        <span className={`project-icon ${p.color}`}>
          <Icon size={24} />
        </span>
        <span className="project-category">{p.category}</span>
        <span className="status" data-status={p.status}>
          <i />
          {p.status}
        </span>
      </div>
      <Link className="card-title" to={`/projects/${p.id}`} state={source}>
        {p.title}
        <ArrowUpRight size={17} />
      </Link>
      <p className="summary">{p.summary}</p>
      <Tags items={p.skills} />
      <div className="card-bottom">
        <span>
          <Avatar name={p.initials} small />
          {p.owner}
        </span>
        <span>
          <Users size={14} />
          {p.members}/{p.size}
        </span>
      </div>
      <Link className="card-foot" to={`/projects/${p.id}`} state={source}>
        <span>
          {openRoles} open {openRoles === 1 ? "role" : "roles"}
        </span>
        <span className="card-view">
          View project <ArrowRight size={15} />
        </span>
      </Link>
    </article>
  );
}
export function Modal({ title, onClose, children }) {
  const ref = useRef();
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useBodyScrollLock(true);
  useEffect(() => {
    const previous = document.activeElement;
    ref.current?.focus();
    const handler = (e) => {
      if (e.key === "Escape") closeRef.current();
      trapFocus(e, ref.current);
    };
    document.addEventListener("keydown", handler);
    return () => {
      document.removeEventListener("keydown", handler);
      if (
        previous?.isConnected &&
        !previous.closest("[inert]") &&
        previous.getClientRects().length
      )
        previous.focus({ preventScroll: true });
    };
  }, []);
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <section
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        ref={ref}
        tabIndex={-1}
      >
        <div className="modal-heading">
          <h2 id="modal-title">{title}</h2>
          <Button
             variant="ghost" className="icon-button"
            aria-label="Close dialog"
            onClick={onClose}
          >
            <X size={20} />
          </Button>
        </div>
        {children}
      </section>
    </div>
  );
}
/**
 * Empty — placeholder for "nothing here yet" and for access/404 messages.
 *
 * `level` lets a full-page message keep the document outline intact (every page
 * needs one h1) while in-page placeholders stay a lower-level heading.
 */
export function Empty({ title, children, level = 3 }) {
  const Heading = `h${level}`;
  return (
    <div className="empty">
      <BookOpen size={28} />
      <Heading>{title}</Heading>
      {children}
    </div>
  );
}
export function Heading({ title, description, children }) {
  return (
    <div className="page-heading">
      <div>
        <h1>{title}</h1>
        {description && <p className="page-description">{description}</p>}
      </div>
      <div className="heading-actions">{children}</div>
    </div>
  );
}
