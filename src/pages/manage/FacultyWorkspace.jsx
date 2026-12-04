import React, { useState } from "react";
import { Link } from "react-router-dom";
import { Plus, ArrowRight } from "lucide-react";
import { projects, people } from "../../data/mock";
import { allProjects, allPeople } from "../../services/workspaceCatalog";
import ApplicantReview from "../../components/ApplicantReview";
import { Heading, ProjectCard } from "../../components/UI";

export default function FacultyWorkspace({ data, open, update, notify, view, pending = false }) {
  const people = allPeople(data),
    projects = allProjects(data);
  const [decisions, setDecisions] = useState(() =>
    JSON.parse(localStorage.getItem("cc-decisions") || "{}"),
  );
  function decision(id, status) {
    const next = { ...decisions, [id]: status };
    setDecisions(next);
    localStorage.setItem("cc-decisions", JSON.stringify(next));
    notify(`Applicant ${status.toLowerCase()}`);
  }
  return (
    <>
      <Heading
        description={
          view === "applicants"
            ? "Review people, skills and the roles your team needs."
            : "Manage opportunities and bring the right team together."
        }
        title={
          view === "applicants" ? "Review Applicants" : "Project Requirements"
        }
      >
        <button className="primary" onClick={() => open("requirement")}>
          <Plus size={16} />
          Post a Project Requirement
        </button>
      </Heading>
      <Link className="faculty-gap-link" to="/faculty/skill-gaps">
        <div>
          <strong>Skill Gaps</strong>
          <span>Compare project demand with students listing each skill.</span>
        </div>
        <span>
          View demand & supply <ArrowRight size={16} />
        </span>
      </Link>
      {view === "applicants" ? (
        data.remote ? (
          <ApplicantReview
            data={data}
            update={update}
            notify={notify}
            pending={pending}
          />
        ) : (
          <div className="panel">
            <h2>Campus energy monitor</h2>
            {people.slice(0, 3).map((p) => (
              <div className="list-row" key={p.id}>
                <div>
                  <strong>{p.name}</strong>
                  <p>
                    {p.role} · {p.skills.join(", ")}
                  </p>
                </div>
                {decisions[p.id] ? (
                  <span className="state">{decisions[p.id]}</span>
                ) : (
                  <div className="button-row">
                    <button
                      className="secondary"
                      onClick={() => decision(p.id, "Declined")}
                    >
                      Decline
                    </button>
                    <button
                      className="primary"
                      onClick={() => decision(p.id, "Accepted")}
                    >
                      Accept
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )
      ) : (
        <div className="explore-grid">
          {(data.remote
            ? data.requirements
            : [projects[0], ...data.requirements]
          ).map((p) => (
            <div key={p.id}>
              <ProjectCard project={p} />
              <div className="manage-row">
                <Link className="text-link" to="/faculty/applicants">
                  Review applicants <ArrowRight size={15} />
                </Link>
                {p.status !== "Completed" && (
                  <button
                    className="secondary"
                    onClick={() => open("requirement", p)}
                  >
                    Edit requirement
                  </button>
                )}
                {data.requirements.some((x) => x.id === p.id) && (
                  <button
                    className="text-link"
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
                      notify("Recruitment status updated");
                    }}
                  >
                    {p.status === "Recruiting"
                      ? "Close recruitment"
                      : "Reopen recruitment"}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
