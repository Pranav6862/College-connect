import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import TopicSuggestions from "./TopicSuggestions";
import * as api from "../services/api";
import { splitSkills } from "../services/profileSignals";
import { Modal } from "./UI";
import { Button } from "./ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
const categories = [
  "Project showcase",
  "Personal experiment",
  "Hackathon / competition",
  "Achievement / certification",
  "Workshop",
  "Learning update",
  "Academic / technical activity",
  "Skill Exchange",
];
export default function Forms({ modal, close, data, update, notify, role }) {
  const { type, item } = modal;
  const navigate = useNavigate();
  const [category, setCategory] = useState(item?.category || categories[0]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [roleNames, setRoleNames] = useState(item?.roles || []);
  const done = (msg) => {
    notify(msg);
    close();
  };
  const field = (name, label, opts = {}) => (
    <label>
      {label}
      <Input name={name} defaultValue={item?.[name] || ""} {...opts} />
    </label>
  );
  const text = (name, label, required = true) => (
    <label>
      {label}
      <Textarea
        aria-label={label}
        name={name}
        required={required}
        defaultValue={item?.[name] || ""}
      />
    </label>
  );
  async function submit(e) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      const blankRequired = [...e.currentTarget.elements].find((element) =>
        element.required && ["INPUT", "TEXTAREA"].includes(element.tagName) &&
        typeof element.value === "string" && !element.value.trim());
      if (blankRequired) {
        setError("Complete the required fields. Spaces alone are not a valid answer.");
        blankRequired.focus();
        return;
      }
      const f = Object.fromEntries([...new FormData(e.currentTarget)].map(([key, value]) =>
        [key, typeof value === "string" ? value.trim() : value]));
      if (f.title && !f.title.trim()) {
        setError("Enter a title, not only spaces.");
        return;
      }
      if (type === "post") {
        const files = [...e.currentTarget.elements.media.files];
        if (files.some((x) => x.size > 10 * 1024 * 1024)) {
          setError("Each supporting file must be under 10 MB.");
          return;
        }
        const p = {
          ...item,
          ...f,
          id: item?.id || Date.now(),
          recommendationUse: f.recommendationUse === "on",
          updatedAt: new Date().toISOString(),
          ...(data.remote ? { pendingFiles: files } : {}),
          attachments: files.length
            ? files.map((x) => x.name)
            : item?.attachments || [],
        };
        delete p.media;
        const saved = await update(
          "posts",
          item
            ? data.posts.map((x) => (x.id === item.id ? p : x))
            : [p, ...data.posts],
        );
        done(
          saved?.uploadErrors?.length
            ? `Post saved; supporting file upload failed: ${saved.uploadErrors.join("; ")}`
            : item
              ? "Post and activity profile updated"
              : "Post published. Activity profile updated.",
        );
        if (!item) navigate(`/student-posts#post-${saved?.id || p.id}`);
      }
      if (type === "requirement") {
        const p = {
          ...item,
          ...f,
          id: item?.id || Date.now(),
          skills: f.skills
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          roles: f.roles
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          size: Number(f.size),
          members: item?.members || 1,
          owner: data.profile.name,
          initials: "AM",
          color: "sage",
          icon: "book",
          status: item?.status || "Recruiting",
        };
        p.roleRequirements = Object.fromEntries(
          p.roles.map((name, index) => [
            name,
            {
              required: splitSkills(f[`required-${index}`]),
              desired: splitSkills(f[`desired-${index}`]),
              vacancies: Number(f[`vacancies-${index}`] || 1),
            },
          ]),
        );
        const saved = await update(
          "requirements",
          item
            ? data.requirements.map((row) => (row.id === item.id ? p : row))
            : [p, ...data.requirements],
        );
        done(
          item
            ? "Project requirement updated"
            : data.remote
              ? "Project requirement published"
              : "Project requirement published. Review the example member shortlist below.",
        );
        navigate(
          `/projects/${saved?.id || p.id}?context=${role === "faculty" ? "faculty" : "recruitment"}#recommended-members`,
          {
            state: { from: role === "faculty" ? "/faculty" : "/recruitment" },
          },
        );
      }
      if (type === "apply") {
        await update("applications", [
          {
            id: Date.now(),
            projectId: item.id,
            title: item.title,
            role: f.role,
            note: f.note,
            status: "Under review",
            date: "Oct 24",
          },
          ...data.applications,
        ]);
        done(data.remote ? "Application sent" : "Application sent locally");
      }
      if (type === "invite") {
        const selectedProject = [...data.requirements, ...data.teams].find(
          (p) => String(p.id) === f.team,
        );
        if (!selectedProject) {
          setError("Choose one of your projects.");
          return;
        }
        if (
          (data.sentInvitations || []).some(
            (i) =>
              i.personId === item.id &&
              i.projectId === selectedProject.id &&
              i.status === "Sent",
          )
        ) {
          setError(
            "You already have an invitation saved for this student and project.",
          );
          return;
        }
        await update("sentInvitations", [
          {
            id: Date.now(),
            personId: item.id,
            projectId: selectedProject.id,
            projectTitle: selectedProject.title,
            role: f.role,
            message: f.message,
            status: "Sent",
          },
          ...(data.sentInvitations || []),
        ]);
        if (!data.remote)
          await update("notifications", [
            {
              id: Date.now(),
              text: `Invitation saved for ${item.name} for ${selectedProject.title}.`,
              path: "/recruitment?tab=sent",
              read: false,
            },
            ...data.notifications,
          ]);
        done(`Invitation to ${item.name} saved`);
      }
      if (type === "exchange") {
        const exchange = {
          ...f,
          id: item?.id || Date.now(),
          name: data.profile.name,
          initials: data.profile.name
            .split(" ")
            .map((s) => s[0])
            .join(""),
          ownerId: "self",
        };
        await update(
          "exchanges",
          item
            ? data.exchanges.map((x) => (x.id === item.id ? exchange : x))
            : [exchange, ...data.exchanges],
        );
        done("Skill exchange published");
      }
      if (type === "connect") {
        if (
          (data.connections || []).some(
            (c) =>
              c.exchangeId === item.id &&
              ["Pending", "Accepted"].includes(c.status),
          )
        ) {
          setError("An active request already exists for this exchange.");
          return;
        }
        await update("connections", [
          {
            id: Date.now(),
            exchangeId: item.id,
            name: item.name,
            skill: item.skill,
            message: f.message,
            status: "Pending",
            direction: "outgoing",
          },
          ...(data.connections || []),
        ]);
        if (!data.remote)
          await update("notifications", [
            {
              id: Date.now(),
              text: `Your request to connect with ${item.name} about ${item.skill} is saved.`,
              path: "/skills?tab=requests",
              read: false,
            },
            ...data.notifications,
          ]);
        done(
          data.remote
            ? "Connection request sent"
            : "Connection request saved locally",
        );
      }
      if (type === "activity") {
        await update(
          "teams",
          data.teams.map((t) =>
            t.id === item.id
              ? { ...t, activity: f.update, date: "Just now" }
              : t,
          ),
        );
        done("Team update added");
      }
      if (type === "report") {
        await api.post("/reports", {
          entity_type: item.entity_type,
          entity_id: item.id,
          reason: f.reason,
        });
        done("Report sent for administrator review");
      }
      if (type === "workshop") {
        const workshop = {
          ...f,
          id: item?.id || Date.now(),
          host: item?.host || data.profile.name,
          status: item?.status || "Scheduled",
        };
        await update(
          "workshops",
          item?.id
            ? data.workshops.map((w) => (w.id === item.id ? workshop : w))
            : [workshop, ...data.workshops],
        );
        done("Workshop published");
      }
    } catch (error) {
      setError(error.message);
    } finally {
      setSaving(false);
    }
  }
  const titles = {
    report: "Report content",
    post: item ? "Edit Post" : "Create Post",
    requirement: item
      ? "Edit project requirement"
      : "Post a Project Requirement",
    apply: "Apply to project",
    invite: `Invite ${item?.name}`,
    delete: "Delete post?",
    exchange: "Offer or request help",
    connect: `Connect with ${item?.name}`,
    activity: "Add team update",
    workshop: item?.id ? "Edit workshop" : "Publish workshop",
  };
  return (
    <Modal title={titles[type]} onClose={close}>
      {type === "delete" ? (
        <>
          <p>Delete “{item.title}”? This cannot be undone.</p>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <div className="modal-actions">
            <Button  variant="secondary" onClick={close}>
              Cancel
            </Button>
            <Button
               variant="destructive"
              disabled={saving}
              onClick={async () => {
                setSaving(true);
                try {
                  await update(
                    "posts",
                    data.posts.filter((x) => x.id !== item.id),
                  );
                  done("Post deleted");
                } catch (error) {
                  setError(error.message);
                } finally {
                  setSaving(false);
                }
              }}
            >
              Delete post
            </Button>
          </div>
        </>
      ) : (
        <form onSubmit={submit}>
          {type === "report" && (
            <>
              <h3>{item.title}</h3>
              {text("reason", "Reason")}
            </>
          )}
          {type === "post" && (
            <>
              <p className="post-form-notice">
                Share personal work or learning. This post will appear in
                Student Posts and your Activity & Learning profile.
              </p>
              {field("title", "Title", { required: true, maxLength: 120 })}
              <label>
                Category
                <select
                  name="category"
                  aria-label="Category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  {categories.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              {text("description", "Description")}
              {data.remote && (
                <label>
                  Visibility
                  <select
                    name="visibility"
                    aria-label="Visibility"
                    defaultValue={item?.visibility || "campus"}
                  >
                    <option value="campus">Campus</option>
                    <option value="private">Only me</option>
                  </select>
                </label>
              )}
              <label>
                Activity intent
                <select
                  aria-label="Activity intent"
                  name="intent"
                  defaultValue={item?.intent || "activity"}
                >
                  <option value="activity">Share work or activity</option>
                  <option value="learning">Currently learning</option>
                  <option value="teaching">Can offer help</option>
                  <option value="want-to-learn">Want to learn</option>
                </select>
              </label>
              <label className="checkbox-label">
                <input
                  name="recommendationUse"
                  type="checkbox"
                  defaultChecked={item?.recommendationUse !== false}
                />
                Use this activity for profile suggestions and recommendations
              </label>
              {field("skills", "Skills & technologies (comma separated)", {
                required: true,
              })}
              {data.remote && <TopicSuggestions source="description" />}
              {field("url", "GitHub repository or live demo URL", {
                type: "url",
              })}
              <div className="form-grid">
                {field("date", "Date", { type: "date", required: true })}
                {["Project showcase", "Personal experiment"].includes(
                  category,
                ) && (
                  <label>
                    Status
                    <select
                      name="status"
                      defaultValue={item?.status || "In progress"}
                    >
                      <option>In progress</option>
                      <option>Completed</option>
                    </select>
                  </label>
                )}
              </div>
              <label>
                Supporting media & files
                <Input
                  name="media"
                  type="file"
                  multiple
                  accept="image/png,image/jpeg,image/webp,video/mp4,.pdf,.txt"
                />
              </label>
              <p className="form-notice">
                {data.remote
                  ? "PDF, PNG, JPEG, WebP, MP4 or UTF-8 text. Up to 10 MB per file; access follows post visibility."
                  : "Prototype: only file names are saved, not file contents."}
              </p>
            </>
          )}
          {type === "requirement" && (
            <>
              {field("title", "Project title", { required: true })}
              <label>
                Category
                <select
                  name="category"
                  aria-label="Category"
                  defaultValue={item?.category}
                >
                  {[
                    "Web Development",
                    "Artificial Intelligence",
                    "IoT",
                    "Cybersecurity",
                    "Mobile Apps",
                    "Data Analysis",
                    "Sustainability",
                  ].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              {text("summary", "Project objective")}
              {field("skills", "Required skills (comma separated)", {
                required: true,
              })}
              {data.remote && <TopicSuggestions source="summary" />}
              {field("roles", "Open roles (comma separated)", {
                required: true,
                onChange: (e) => setRoleNames(splitSkills(e.target.value)),
              })}
              {roleNames.map((name, index) => (
                <fieldset className="member-contribution" key={index}>
                  <legend>{name}</legend>
                  <label>
                    Required skills for {name}
                    <Input
                      name={`required-${index}`}
                      defaultValue={
                        item?.roleRequirements?.[name]?.required?.join(", ") ||
                        ""
                      }
                      placeholder="Comma separated"
                    />
                  </label>
                  <label>
                    Desirable skills for {name}
                    <Input
                      name={`desired-${index}`}
                      defaultValue={
                        item?.roleRequirements?.[name]?.desired?.join(", ") ||
                        ""
                      }
                      placeholder="Comma separated"
                    />
                  </label>
                  <label>
                    Vacancy limit for {name}
                    <Input
                      name={`vacancies-${index}`}
                      type="number"
                      min="1"
                      max="20"
                      defaultValue={
                        item?.roleRequirements?.[name]?.vacancies || 1
                      }
                      required
                    />
                  </label>
                </fieldset>
              ))}
              <div className="form-grid">
                {field("size", "Total team size", {
                  type: "number",
                  min: 2,
                  max: 20,
                  required: true,
                })}
                {field("availability", "Weekly availability", {
                  required: true,
                  placeholder: "e.g. 4–6 hours / week",
                })}
              </div>
              <label>
                Experience expectations
                <select name="level" defaultValue={item?.level}>
                  <option>Beginners welcome</option>
                  <option>All levels welcome</option>
                  <option>Some project experience</option>
                </select>
              </label>
            </>
          )}
          {type === "apply" && (
            <>
              <h3>{item.title}</h3>
              <label>
                Role
                <select name="role">
                  {item.roles.map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
              </label>
              <label>
                Why are you interested?
                <Textarea name="note" required maxLength={1000} />
              </label>
              <p className="form-notice">
                Your profile is included. No resume required.
              </p>
            </>
          )}
          {type === "invite" && (
            <>
              <label>
                Project
                <select
                  name="team"
                  aria-label="Project"
                  required
                  defaultValue={item.project?.id || ""}
                >
                  <option value="">Choose a current team or project</option>
                  {(data.remote
                    ? data.requirements.filter((p) => p.status === "Recruiting")
                    : [
                        ...data.teams.filter((t) => t.status !== "Completed"),
                        ...data.requirements.filter(
                          (p) => p.status === "Recruiting",
                        ),
                      ]
                  ).map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Proposed role
                <Input name="role" required defaultValue={item.role} />
              </label>
              <label>
                Message
                <Textarea name="message" required />
              </label>
              <p className="form-notice">
                {data.remote
                  ? "The recipient can accept or decline in their account."
                  : "Prototype: invitations stay in this browser; no messages are delivered."}
              </p>
            </>
          )}
          {type === "exchange" && (
            <>
              <label>
                Type
                <select name="type" defaultValue={item?.type || "Offering"}>
                  <option>Offering</option>
                  <option>Requesting</option>
                </select>
              </label>
              {field("skill", "Skill", { required: true })}
              {text("description", "What would you like to work on?")}
              {field("availability", "Availability", { required: true })}
            </>
          )}
          {type === "connect" && (
            <>
              <h3>{item.skill}</h3>
              <label>
                Message
                <Textarea
                  name="message"
                  required
                  placeholder="What would you like to work on together?"
                />
              </label>
              <p className="form-notice">
                {data.remote
                  ? "Sent to the exchange owner’s account."
                  : "Prototype: this request stays in your browser."}
              </p>
            </>
          )}
          {type === "activity" && (
            <label>
              Team update
              <Textarea name="update" required />
            </label>
          )}
          {type === "workshop" && (
            <>
              {field("title", "Workshop title", { required: true })}
              {field("date", "Date", { required: true, type: "date" })}
              {field("skills", "Skills covered", { required: true })}
              {field("location", "Location or meeting URL")}
              {text("description", "Workshop details", false)}
            </>
          )}
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <div className="modal-actions">
            <Button type="button"  variant="secondary" onClick={close}>
              Cancel
            </Button>
            <Button  type="submit" disabled={saving}>
              {saving
                ? "Saving…"
                : {
                    report: "Submit report",
                    post: item ? "Save changes" : "Publish post",
                    requirement: item
                      ? "Save requirement"
                      : "Publish requirement",
                    apply: "Send application",
                    invite: "Send invitation",
                    exchange: "Publish",
                    connect: "Save request",
                    activity: "Add update",
                    workshop: item?.id ? "Edit workshop" : "Publish workshop",
                  }[type]}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
