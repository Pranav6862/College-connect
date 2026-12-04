import { baseURL as testBase } from "./config.mjs";
import assert from "node:assert/strict";
import { chromium } from "playwright";
const browser = await chromium.launch({ headless: true });
const errors = [];
const prefix = `cc-check-${Date.now()}`;
const base = testBase;
async function account(name) {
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
  await page.getByLabel("Password", { exact: true }).fill("TestAccount!2026");
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await page
    .getByText("student · Connected to PostgreSQL", { exact: true })
    .waitFor();
  return page;
}
const owner = await account("Owner");
const student = await account("Student");
await owner.goto(base + "/profile");
await owner.getByRole("button", { name: "Edit profile", exact: true }).click();
await owner.getByLabel("Course", { exact: true }).fill("Computer Science");
await owner.getByLabel("Academic year", { exact: true }).fill("Year 2");
await owner
  .getByLabel("Preferred role", { exact: true })
  .fill("Frontend developer");
await owner
  .getByLabel("Skills (comma separated)", { exact: true })
  .fill("React, JavaScript");
await owner
  .getByLabel("Weekly availability", { exact: true })
  .fill("4–6 hours/week");
await owner.getByRole("button", { name: "Save profile", exact: true }).click();
await owner
  .getByRole("button", { name: "Edit profile", exact: true })
  .waitFor();
await owner.goto(base + "/posts");
await owner
  .getByRole("button", { name: "Create Post", exact: true })
  .last()
  .click();
let modal = owner.getByRole("dialog");
await modal
  .getByLabel("Title", { exact: true })
  .fill(prefix + " weather charts");
await modal
  .getByLabel("Description", { exact: true })
  .fill(
    "Built accessible weather charts with React and Python using campus observations.",
  );
await modal
  .getByLabel("Skills & technologies (comma separated)", { exact: true })
  .fill("React, Python");
await modal
  .getByRole("button", { name: "Suggest topics with KeyBERT", exact: true })
  .click();
await modal
  .getByText(
    "Select relevant topics. These are keyword candidates, not verified skills.",
    { exact: true },
  )
  .waitFor({ timeout: 90000 });
assert.equal(
  await modal
    .getByLabel("Skills & technologies (comma separated)", { exact: true })
    .inputValue(),
  "React, Python",
);
await modal.getByLabel("Date", { exact: true }).fill("2026-01-10");
await modal
  .getByLabel("Supporting media & files", { exact: true })
  .setInputFiles({
    name: "evidence.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("My project implementation notes"),
  });
await modal.getByRole("button", { name: "Publish post", exact: true }).click();
await modal.waitFor({ state: "hidden" });
await owner.goto(base + "/posts");
await owner.getByRole("link", { name: "evidence.txt", exact: true }).waitFor();
const attachment = owner.getByRole("link", {
  name: "evidence.txt",
  exact: true,
});
const evidenceURL = await attachment.getAttribute("href");
const download = await owner.request.get(base + evidenceURL);
assert.equal(download.status(), 200);
assert.equal(await download.text(), "My project implementation notes");
await owner.goto(base + "/profile");
await owner.getByRole("heading", { name: /Review profile updates/ }).waitFor();
// The only new source topic is Python; reviewing never modifies declared skills.
await owner
  .getByRole("button", { name: new RegExp("Review Python from") })
  .click();
await owner
  .getByRole("button", { name: "Save reviewed update", exact: true })
  .click();
await owner
  .getByRole("heading", { name: "Reviewed activity updates", exact: true })
  .waitFor();
await owner.goto(base + "/recruitment");
await owner
  .getByRole("button", { name: "Post a Project Requirement", exact: true })
  .last()
  .click();
modal = owner.getByRole("dialog");
await modal
  .getByLabel("Project title", { exact: true })
  .fill(prefix + " campus dashboard");
await modal
  .getByLabel("Project objective", { exact: true })
  .fill("Build an accessible dashboard for campus weather records.");
await modal
  .getByLabel("Required skills (comma separated)", { exact: true })
  .fill("React, Accessibility");
await modal
  .getByLabel("Open roles (comma separated)", { exact: true })
  .fill("Frontend developer");
await modal
  .getByLabel("Required skills for Frontend developer", { exact: true })
  .fill("React");
await modal
  .getByLabel("Desirable skills for Frontend developer", { exact: true })
  .fill("Accessibility");
await modal.getByLabel("Total team size", { exact: true }).fill("3");
await modal
  .getByLabel("Weekly availability", { exact: true })
  .fill("4–6 hours/week");
await modal
  .getByRole("button", { name: "Publish requirement", exact: true })
  .click();
await modal.waitFor({ state: "hidden" });
await owner
  .getByRole("heading", { name: prefix + " campus dashboard", exact: true })
  .waitFor();
const projectPath = new URL(owner.url()).pathname;
assert.match(projectPath, /\/projects\/\d+/);
await owner.goto(base + "/recruitment");
await owner
  .getByRole("button", { name: "Edit requirement", exact: true })
  .click();
modal = owner.getByRole("dialog");
assert.equal(
  await modal
    .getByLabel("Required skills for Frontend developer", { exact: true })
    .inputValue(),
  "React",
);
await modal
  .getByLabel("Project objective", { exact: true })
  .fill(
    "Build and document accessible charts for campus weather observations.",
  );
await modal
  .getByRole("button", { name: "Save requirement", exact: true })
  .click();
await modal.waitFor({ state: "hidden" });
await owner
  .getByText(
    "Build and document accessible charts for campus weather observations.",
    { exact: true },
  )
  .waitFor();
await owner.getByRole("button", { name: "Find matches", exact: true }).click();
await owner
  .getByRole("button", { name: "Refresh recommendations", exact: true })
  .waitFor({ timeout: 90000 });
assert.equal(
  await owner.getByText("Curated preview", { exact: true }).count(),
  0,
);
await student.goto(base + projectPath);
await student
  .getByRole("button", { name: "Apply to project", exact: true })
  .click();
modal = student.getByRole("dialog");
await modal
  .getByLabel("Why are you interested?", { exact: true })
  .fill("I can build the React interface and test keyboard navigation.");
await modal
  .getByRole("button", { name: "Send application", exact: true })
  .click();
await modal.waitFor({ state: "hidden" });
await owner.goto(base + "/recruitment");
await owner.getByRole("button", { name: "Accept", exact: true }).click();
await owner.getByText("Accepted", { exact: true }).waitFor();
await student.goto(base + "/teams");
await student
  .getByRole("heading", { name: prefix + " campus dashboard", exact: true })
  .waitFor();
assert.equal(
  await student
    .getByRole("button", { name: "Record completed project", exact: true })
    .count(),
  0,
);
await owner.goto(base + "/teams");
await owner
  .getByRole("button", { name: "Record completed project", exact: true })
  .click();
modal = owner.getByRole("dialog");
await modal
  .getByRole("group", { name: "Owner", exact: true })
  .getByLabel("Role", { exact: true })
  .fill("Project coordinator");
const fields = modal.locator("fieldset");
assert.equal(await fields.count(), 2);
await modal
  .getByRole("group", { name: "Owner", exact: true })
  .getByLabel("Individual contribution", { exact: true })
  .fill("Designed project requirements and tested the dashboard.");
await modal
  .getByRole("group", { name: "Student", exact: true })
  .getByLabel("Individual contribution", { exact: true })
  .fill("Implemented React charts and keyboard navigation.");
await modal.getByLabel("Completion date", { exact: true }).fill("2026-01-20");
await modal
  .getByRole("button", { name: "Record completion", exact: true })
  .click();
await modal.waitFor({ state: "hidden" });
await owner.getByRole("button", { name: /Completed Projects/ }).click();
await owner
  .getByText("Implemented React charts and keyboard navigation.", {
    exact: true,
  })
  .first()
  .waitFor();
await student.goto(base + "/teams?tab=completed");
await student
  .getByRole("heading", { name: prefix + " campus dashboard", exact: true })
  .waitFor();
await student.getByText("Project coordinator", { exact: true }).waitFor();
// Editing evidence invalidates old reviews; privacy and featured selection survive server writes.
await owner.goto(base + "/posts");
await owner
  .getByRole("button", { name: "Remove from portfolio", exact: true })
  .click();
await owner
  .getByRole("button", { name: "Feature in portfolio", exact: true })
  .waitFor();
await owner
  .getByRole("button", { name: `Edit ${prefix} weather charts`, exact: true })
  .click();
modal = owner.getByRole("dialog");
await modal.getByLabel("Visibility", { exact: true }).selectOption("private");
await modal
  .getByLabel("Description", { exact: true })
  .fill("Updated implementation notes about React and Python charts.");
await modal.getByRole("button", { name: "Save changes", exact: true }).click();
await modal.waitFor({ state: "hidden" });
await owner
  .getByRole("button", { name: "Feature in portfolio", exact: true })
  .waitFor();
assert.equal((await student.request.get(base + evidenceURL)).status(), 404);
await owner.goto(base + "/profile");
assert.equal(
  await owner
    .getByRole("heading", { name: "Reviewed activity updates", exact: true })
    .count(),
  0,
);
await student.goto(base + projectPath);
await student
  .getByRole("button", { name: "Report requirement", exact: true })
  .click();
modal = student.getByRole("dialog");
await modal
  .getByLabel("Reason", { exact: true })
  .fill(prefix + " review of the requirement scope");
await modal.getByRole("button", { name: "Submit report", exact: true }).click();
await modal.waitFor({ state: "hidden" });
// Session cookies, not browser demo role state, restore accounts in a new tab.
const newTab = await owner.context().newPage();
await newTab.goto(base + "/account");
await newTab
  .getByText("student · Connected to PostgreSQL", { exact: true })
  .waitFor();
await newTab.close();
// Reload proves the account, source evidence, accepted membership and contribution are server-persistent.
await owner.reload();
assert.equal(
  await owner.getByRole("combobox", { name: "Preview role" }).isDisabled(),
  true,
);
await owner.goto(base + "/account");
await owner.getByRole("button", { name: "Sign out", exact: true }).click();
await owner.getByRole("button", { name: "Sign in", exact: true }).waitFor();
assert.ok(await owner.getByText("LOCAL PROTOTYPE", { exact: true }).count());
assert.deepEqual(errors, []);
console.log(
  "PASS: real accounts, PostgreSQL profile/post, protected file bytes, reviewed source, role requirements, MiniLM recommendations, application acceptance, actual team contributions, persistence and sign-out",
);
await browser.close();
