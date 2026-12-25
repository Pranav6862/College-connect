import React from "react";
import { Link, useLocation } from "react-router-dom";
import { Search, Clock } from "lucide-react";
import useQueryState from "../../hooks/useQueryState";
import { availablePeople } from "../../services/workspaceCatalog";
import {
  Heading,
  Avatar,
  Tags,
  Empty,
} from "../../components/UI";
import { Button } from "../../components/ui/button";
import { Input } from "@/components/ui/input";

export default function Teammates({ data, open }) {
  const people = availablePeople(data).filter(
    (p) => !data.remote || p.id !== data.user.id,
  );
  const location = useLocation();
  const [q, setQ] = useQueryState("q", "");
  const [role, setRole] = useQueryState("role", "All roles");
  const [availability, setAvailability] = useQueryState(
    "availability",
    "Any availability",
  );
  const result = people.filter(
    (p) =>
      (p.name + " " + p.skills.join(" ") + " " + p.interests)
        .toLowerCase()
        .includes(q.toLowerCase()) &&
      (role === "All roles" || p.role === role) &&
      (availability === "Any availability" || p.availability === availability),
  );
  return (
    <>
      <Heading title="Find Teammates" />
      <div className="filter-panel">
        <div className="search-field">
          <Search size={18} />
          <Input
            aria-label="Search teammates"
            placeholder="Search names, skills, or interests"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <div className="filter-row">
          <select
            aria-label="Preferred role"
            value={role}
            onChange={(e) => setRole(e.target.value)}
          >
            {[
              ...new Set([
                "All roles",
                ...people.map((p) => p.role).filter(Boolean),
              ]),
            ].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <select
            aria-label="Availability"
            value={availability}
            onChange={(e) => setAvailability(e.target.value)}
          >
            {[
              ...new Set([
                "Any availability",
                ...people.map((p) => p.availability).filter(Boolean),
              ]),
            ].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </div>
      </div>
      <div className="results-line">{result.length} students</div>
      <div className="people-grid grid grid-cols-2 gap-5">
        {result.map((p) => (
          <article className="panel person-card" key={p.id}>
            <Avatar name={p.initials} color={p.color} />
            <h2>
              <Link
                to={`/people/${p.id}`}
                state={{ from: location.pathname + location.search }}
              >
                {p.name}
              </Link>
            </h2>
            <p>{p.course}</p>
            <strong>{p.role}</strong>
            <Tags items={p.skills} />
            <p>{p.interests}</p>
            <div className="person-facts">
              <span>
                <Clock size={15} />
                {p.availability}
              </span>
              <span>{p.experience}</span>
            </div>
            <div className="button-row">
              <Button asChild variant="secondary"><Link to={`/people/${p.id}`} state={{ from: location.pathname + location.search }}>
                View profile
              </Link></Button>
              <Button  onClick={() => open("invite", p)}>
                Invite to team
              </Button>
            </div>
          </article>
        ))}
      </div>
      {!result.length && <Empty title="No matching students" />}
    </>
  );
}
