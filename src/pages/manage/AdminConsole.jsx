import React from "react";
import { Link } from "react-router-dom";
import { allProjects } from "../../services/workspaceCatalog";
import AdminUsers from "../../components/AdminUsers";
import { Heading } from "../../components/UI";
import { Button } from "../../components/ui/button";

export default function AdminConsole({ data, update, notify, view }) {
  const projects = allProjects(data);
  return (
    <>
      <Heading
        title={
          view === "reports"
            ? "Reports & Activity"
            : view === "projects"
              ? "Project Records"
              : "User Management"
        }
      />
      {view === "reports" ? (
        <>
          <div className="panel">
            <h2>Reports</h2>
            {data.reports.map((r) => (
              <div className="list-row" key={r.id} style={{ flexWrap: "wrap" }}>
                <div
                  style={{
                    minWidth: 0,
                    flex: "1 1 280px",
                    overflowWrap: "anywhere",
                  }}
                >
                  <strong>{r.title}</strong>
                  <p>
                    {r.content}
                    {r.content_title ? ` · ${r.content_title}` : ""}
                  </p>
                  {data.remote && (
                    <p>
                      Content:{" "}
                      {r.moderation_hidden === null
                        ? "Deleted"
                        : r.moderation_hidden
                          ? "Hidden"
                          : "Visible"}
                      . Resolving the report does not change content visibility.
                    </p>
                  )}
                  {data.remote && r.actions?.length > 0 && (
                    <details>
                      <summary>Moderation history</summary>
                      {r.actions.map((action) => (
                        <p key={action.id}>
                          {action.action === "hide" ? "Hidden" : "Restored"} by{" "}
                          {action.actor_name} ·{" "}
                          {new Date(action.created_at).toLocaleString()} ·{" "}
                          {action.reason}
                        </p>
                      ))}
                    </details>
                  )}
                </div>
                <span className="state">Report: {r.status}</span>
                {data.remote && r.moderation_hidden !== null && (
                  <Button
                     variant="secondary"
                    onClick={() => {
                      update(
                        "reports",
                        data.reports.map((x) =>
                          x.id === r.id
                            ? { ...x, moderation_hidden: !r.moderation_hidden }
                            : x,
                        ),
                      );
                      notify(
                        r.moderation_hidden
                          ? "Content restored; report status unchanged"
                          : "Content hidden; report status unchanged",
                      );
                    }}
                  >
                    {r.moderation_hidden ? "Restore content" : "Hide content"}
                  </Button>
                )}
                {r.status === "Open" && (
                  <Button
                     variant="secondary"
                    onClick={() => {
                      update(
                        "reports",
                        data.reports.map((x) =>
                          x.id === r.id ? { ...x, status: "Resolved" } : x,
                        ),
                      );
                      notify("Report resolved");
                    }}
                  >
                    {data.remote ? "Resolve report" : "Resolve"}
                  </Button>
                )}
              </div>
            ))}
          </div>
          <div className="panel">
            <h2>Recent platform activity</h2>
            {data.notifications.map((n) => (
              <p key={n.id}>{n.text}</p>
            ))}
          </div>
        </>
      ) : view === "projects" ? (
        <div className="panel table-wrap">
          <table>
            <thead>
              <tr>
                <th>Project</th>
                <th>Owner</th>
                <th>Status</th>
                <th>Members</th>
              </tr>
            </thead>
            <tbody>
              {projects.map((p) => (
                <tr key={p.id}>
                  <td>
                    <Link to={`/projects/${p.id}`}>{p.title}</Link>
                  </td>
                  <td>{p.owner}</td>
                  <td>{p.status}</td>
                  <td>
                    {p.members}/{p.size}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <AdminUsers data={data} update={update} notify={notify} />
      )}
    </>
  );
}
