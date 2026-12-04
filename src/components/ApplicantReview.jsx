import React from "react";
import { Link } from "react-router-dom";
export default function ApplicantReview({
  data,
  update,
  notify,
  pending = false,
}) {
  const incoming = data.applications.filter(
    (a) =>
      a.studentId !== data.user.id &&
      data.requirements.some((p) => p.id === a.projectId),
  );
  return (
    <section className="panel">
      <h2>Applications to your projects</h2>
      {incoming.length === 0 && <p>No applications yet.</p>}
      {incoming.map((a) => (
        <div className="list-row" key={a.id}>
          <div>
            <strong>
              <Link to={`/people/${a.studentId}`}>{a.student_name}</Link>
            </strong>
            <p>
              {a.title} · {a.role}
            </p>
            <p>{a.note}</p>
          </div>
          {a.status !== "Under review" ? (
            <span className="state">{a.status}</span>
          ) : (
            <div className="button-row">
              {["Declined", "Accepted"].map((status) => (
                <button
                  key={status}
                  disabled={pending}
                  className={status === "Accepted" ? "primary" : "secondary"}
                  onClick={() => {
                    update(
                      "applications",
                      data.applications.map((row) =>
                        row.id === a.id ? { ...row, status } : row,
                      ),
                    );
                    notify(`Application ${status.toLowerCase()}`);
                  }}
                >
                  {status === "Accepted" ? "Accept" : "Decline"}
                </button>
              ))}
            </div>
          )}
        </div>
      ))}
    </section>
  );
}
