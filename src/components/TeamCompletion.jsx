import React, { useState } from "react";
import { Modal } from "./UI";
import { teamParticipants } from "../services/teamParticipation";
import { Button } from "./ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
export default function TeamCompletion({
  team,
  data,
  update,
  notify,
  onClose,
}) {
  const [error, setError] = useState(""),
    [saving, setSaving] = useState(false);
  const [members, setMembers] = useState(() =>
    teamParticipants(team, data.profile),
  );
  return (
    <Modal title="Record completed project" onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (saving) return;
          setSaving(true);
          setError("");
          const date = new FormData(e.currentTarget).get("date");
          try {
            await update("teams", (current) =>
              current.map((t) =>
                t.id === team.id
                  ? {
                      ...t,
                      status: "Completed",
                      completedAt: date,
                      date,
                      participants: members,
                      contribution:
                        members.find((m) => m.userId === "self")
                          ?.contribution || "",
                      activity: "Project completion recorded",
                    }
                  : t,
              ),
            );
            notify(
              "Completion recorded with individual roles and contributions.",
            );
            onClose();
          } catch (error) {
            setError(error.message);
          } finally {
            setSaving(false);
          }
        }}
      >
        <h3>{team.title}</h3>
        <p className="evidence-notice">
          Record actual participation. These are declared records, not
          independently verified expertise.
        </p>
        {members.map((member, index) => (
          <fieldset className="member-contribution" key={index}>
            <legend>{member.name}</legend>
            <label>
              Role
              <Input
                required
                value={member.role}
                onChange={(e) =>
                  setMembers((current) =>
                    current.map((m, i) =>
                      i === index ? { ...m, role: e.target.value } : m,
                    ),
                  )
                }
              />
            </label>
            <label>
              Individual contribution
              <Textarea
                required
                value={member.contribution}
                onChange={(e) =>
                  setMembers((current) =>
                    current.map((m, i) =>
                      i === index ? { ...m, contribution: e.target.value } : m,
                    ),
                  )
                }
              />
            </label>
          </fieldset>
        ))}
        <label>
          Completion date
          <Input
            type="date"
            name="date"
            required
            defaultValue={new Date().toISOString().slice(0, 10)}
            max={new Date().toISOString().slice(0, 10)}
          />
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="modal-actions">
          <Button  variant="secondary" type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button  disabled={saving}>
            {saving ? "Saving…" : "Record completion"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
