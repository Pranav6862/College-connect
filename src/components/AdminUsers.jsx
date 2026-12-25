import React, { useState } from "react";
import { Search } from "lucide-react";
import { allPeople } from "../services/workspaceCatalog";
import ConfirmationDialog from "./ConfirmationDialog";
import { Input } from "@/components/ui/input";

const labels = {
  student: "Student",
  faculty: "Faculty",
  admin: "Administrator",
};
function storedRoles() {
  try {
    return JSON.parse(localStorage.getItem("cc-user-roles") || "{}");
  } catch {
    return {};
  }
}
export default function AdminUsers({ data, update, notify }) {
  const [query, setQuery] = useState("");
  const [roles, setRoles] = useState(storedRoles);
  const [change, setChange] = useState(null);
  const people = data.remote
    ? data.users.map((user) => ({ ...user, course: user.email }))
    : allPeople(data);
  const filtered = people.filter((person) =>
    `${person.name} ${person.course || ""}`
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  async function changeRole() {
    if (data.remote) {
      await update("users", (users) =>
        users.map((user) =>
          user.id === change.person.id ? { ...user, role: change.role } : user,
        ),
      );
      notify("User role updated; their existing sessions were revoked");
    } else {
      const next = { ...roles, [change.person.id]: labels[change.role] };
      localStorage.setItem("cc-user-roles", JSON.stringify(next));
      setRoles(next);
      notify("User role updated locally");
    }
  }
  return (
    <>
      <div className="filter-panel">
        <div className="search-field">
          <Search size={18} />
          <Input
            aria-label="Search users"
            placeholder="Search by name or email"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
      </div>
      <div className="results-line" role="status">
        {filtered.length} {filtered.length === 1 ? "user" : "users"}
      </div>
      <div
        className="panel table-wrap"
        role="region"
        aria-label="User accounts"
        tabIndex={0}
      >
        <table>
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">
                {data.remote ? "Email" : "Academic information"}
              </th>
              <th scope="col">Role</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((person) => (
              <tr key={person.id}>
                <td>{person.name}</td>
                <td>{person.course}</td>
                <td>
                  <select
                    aria-label={`Role for ${person.name}`}
                    disabled={data.remote && person.id === data.user.id}
                    value={
                      data.remote
                        ? person.role
                        : Object.keys(labels).find(
                            (key) => labels[key] === roles[person.id],
                          ) || "student"
                    }
                    onChange={(event) =>
                      setChange({ person, role: event.target.value })
                    }
                  >
                    {Object.entries(labels).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </td>
              </tr>
            ))}
            {!filtered.length && (
              <tr>
                <td colSpan={3}>
                  <div className="table-empty">
                    <strong>No matching users</strong>
                    <p>Try a different name or email.</p>
                    <button className="text-link" onClick={() => setQuery("")}>
                      Clear search
                    </button>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {change && (
        <ConfirmationDialog
          title="Change account role?"
          confirmLabel="Confirm role change"
          onClose={() => setChange(null)}
          onConfirm={changeRole}
        >
          <p>
            Change <strong>{change.person.name}</strong> to{" "}
            <strong>{labels[change.role]}</strong>?
          </p>
          <p>
            {data.remote
              ? "This changes their permissions and signs them out of existing sessions."
              : "This only changes the local preview. No campus account is changed."}
          </p>
        </ConfirmationDialog>
      )}
    </>
  );
}
