import { spawnSync } from "node:child_process";
import { validateApiOrigin } from "../../src/mobile/config.js";
if (Number(process.versions.node.split(".")[0]) < 22)
  throw new Error("Capacitor 8 requires Node 22+");
validateApiOrigin(process.env.VITE_NATIVE_API_ORIGIN);
for (const args of [
  ["node_modules/vite/bin/vite.js", "build"],
  ["node_modules/@capacitor/cli/bin/capacitor", "sync"],
]) {
  const result = spawnSync(process.execPath, args, { stdio: "inherit" });
  if (result.status !== 0) process.exit(result.status || 1);
}
console.log(
  "Native assets synchronized, NOT compiled or release-certified. Run mobile:release:check for blockers.",
);
