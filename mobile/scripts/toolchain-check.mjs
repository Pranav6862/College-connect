import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
const java = spawnSync("java", ["-version"], { encoding: "utf8" });
const version = (java.stderr || java.stdout || "").match(/version "(\d+)/)?.[1];
const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
const checks = {
  node22: Number(process.versions.node.split(".")[0]) >= 22,
  java21: Number(version) >= 21,
  androidSdk36: Boolean(
    sdk && existsSync(`${sdk}/platforms/android-36/android.jar`),
  ),
  xcode:
    process.platform === "darwin" &&
    spawnSync("xcodebuild", ["-version"], { stdio: "ignore" }).status === 0,
};
console.log(
  JSON.stringify(
    {
      checks,
      note: "Preflight only; no APK/AAB/IPA compiled by this command.",
    },
    null,
    2,
  ),
);
if (Object.values(checks).some((value) => !value)) process.exitCode = 1;
