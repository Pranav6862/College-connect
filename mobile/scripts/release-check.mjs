import { readFileSync, existsSync, statSync } from "node:fs";
import { resolve, relative } from "node:path";
import { validateApiOrigin } from "../../src/mobile/config.js";
const blockers = [];
try {
  validateApiOrigin(process.env.VITE_NATIVE_API_ORIGIN);
} catch (error) {
  blockers.push(error.message);
}
const config = JSON.parse(readFileSync("capacitor.config.json"));
if (!config.appId || config.appId.startsWith("com.example."))
  blockers.push(
    "Confirm a developer-owned app ID and update both native platform identities.",
  );
if (
  config.server?.url ||
  config.server?.cleartext ||
  config.server?.allowNavigation?.includes("*")
)
  blockers.push("Unsafe native server/navigation configuration");
for (const nativeFile of [
  "android/app/build.gradle",
  "ios/App/App.xcodeproj/project.pbxproj",
]) {
  if (!readFileSync(nativeFile, "utf8").includes(config.appId))
    blockers.push(
      `${nativeFile}: app identifier does not match capacitor.config.json`,
    );
}
const gates = JSON.parse(readFileSync("mobile/release-evidence.json"));
for (const [name, gate] of Object.entries(gates)) {
  const path = gate.evidence && resolve(gate.evidence);
  if (
    gate.status !== "passed" ||
    !path ||
    relative(process.cwd(), path).startsWith("..") ||
    !existsSync(path) ||
    !statSync(path).isFile() ||
    !statSync(path).size
  )
    blockers.push(`${name}: signed build/device/load evidence is missing`);
}
if (blockers.length) {
  console.error(
    "RELEASE BLOCKED\n" + blockers.map((message) => "- " + message).join("\n"),
  );
  process.exitCode = 1;
} else
  console.log(
    "Recorded gates supplied. This check is a guardrail, not store approval or independent certification.",
  );
