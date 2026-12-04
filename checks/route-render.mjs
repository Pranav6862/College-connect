// Route render guard.
//
// Walks every route in the app and fails if any page throws, logs an error, or
// renders without a heading. This catches the "file was split and a local helper
// was left behind" class of bug, which type-checks loosely and otherwise only
// shows up when a student opens that one page.
//
// Runs against the local prototype (no API needed).
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { baseURL } from "./config.mjs";

const ROUTES = [
  "/",
  "/projects",
  "/projects/1",
  "/projects/1/skill-gaps",
  "/teammates",
  "/people/3",
  "/posts",
  "/profile",
  "/teams",
  "/applications",
  "/portfolio",
  "/skills",
  "/student-posts",
  "/recruitment",
  "/faculty",
  "/faculty/applicants",
  "/faculty/skill-gaps",
  "/admin",
  "/admin/projects",
  "/admin/reports",
  "/workshops",
  "/welcome",
  "/no-such-page",
];

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const problems = [];
page.on("pageerror", (error) => problems.push(`page error: ${error.message}`));
page.on("console", (message) => {
  if (message.type() !== "error") return;
  // An anonymous session check answers 401 by design; that is not a page fault.
  if (message.text().includes("Failed to load resource")) return;
  problems.push(`console: ${message.text()}`);
});

try {
  for (const route of ROUTES) {
    problems.length = 0;
    await page.goto(baseURL + route, { waitUntil: "domcontentloaded" });
    try {
      await page.locator("h1").first().waitFor({ timeout: 15000 });
    } catch {
      problems.push("no heading rendered");
    }
    // Give effects a moment to throw after paint.
    await page.waitForTimeout(150);
    assert.deepEqual(problems, [], `${route} -> ${problems.join("; ")}`);
  }
  console.log(
    `PASS: ${ROUTES.length} routes render a heading with no page or console errors`,
  );
} finally {
  await browser.close();
}
