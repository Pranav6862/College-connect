import ApplicantReview from "../components/ApplicantReview";
import React, { useState } from "react";
import ConfirmationDialog from "../components/ConfirmationDialog";
import { remove } from "../services/api";
import { Link, useLocation } from "react-router-dom";
import { Plus, Users, ArrowRight } from "lucide-react";
import { Heading, Tags, Empty, Avatar } from "../components/UI";
import useQueryState from "../hooks/useQueryState";
import { allPeople } from "../services/workspaceCatalog";
export default function Recruitment({
  data,
  open,
  update,
  notify,
  pending = false,
}) {
  // Project removal. The server only allows an owner to withdraw a project that
  // nobody has joined; an administrator can withdraw any project in the college.
  const [removing, setRemoving] = useState(null);

  const people = allPeople(data);
  const location = useLocation();
  const [tabKey, setTabKey] = useQueryState("tab", "requirements");
  const tab = tabKey === "sent" ? "Sent Invitations" : "My Requirements";
  const setTab = (value) =>
    setTabKey(value === "Sent Invitations" ? "sent" : "requirements");
  return (
    <>
      <Heading title="Project Recruitment">
        <button className="primary" onClick={() => open("requirement")}>
          <Plus size={16} />
          Post a Project Requirement
        </button>
      </Heading>
      <div className="tabs">
        {["My Requirements", "Sent Invitations"].map((t) => (
          <button
            key={t}
            className={tab === t ? "active" : ""}
            onClick={() => setTab(t)}
          >
            {t}
            <span className="count">
              {t === "My Requirements"
                ? data.requirements.length
                : (data.sentInvitations || []).length}
            </span>
          </button>
        ))}
      </div>
      {data.remote && tab === "My Requirements" && (
        <ApplicantReview
          data={data}
          update={update}
          notify={notify}
          pending={pending}
        />
      )}
      {tab === "My Requirements" ? (
        data.requirements.length ? (
          data.requirements.map((p) => (
            <article className="panel recruitment-card" key={p.id}>
              <div className="section-heading">
                <div>
                  <span className="eyebrow">{p.category}</span>
                  <h2>
                    <Link
                      to={`/projects/${p.id}?context=recruitment`}
                      state={{ from: location.pathname + location.search }}
                    >
                      {p.title}
                    </Link>
                  </h2>
                </div>
                <span className="state">{p.status}</span>
              </div>
              <p>{p.summary}</p>
              <Tags items={p.skills} />
              <div className="recruitment-roles">
                <strong>Open roles</strong>
                {p.roles.join(" · ")}
                <span>
                  {p.members}/{p.size} members · {p.availability}
                </span>
              </div>
              <div className="recruitment-actions">
                <Link
                  className="primary"
                  to={`/projects/${p.id}?context=recruitment#recommended-members`}
                  state={{ from: location.pathname + location.search }}
                >
                  <Users size={16} />
                  View Recommended Members
                </Link>
                <Link
                  className="secondary"
                  to={`/projects/${p.id}?context=recruitment`}
                  state={{ from: location.pathname + location.search }}
                >
                  View requirement
                </Link>
                {p.status !== "Completed" && (
                  <button
                    className="secondary"
                    onClick={() => open("requirement", p)}
                  >
                    Edit requirement
                  </button>
                )}
                {p.status !== "Completed" && (
                  <button className="text-link" onClick={() => setRemoving(p)}>
                    Remove project
                  </button>
                )}
                <button
                  className="text-link"
                  disabled={p.status === "Completed"}
                  onClick={() => {
                    update(
                      "requirements",
                      data.requirements.map((x) =>
                        x.id === p.id
                          ? {
                              ...x,
                              status:
                                x.status === "Recruiting"
                                  ? "In progress"
                                  : "Recruiting",
                            }
                          : x,
                      ),
                    );
                    notify(
                      p.status === "Recruiting"
                        ? "Recruitment closed"
                        : "Recruitment reopened",
                    );
                  }}
                >
                  {p.status === "Recruiting"
                    ? "Close recruitment"
                    : "Reopen recruitment"}
                </button>
              </div>
            </article>
          ))
        ) : (
          <Empty title="No project requirements yet">
            <p>Recruitment is separate from personal posts.</p>
            <button className="primary" onClick={() => open("requirement")}>
              <Plus size={16} />
              Post a Project Requirement
            </button>
          </Empty>
        )
      ) : (data.sentInvitations || []).length ? (
        (data.sentInvitations || []).map((i) => {
          const person = people.find((p) => p.id === i.personId);
          return (
            <article className="panel application-card" key={i.id}>
              <Avatar name={person?.initials || "?"} color={person?.color} />
              <div>
                <h2>{person?.name || "Student"}</h2>
                <p>
                  {i.projectTitle} · {i.role}
                </p>
                <p>{i.message}</p>
              </div>
              <span className="state">
                {i.status === "Sent"
                  ? data.remote
                    ? "Pending"
                    : "Saved locally"
                  : i.status}
              </span>
              {i.status === "Sent" && (
                <button
                  className="secondary"
                  onClick={() => {
                    update(
                      "sentInvitations",
                      data.sentInvitations.map((x) =>
                        x.id === i.id ? { ...x, status: "Withdrawn" } : x,
                      ),
                    );
                    notify("Invitation withdrawn");
                  }}
                >
                  Withdraw
                </button>
              )}
            </article>
          );
        })
      ) : (
        <Empty title="No sent invitations">
          <Link className="text-link" to="/teammates">
            Find Teammates <ArrowRight size={15} />
          </Link>
        </Empty>
      )}
      <p className="evidence-notice">
        Prototype: invitations are saved in this browser, not delivered to other
        students.
      </p>
      {removing && (
        <ConfirmationDialog
          title="Remove this project?"
          confirmLabel="Remove project"
          onClose={() => setRemoving(null)}
          onConfirm={async () => {
            await remove(`/projects/${removing.id}`);
            await update("requirements", (rows) =>
              (rows || []).filter((x) => x.id !== removing.id),
            );
          }}
        >
          <p>
            <strong>{removing.title}</strong> will be withdrawn from the project
            list. Applications, memberships and contributions stay in the
            database, so nothing is lost.
          </p>
          <p className="muted">
            A project with members can only be withdrawn by an administrator.
          </p>
        </ConfirmationDialog>
      )}
    </>
  );

      {removing && (
        <ConfirmationDialog
          title="Remove this project?"
          confirmLabel="Remove project"
          onClose={() => setRemoving(null)}
          onConfirm={async () => {
            await remove(`/projects/${removing.id}`);
            await update("requirements", (rows) =>
              (rows || []).filter((x) => x.id !== removing.id),
            );
          }}
        >
          <p>
            <strong>{removing.title}</strong> will be withdrawn from the project
            list. Applications, memberships and contributions stay in the
            database, so nothing is lost.
          </p>
          <p className="muted">
            A project with members can only be withdrawn by an administrator.
          </p>
        </ConfirmationDialog>
      )}
}
