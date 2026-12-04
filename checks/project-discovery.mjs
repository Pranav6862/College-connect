import assert from "node:assert/strict";
import { discoverProjects } from "../src/services/projectSearch.js";
const projects = [
  {
    id: 1,
    title: "Sensors",
    summary: "Energy readings",
    skills: ["Python"],
    category: "IoT",
    status: "Recruiting",
    size: 3,
    members: 2,
    createdAt: "2026-10-01",
  },
  {
    id: 2,
    title: "Accessible library",
    summary: "Campus books",
    skills: ["React"],
    category: "Web",
    status: "Completed",
    size: 5,
    members: 5,
    createdAt: "2026-11-01",
  },
];
const defaults = {
  q: "",
  skill: "",
  category: "All categories",
  status: "All statuses",
  size: "Any team size",
  sort: "Default order",
};
assert.deepEqual(
  discoverProjects(projects, { ...defaults, q: "  PYTHON  " }).map((p) => p.id),
  [1],
);
assert.deepEqual(
  discoverProjects(projects, { ...defaults, skill: " react " }).map(
    (p) => p.id,
  ),
  [2],
);
assert.deepEqual(
  discoverProjects(projects, {
    ...defaults,
    category: "Web",
    status: "Recruiting",
  }),
  [],
);
assert.deepEqual(
  discoverProjects(projects, { ...defaults, status: "Completed" }).map(
    (p) => p.id,
  ),
  [2],
);
assert.deepEqual(
  discoverProjects(projects, { ...defaults, sort: "Newest" }).map((p) => p.id),
  [2, 1],
);
assert.deepEqual(
  discoverProjects(projects, { ...defaults, sort: "Title A–Z" }).map(
    (p) => p.id,
  ),
  [2, 1],
);
assert.deepEqual(
  discoverProjects(projects, { ...defaults, sort: "Most open seats" }).map(
    (p) => p.id,
  ),
  [1, 2],
);
assert.deepEqual(
  discoverProjects(projects, { ...defaults, size: "Small teams (2–4)" }).map(
    (p) => p.id,
  ),
  [1],
);
assert.deepEqual(
  projects.map((p) => p.id),
  [1, 2],
  "Sorting must not mutate shared catalog state",
);
console.log(
  "PASS: discovery search trimming/case, combined filters, completed status, three orderings, team size and immutable source",
);
