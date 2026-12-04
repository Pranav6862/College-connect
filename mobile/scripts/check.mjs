import { Capacitor } from "@capacitor/core";
import { previewSession } from "../../src/services/api.js";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import {
  validateApiOrigin,
  apiUrl,
  isNative,
} from "../../src/mobile/config.js";
import { mapConcurrent } from "../../src/services/concurrency.js";
assert.equal(isNative(), false);
assert.equal(apiUrl("/profile"), "/api/profile");
assert.equal(
  validateApiOrigin("https://api.college.edu/"),
  "https://api.college.edu",
);
for (const url of [
  "",
  "http://api.college.edu",
  "https://localhost",
  "https://127.1",
  "https://2130706433",
  "https://10.0.0.1",
  "https://192.168.1.1",
  "https://[::1]",
  "https://example.com",
  "https://api.example.com",
  "https://api.test",
  "https://api.college.edu/api",
  "https://me:secret@api.college.edu",
  "https://api.college.edu?key=value",
  "https://api.college.edu#fragment",
])
  assert.throws(() => validateApiOrigin(url), undefined, url);
assert.throws(() => apiUrl("//evil"));
let active = 0,
  maximum = 0;
const input = Array.from({ length: 100 }, (_, index) => index);
const output = await mapConcurrent(input, 4, async (value) => {
  maximum = Math.max(maximum, ++active);
  await new Promise((resolve) => setTimeout(resolve, 1));
  active--;
  return value * 2;
});
assert.deepEqual(
  output,
  input.map((value) => value * 2),
);
assert.equal(maximum, 4);
let starts = 0;
await assert.rejects(
  mapConcurrent(input, 4, async () => {
    starts++;
    throw new Error("injected");
  }),
  /injected/,
);
assert.ok(starts <= 4);
assert.deepEqual(await mapConcurrent([], 4, async () => 1), []);
assert.throws(() => validateApiOrigin("https://api.college.edu/path"));
const config = JSON.parse(readFileSync("capacitor.config.json"));
assert.equal(config.webDir, "dist");
assert.equal(config.plugins.CapacitorHttp.enabled, true);
assert.equal(config.server.cleartext, false);
assert.equal(config.server.url, undefined);
for (const path of [
  "android/app/src/main/AndroidManifest.xml",
  "ios/App/App.xcodeproj/project.pbxproj",
  "ios/App/App/PrivacyInfo.xcprivacy",
])
  assert.ok(existsSync(path), path);
assert.match(
  readFileSync("android/app/src/main/AndroidManifest.xml", "utf8"),
  /allowBackup="false"/,
);
assert.match(
  readFileSync("ios/App/App.xcodeproj/project.pbxproj", "utf8"),
  /PrivacyInfo.xcprivacy in Resources/,
);
console.log(
  "PASS: API URL guard, same-origin web compatibility, 100-item ordered bounded read scheduling (max 4), failure stop, native project/config/privacy guards",
);

const originalNative = Capacitor.isNativePlatform;
Capacitor.isNativePlatform = () => true;
try {
  assert.equal(previewSession(), "");
  assert.throws(() => apiUrl("/profile"), /not configured/);
} finally {
  Capacitor.isNativePlatform = originalNative;
}
console.log(
  "PASS: native mode refuses preview-token fallback and missing API configuration",
);
