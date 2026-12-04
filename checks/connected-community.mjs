import { baseURL as testBase } from "./config.mjs";
import assert from "node:assert/strict";
import { chromium } from "playwright";
const browser = await chromium.launch({ headless: true }),
  base = testBase,
  prefix = `community-check-${Date.now()}`,
  errors = [];
async function pageFor(email) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
  });
  const p = await context.newPage();
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(base + "/account");
  await p.getByLabel("Email", { exact: true }).fill(email);
  await p.getByLabel("Password", { exact: true }).fill("CollegeDemo!2026");
  await p.getByRole("button", { name: "Sign in", exact: true }).click();
  await p.getByText(/Connected to PostgreSQL/).waitFor();
  return p;
}
const faculty = await pageFor("faculty@college.demo"),
  student = await pageFor("student@college.demo"),
  admin = await pageFor("admin@college.demo");
const peer = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
peer.on("pageerror", (e) => errors.push(e.message));
await peer.goto(base + "/account");
await peer.getByRole("button", { name: "Create account", exact: true }).click();
await peer.getByLabel("Name", { exact: true }).fill("Peer Learner");
await peer.getByLabel("Email", { exact: true }).fill(prefix + "@example.test");
await peer.getByLabel("Password", { exact: true }).fill("CollegeDemo!2026");
await peer.getByRole("button", { name: "Create account", exact: true }).click();
await peer.getByText(/Connected to PostgreSQL/).waitFor();
await student.goto(base + "/skills");
await student
  .getByRole("button", { name: "Offer or request help", exact: true })
  .click();
let modal = student.getByRole("dialog");
await modal.getByLabel("Skill", { exact: true }).fill(prefix + " React");
await modal
  .getByLabel("What would you like to work on?", { exact: true })
  .fill("Build accessible components together.");
await modal
  .getByLabel("Availability", { exact: true })
  .fill("Friday afternoons");
await modal.getByRole("button", { name: "Publish", exact: true }).click();
await modal.waitFor({ state: "hidden" });
await peer.goto(base + "/skills");
const offer = peer.locator(".exchange-card").filter({ hasText: prefix });
await offer.getByRole("button", { name: "Connect", exact: true }).click();
modal = peer.getByRole("dialog");
await modal
  .getByLabel("Message", { exact: true })
  .fill("Can we build an accessible form together?");
await modal.getByRole("button", { name: "Save request", exact: true }).click();
await modal.waitFor({ state: "hidden" });
await student.goto(base + "/skills?tab=requests");
await student
  .locator(".application-card")
  .filter({ hasText: prefix })
  .getByRole("button", { name: "Accept", exact: true })
  .click();
await student
  .locator(".application-card")
  .filter({ hasText: prefix })
  .getByText("Accepted", { exact: true })
  .waitFor();
await peer.goto(base + "/skills?tab=requests");
await peer.getByText("Accepted", { exact: true }).waitFor();
assert.equal(
  await peer
    .getByText("Local demo record; no external message delivered.", {
      exact: true,
    })
    .count(),
  0,
);
await faculty.goto(base + "/workshops");
await faculty
  .getByRole("button", { name: "Publish workshop", exact: true })
  .click();
modal = faculty.getByRole("dialog");
await modal
  .getByLabel("Workshop title", { exact: true })
  .fill(prefix + " accessible forms");
await modal.getByLabel("Date", { exact: true }).fill("2026-10-01");
await modal
  .getByLabel("Skills covered", { exact: true })
  .fill("React, Accessibility");
await modal
  .getByLabel("Location or meeting URL", { exact: true })
  .fill("Computer Lab 2");
await modal
  .getByRole("button", { name: "Publish workshop", exact: true })
  .click();
await modal.waitFor({ state: "hidden" });
await student.goto(base + "/workshops");
let workshop = student
  .locator("section.panel")
  .filter({ hasText: prefix + " accessible forms" });
await workshop.getByRole("button", { name: "Register", exact: true }).click();
await workshop
  .getByRole("button", { name: "Cancel registration", exact: true })
  .waitFor();
await faculty.goto(base + "/workshops");
workshop = faculty
  .locator("section.panel")
  .filter({ hasText: prefix + " accessible forms" });
await workshop
  .getByRole("button", { name: "Registrations & attendance", exact: true })
  .click();
modal = faculty.getByRole("dialog");
await modal.getByRole("button", { name: "Mark attended", exact: true }).click();
await modal.getByText("Attended", { exact: true }).waitFor();
await modal.getByRole("button", { name: "Close dialog", exact: true }).click();
await workshop
  .getByRole("button", { name: "Mark completed", exact: true })
  .click();
await workshop.getByText("Completed", { exact: true }).waitFor();
await student.goto(base + "/workshops");
await student
  .locator("section.panel")
  .filter({ hasText: prefix + " accessible forms" })
  .getByRole("button", { name: "Attendance recorded", exact: true })
  .waitFor();
await faculty.goto(base + "/faculty/skill-gaps");
await faculty
  .getByRole("heading", { name: "Skill Gaps", exact: true })
  .waitFor();
assert.equal(
  await faculty.getByText("Local demo cohort", { exact: false }).count(),
  0,
);
assert.equal(await faculty.locator(".gap-student-list").count(), 0);
await student.goto(base + "/admin");
await student
  .getByRole("heading", {
    name: "This page is restricted to your account role",
    exact: true,
  })
  .waitFor();
const forbidden = await student.request.get(base + "/api/admin/users");
assert.equal(forbidden.status(), 403);
await admin.goto(base + "/admin");
const userRow = admin
  .locator("tbody tr")
  .filter({ hasText: prefix + "@example.test" });
await userRow.getByRole("combobox").selectOption({ label: "Faculty" });
// Cancelling must leave the account/session unchanged.
await admin
  .getByRole("dialog", { name: "Change account role?" })
  .getByRole("button", { name: "Cancel", exact: true })
  .click();
assert.equal(
  (await peer.request.get(base + "/api/auth/session")).status(),
  200,
);
await userRow.getByRole("combobox").selectOption({ label: "Faculty" });
await admin
  .getByRole("dialog")
  .getByRole("button", { name: "Confirm role change", exact: true })
  .click();
await admin.getByRole("dialog").waitFor({ state: "hidden" });
await admin
  .getByText("User role updated; their existing sessions were revoked", {
    exact: true,
  })
  .waitFor();
assert.equal(
  (await peer.request.get(base + "/api/auth/session")).status(),
  401,
);
await userRow.getByRole("combobox").selectOption({ label: "Student" });
await admin
  .getByRole("dialog")
  .getByRole("button", { name: "Confirm role change", exact: true })
  .click();
await admin.getByRole("dialog").waitFor({ state: "hidden" });
await admin
  .getByText("User role updated; their existing sessions were revoked", {
    exact: true,
  })
  .waitFor();
for (const width of [390, 768, 1440]) {
  await faculty.setViewportSize({ width, height: 900 });
  await faculty.goto(base + "/workshops");
  await faculty
    .getByRole("heading", { name: "Workshops", exact: true })
    .waitFor();
  assert.equal(
    await faculty.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
  );
}
assert.deepEqual(errors, []);
await browser.close();
console.log(
  "PASS: actual exchange requests/acceptance across accounts, workshop registration/attendance/completion, faculty report isolation, server-enforced admin roles/session revocation, and responsive layouts",
);
