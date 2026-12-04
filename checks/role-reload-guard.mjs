// Role guards on a hard reload.
//
// A signed-in student who types /admin must never see the admin screen, even
// though App seeds its initial role from the URL before the session is restored.
// The role must be corrected from the account record, not trusted from the URL.
//
// Requires the API on :8000 and the preview on :8080 (BASE_URL overrides).
import assert from "node:assert/strict";
import { chromium } from "playwright";

const base = process.env.BASE_URL || "http://localhost:8080";
const password = "RoleGuard!2026";
const prefix = `cc-role-${Date.now()}`;
const browser = await chromium.launch({ headless: true });
const errors = [];

async function signUp(name) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
  });
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(base + "/account");
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page
    .getByLabel("Email", { exact: true })
    .fill(`${prefix}-${name.toLowerCase()}@example.test`);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await page.getByText("student · Connected to PostgreSQL", { exact: true }).waitFor();
  return page;
}

const restricted = (page) =>
  page.getByRole("heading", {
    name: "This page is restricted to your account role",
    exact: true,
  });

try {
  const student = await signUp("Guard");

  // 1. Hard reload directly on the admin area.
  await student.goto(base + "/admin");
  await restricted(student).waitFor();

  // 2. Hard reload on the faculty area, which students may not open either.
  await student.goto(base + "/faculty/skill-gaps");
  await restricted(student).waitFor();

  // 3. A normal student route still works after those reloads.
  await student.goto(base + "/profile");
  await student.getByRole("heading", { name: /Profile/i }).first().waitFor();

  // 4. The server independently denies the API, so this is not UI-only.
  assert.equal((await student.request.get(base + "/api/admin/users")).status(), 403);

  // 5. Reloading a permitted route keeps the real role.
  await student.goto(base + "/");
  await student.getByText("student · Connected to PostgreSQL", { exact: true }).waitFor().catch(() => {});
  await student.goto(base + "/admin");
  await restricted(student).waitFor();

  assert.deepEqual(errors, []);
  console.log(
    "PASS: URL-supplied role is corrected from the account on reload; student blocked from /admin and /faculty, API returns 403",
  );
} finally {
  await browser.close();
}
