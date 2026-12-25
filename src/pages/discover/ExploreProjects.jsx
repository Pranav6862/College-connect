import React from "react";
import { useSearchParams } from "react-router-dom";
import { Search, Plus } from "lucide-react";
import { discoverProjects } from "../../services/projectSearch";
import useQueryState from "../../hooks/useQueryState";
import { allProjects } from "../../services/workspaceCatalog";
import { Heading, ProjectCard, Empty } from "../../components/UI";
import { Button } from "../../components/ui/button";
import { Input } from "@/components/ui/input";

export default function ExploreProjects({ data, open }) {
  const [, setParams] = useSearchParams();
  const [q, setQ] = useQueryState("q", "");
  const [category, setCategory] = useQueryState("category", "All categories");
  const [status, setStatus] = useQueryState("status", "All statuses");
  const [skill, setSkill] = useQueryState("skill", "");
  const [size, setSize] = useQueryState("size", "Any team size");
  const [sort, setSort] = useQueryState(
    "sort",
    data.remote ? "Newest" : "Default order",
  );
  let all = allProjects(data);
  const result = discoverProjects(all, {
    q,
    category,
    status,
    skill,
    size,
    sort,
  });
  return (
    <>
      <Heading
        title="Explore Projects"
        description="Find a meaningful project. Bring what you know, learn what’s next."
      >
        <Button  onClick={() => open("requirement")}>
          <Plus size={16} />
          Post a Project Requirement
        </Button>
      </Heading>
      <div className="filter-panel">
        <div className="search-field">
          <Search size={18} />
          <Input
            aria-label="Search projects"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by title, topic, or skill"
          />
        </div>
        <div className="filter-row">
          <select
            aria-label="Category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            {["All categories", ...new Set(all.map((p) => p.category))].map(
              (x) => (
                <option key={x}>{x}</option>
              ),
            )}
          </select>
          <Input
            aria-label="Filter skills"
            placeholder="Skill, e.g. React"
            value={skill}
            onChange={(e) => setSkill(e.target.value)}
          />
          <select
            aria-label="Team size"
            value={size}
            onChange={(e) => setSize(e.target.value)}
          >
            {["Any team size", "Small teams (2–4)", "Larger teams (5+)"].map(
              (x) => (
                <option key={x}>{x}</option>
              ),
            )}
          </select>
          <select
            aria-label="Status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            {["All statuses", "Recruiting", "In progress", "Completed"].map(
              (x) => (
                <option key={x}>{x}</option>
              ),
            )}
          </select>
          <button
             className="text-link"
            onClick={() => {
              setParams({});
            }}
          >
            Reset filters
          </button>
        </div>
      </div>
      <div className="results-line">
        <span role="status" aria-live="polite">
          <strong>{result.length}</strong>{" "}
          {result.length === 1 ? "project" : "projects"}
          {result.length !== all.length ? ` of ${all.length}` : ""}
        </span>
        <select
          aria-label="Sort projects"
          value={sort}
          onChange={(e) => setSort(e.target.value)}
        >
          {[
            data.remote ? "Newest" : "Default order",
            "Title A–Z",
            "Most open seats",
          ].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </div>
      {result.length ? (
        <div className="explore-grid">
          {result.map((p) => (
            <ProjectCard key={p.id} project={p} />
          ))}
        </div>
      ) : (
        <Empty title="No matching projects">
          <p>Try a broader topic or remove a filter.</p>
          <Button  variant="secondary" onClick={() => setParams({})}>
            Clear search & filters
          </Button>
        </Empty>
      )}
    </>
  );
}
