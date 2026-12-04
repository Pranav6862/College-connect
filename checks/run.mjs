import { spawnSync } from "node:child_process";
const scripts = process.argv.includes("--connected")
  ? ["connected-workspace", "connected-community", "role-reload-guard"]
  : [
      "smoke",
      "posts-recruitment",
      "profile-updates",
      "student-gaps",
      "completion",
      "community-workflows",
      "faculty-privacy",
      "skill-gaps",
      "navigation",
      "navigation-handoff",
      "desktop-sidebar",
      "route-render",
    ];
for (const script of scripts) {
  console.log(`\n--- ${script} ---`);
  const result = spawnSync(process.execPath, [`checks/${script}.mjs`], {
    stdio: "inherit",
  });
  if (result.status !== 0) process.exit(result.status || 1);
}
console.log(`\nPASS: ${scripts.length} browser check suites`);
