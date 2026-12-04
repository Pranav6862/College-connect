import assert from "node:assert/strict";
import { chromium } from "playwright";
import { baseURL } from "./config.mjs";

const password = process.env.DEMO_PASSWORD;
assert.ok(password, "Supply DEMO_PASSWORD in the test process environment");
const browser = await chromium.launch();
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(baseURL + "/account");
  await page.getByLabel("Email", { exact: true }).fill("student@college.demo");
  await page.getByLabel("Password", { exact: true }).fill(password);
  const requests = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/"))
      requests.push(`${request.method()} ${new URL(request.url()).pathname}`);
  });
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page
    .getByText("student · Connected to PostgreSQL", { exact: true })
    .waitFor();
  assert.equal(
    requests.filter((request) => request === "GET /api/auth/session").length,
    0,
    "Login should reuse its canonical session response",
  );
  assert.equal(
    requests.filter((request) => request === "GET /api/profile").length,
    1,
  );
  requests.length = 0;
  await page.reload();
  await page
    .getByText("student · Connected to PostgreSQL", { exact: true })
    .waitFor();
  assert.equal(
    requests.filter((request) => request === "GET /api/auth/session").length,
    1,
    "Restoration should not fetch the session twice",
  );
  const savedProfile = async () =>
    page.evaluate(async () => {
      const token = sessionStorage.getItem("cc-preview-session");
      const response = await fetch("/api/profile", {
        headers: token ? { "X-CC-Preview-Session": token } : {},
      });
      return response.json();
    });
  const before = await savedProfile();
  await page.goto(baseURL + "/profile");
  await page.getByRole("button", { name: "Edit profile", exact: true }).click();
  await page
    .getByLabel("Full name", { exact: true })
    .fill("Unsaved failure-check name");
  // Explicit transport failure injection only; all reads/auth use the real API.
  await page.route("**/api/profile", (route) =>
    route.request().method() === "PUT"
      ? route.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({
            detail: "Temporary test outage. Your edits are not saved.",
          }),
        })
      : route.continue(),
  );
  await page.getByRole("button", { name: "Save profile", exact: true }).click();
  await page
    .locator(".profile-form")
    .getByRole("alert")
    .filter({ hasText: "Temporary test outage" })
    .waitFor();
  assert.equal(
    await page.getByLabel("Full name", { exact: true }).inputValue(),
    "Unsaved failure-check name",
  );
  assert.equal((await savedProfile()).name, before.name);
  await page.unroute("**/api/profile");
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.locator("a.brand").click();
  const matching = page.waitForResponse(
    (response) => response.url().endsWith("/recommendations/projects"),
    { timeout: 180000 },
  );
  await page.getByRole("button", { name: "Find matches", exact: true }).click();
  const response = await matching;
  assert.equal(response.status(), 200);
  const matches = await response.json();
  assert.ok(
    matches.length > 0,
    "The supplied demonstration snapshot has eligible opportunities",
  );
  assert.ok(
    matches.every(
      (match) =>
        typeof match.score === "number" &&
        match.components &&
        match.weights &&
        Array.isArray(match.reasons),
    ),
  );
  await page.locator(".member-recommendation").first().waitFor();
  await page
    .getByText("How this ordering was calculated", { exact: true })
    .first()
    .click();
  await page
    .getByText(/MiniLM-L6-v2, 384/)
    .first()
    .waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
  );
  await page.goto(baseURL + "/account");
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await page.getByRole("button", { name: "Sign in", exact: true }).waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "PASS: login/restoration avoid duplicate session GETs; injected 503 keeps unsaved edits and DB value intact; real backend recommendations/explanations render on desktop/mobile; logout succeeds",
  );
} finally {
  await browser.close();
}
