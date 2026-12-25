import React from "react";
import { Empty } from "./UI";
import { Button } from "./ui/button";
export default function ConnectionRequests({ data, update, notify }) {
  function change(id, status) {
    update("connections", (current) =>
      current.map((c) => (c.id === id ? { ...c, status } : c)),
    );
    notify(`Connection request ${status.toLowerCase()}`);
  }
  return (
    <>
      {!(data.connections || []).length && (
        <Empty title="No connection requests" />
      )}
      {(data.connections || []).map((c) => (
        <article className="panel application-card" key={c.id}>
          <div>
            <h2>{c.skill}</h2>
            <p>
              {c.direction === "incoming" ? `From ${c.name}` : `To ${c.name}`} ·{" "}
              {c.message}
            </p>
            {!data.remote && (
              <p className="evidence-notice">
                Local demo record; no external message delivered.
              </p>
            )}
          </div>
          <span className="state">{c.status}</span>
          {c.status === "Pending" &&
            (c.direction === "incoming" ? (
              <div className="button-row">
                <Button
                   variant="secondary"
                  onClick={() => change(c.id, "Declined")}
                >
                  Decline
                </Button>
                <Button
                  
                  onClick={() => change(c.id, "Accepted")}
                >
                  Accept
                </Button>
              </div>
            ) : (
              <Button
                 variant="secondary"
                onClick={() => change(c.id, "Withdrawn")}
              >
                Withdraw request
              </Button>
            ))}
        </article>
      ))}
    </>
  );
}
