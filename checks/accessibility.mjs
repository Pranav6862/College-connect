// Accessibility guard.
//
// Runs axe-core against the main routes and fails on violations that affect
// real use: text contrast, form labels, accessible names and landmark
// structure. Colour changes in the stylesheets are easy to make and easy to
// get subtly wrong, so this keeps the light sage palette honest instead of
// relying on someone noticing that a caption became hard to read.
//
// Runs against the local prototype (no API needed).
import { chromium } from "playwright";
import { injectAxe } from "axe-playwright";
import { baseURL } from "./config.mjs";

const ROUTES = [
  "/",
  "/projects",
  "/teammates",
  "/posts",
  "/workshops",
  "/account",
  "/profile",
  "/teams",
  "/people/1",
];

// Rules that encode the failures this app has actually had.
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

const browser = await chromium.launch();
const failures = [];

for (const route of ROUTES) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const pageErrors = [];
  page.on("pageerror", (e) => pageErrors.push(e.message));

  await page.goto(baseURL + route, { waitUntil: "networkidle" });
  await page.waitForTimeout(600);
  await injectAxe(page);

  const violations = await page.evaluate(async (tags) => {
    const result = await window.axe.run(document, {
      runOnly: { type: "tag", values: tags },
    });
    return result.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      help: v.help,
      nodes: v.nodes.slice(0, 3).map((n) => n.target.join(" ")),
      count: v.nodes.length,
    }));
  }, TAGS);

  for (const v of violations) {
    failures.push(`${route} · ${v.impact} · ${v.id} (${v.count}) — ${v.help}`);
    for (const node of v.nodes) failures.push(`    ${node}`);
  }
  for (const e of pageErrors) failures.push(`${route} · pageerror — ${e}`);

  console.log(`  ${route.padEnd(12)} ${violations.length === 0 ? "clean" : `${violations.length} violation(s)`}`);
  await page.close();
}

await browser.close();

if (failures.length > 0) {
  console.error(`\nFAIL: ${failures.length} accessibility problem(s)\n`);
  for (const f of failures) console.error("  " + f);
  process.exit(1);
}

console.log(`\nPASS: ${ROUTES.length} routes have no accessibility violations`);
