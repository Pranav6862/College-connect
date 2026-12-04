import { baseURL as testBase } from "./config.mjs";
import assert from "node:assert/strict";
import { chromium } from "playwright";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const base = testBase;
await page.goto(base);
await page
  .getByRole("combobox", { name: "Preview role" })
  .selectOption("faculty");
await page.getByRole("link", { name: "Skill Gaps", exact: true }).click();
await page.getByRole("heading", { name: "Skill Gaps", exact: true }).waitFor();
const python = page
  .locator("tbody tr")
  .filter({ has: page.getByRole("button", { name: "Python", exact: true }) });
assert.equal(await python.locator("td").nth(0).innerText(), "4");
assert.equal(await python.locator("td").nth(1).innerText(), "Suppressed");
assert.equal(await python.locator("td").nth(2).innerText(), "—");
await page.getByRole("button", { name: "NLP", exact: true }).click();
await page.getByRole("dialog").waitFor();
await page.getByRole("link", { name: /StudyBuddy/ }).waitFor();
await page
  .getByText("No student in this mock campus lists this skill.", {
    exact: false,
  })
  .waitFor();
await page.getByRole("button", { name: "Plan NLP workshop" }).click();
assert.equal(
  await page.getByLabel("Workshop title").inputValue(),
  "NLP: practical foundations",
);
assert.equal(await page.getByLabel("Skills covered").inputValue(), "NLP");
await page.getByLabel("Date", { exact: true }).fill("2026-11-10");
await page
  .getByRole("button", { name: "Publish workshop", exact: true })
  .click();
await page.getByRole("button", { name: "NLP", exact: true }).click();
await page.getByRole("link", { name: "NLP: practical foundations" }).waitFor();
await page.getByRole("button", { name: "Close", exact: true }).click();
await page.getByRole("textbox", { name: "Search skill gaps" }).fill("Python");
assert.equal(await page.locator("tbody tr").count(), 1);
await page.getByRole("textbox", { name: "Search skill gaps" }).fill("");
await page
  .getByRole("combobox", { name: "Filter skill gaps" })
  .selectOption("No students listed");
assert.ok((await page.locator("tbody tr").count()) > 0);
await page
  .getByRole("combobox", { name: "Filter skill gaps" })
  .selectOption("All requested skills");
// Updating self-declared skills changes supply; mentions in posts alone do not.
await page.goto(base + "/profile");
await page.getByRole("button", { name: "Edit profile" }).click();
await page
  .getByLabel("Skills (comma separated)")
  .fill("React, JavaScript, CSS, NLP");
await page.getByRole("button", { name: "Save profile" }).click();
await page.goto(base + "/faculty/skill-gaps");
const nlp = page
  .locator("tbody tr")
  .filter({ has: page.getByRole("button", { name: "NLP", exact: true }) });
assert.equal(await nlp.locator("td").nth(1).innerText(), "Suppressed");
for (const width of [390, 768, 1440]) {
  await page.setViewportSize({ width, height: 900 });
  await page.goto(base + "/faculty/skill-gaps");
  await page
    .getByRole("heading", { name: "Skill Gaps", exact: true })
    .waitFor();
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
  );
}
console.log(
  JSON.stringify(
    {
      status: "passed",
      checks: [
        "faculty navigation",
        "Python demand 4 with privacy-suppressed supply",
        "NLP no-students source drilldown",
        "prefilled workshop and related workshop link",
        "search and shortage filters",
        "profile changes preserve small-group suppression",
        "mobile tablet desktop without page overflow",
      ],
      errors,
    },
    null,
    2,
  ),
);
await browser.close();
assert.equal(errors.length, 0);
