import React, { useState } from "react";
import { Heading, Modal, Empty } from "../components/UI";
import { Plus, Pencil } from "lucide-react";
export default function Workshops({ data, update, open, role, notify }) {
  const [cancel, setCancel] = useState(null),
    [attendees, setAttendees] = useState(null);
  const registrations = data.registrations || [],
    managing = role !== "student";
  const canManage = (w) =>
    managing &&
    (!data.remote || w.host_id === data.user.id || role === "admin");
  const today = new Date().toLocaleDateString("en-CA");
  function registration(workshop) {
    const existing = registrations.find(
      (r) => r.workshopId === workshop.id && r.userId === "self",
    );
    update(
      "registrations",
      existing
        ? registrations.map((r) =>
            r === existing
              ? {
                  ...r,
                  status:
                    r.status === "Registered" ? "Cancelled" : "Registered",
                }
              : r,
          )
        : [
            ...registrations,
            {
              id: Date.now(),
              userId: "self",
              name: data.profile.name,
              workshopId: workshop.id,
              status: "Registered",
            },
          ],
    );
    notify(
      existing?.status === "Registered"
        ? "Registration cancelled"
        : data.remote
          ? "Registered for workshop"
          : "Registration saved locally",
    );
  }
  return (
    <>
      <Heading title="Workshops">
        {managing && (
          <button className="primary" onClick={() => open("workshop")}>
            <Plus size={16} />
            Publish workshop
          </button>
        )}
      </Heading>
      {!data.workshops.length && <Empty title="No workshops listed" />}
      {data.workshops.map((w) => {
        const status = w.status || "Scheduled";
        const registered = registrations.find(
          (r) =>
            r.workshopId === w.id &&
            r.userId === "self" &&
            r.status !== "Cancelled",
        );
        return (
          <section className="panel" key={w.id}>
            <div className="section-heading">
              <div>
                <span className="eyebrow">{w.date}</span>
                <h2>{w.title}</h2>
              </div>
              <span className="state">{status}</span>
            </div>
            <p>
              {w.host} · {w.skills}
            </p>
            {w.location && <p>{w.location}</p>}
            {w.description && <p>{w.description}</p>}
            <div className="button-row">
              {canManage(w) ? (
                <>
                  <button
                    className="secondary"
                    disabled={status !== "Scheduled"}
                    onClick={() => open("workshop", w)}
                  >
                    <Pencil size={14} />
                    Edit workshop
                  </button>
                  <button className="secondary" onClick={() => setAttendees(w)}>
                    Registrations & attendance
                  </button>
                  {status === "Scheduled" && (
                    <>
                      <button
                        className="text-link"
                        onClick={() => setCancel(w)}
                      >
                        Cancel workshop
                      </button>
                      {(!data.remote || w.date <= today) && (
                        <button
                          className="secondary"
                          onClick={() => {
                            update(
                              "workshops",
                              data.workshops.map((row) =>
                                row.id === w.id
                                  ? { ...row, status: "Completed" }
                                  : row,
                              ),
                            );
                            notify("Workshop marked completed");
                          }}
                        >
                          Mark completed
                        </button>
                      )}
                    </>
                  )}
                </>
              ) : (
                <button
                  className={registered ? "secondary" : "primary"}
                  disabled={
                    status !== "Scheduled" || registered?.status === "Attended"
                  }
                  onClick={() => registration(w)}
                >
                  {registered?.status === "Attended"
                    ? "Attendance recorded"
                    : status === "Cancelled"
                      ? "Workshop cancelled"
                      : registered
                        ? "Cancel registration"
                        : "Register"}
                </button>
              )}
            </div>
          </section>
        );
      })}
      {cancel && (
        <Modal title="Cancel workshop?" onClose={() => setCancel(null)}>
          <p>{cancel.title}</p>
          <p>
            Existing registration records will remain, marked with the cancelled
            workshop.
          </p>
          <div className="modal-actions">
            <button className="secondary" onClick={() => setCancel(null)}>
              Keep workshop
            </button>
            <button
              className="danger"
              onClick={() => {
                update(
                  "workshops",
                  data.workshops.map((w) =>
                    w.id === cancel.id ? { ...w, status: "Cancelled" } : w,
                  ),
                );
                setCancel(null);
                notify("Workshop cancelled");
              }}
            >
              Confirm cancellation
            </button>
          </div>
        </Modal>
      )}
      {attendees && (
        <Modal
          title="Registrations & attendance"
          onClose={() => setAttendees(null)}
        >
          <h3>{attendees.title}</h3>
          <p className="evidence-notice">
            Attendance records participation, not skill proficiency.
            {!data.remote && " Local-demo registrations only."}
          </p>
          {data.remote && attendees.date > today && (
            <p>Attendance can be recorded on or after the workshop date.</p>
          )}
          {registrations
            .filter((r) => r.workshopId === attendees.id)
            .map((r) => (
              <div className="list-row" key={r.id}>
                <div>
                  <strong>{r.name}</strong>
                  <p>{r.status}</p>
                </div>
                {r.status === "Registered" &&
                  data.workshops.find((w) => w.id === attendees.id)?.status !==
                    "Cancelled" &&
                  (!data.remote || attendees.date <= today) && (
                    <button
                      className="secondary"
                      onClick={() => {
                        update(
                          "registrations",
                          registrations.map((x) =>
                            x.id === r.id ? { ...x, status: "Attended" } : x,
                          ),
                        );
                        notify("Attendance recorded");
                      }}
                    >
                      Mark attended
                    </button>
                  )}
              </div>
            ))}
          {!registrations.some((r) => r.workshopId === attendees.id) && (
            <p>No registrations yet.</p>
          )}
        </Modal>
      )}
    </>
  );
}
