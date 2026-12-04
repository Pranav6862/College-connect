import { baseURL as testBase } from "./config.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch();
const p = await b.newPage();
await p.goto(testBase + "/teams");
await p.getByRole("button", { name: "Record completed project" }).click();
const fields = p.locator("fieldset");
for (let i = 0; i < (await fields.count()); i++) {
  await fields
    .nth(i)
    .getByLabel("Role", { exact: true })
    .fill(i === 0 ? "Frontend developer" : "Collaborator");
  await fields
    .nth(i)
    .getByLabel("Individual contribution")
    .fill(
      i === 0
        ? "Implemented accessible library search."
        : "Reviewed and tested the library prototype.",
    );
}
await p.getByRole("button", { name: "Record completion", exact: true }).click();
await p
  .getByRole("button", { name: "Completed Projects", exact: true })
  .click();
await p
  .getByText("Implemented accessible library search.", { exact: true })
  .first()
  .waitFor();
await p.reload();
await p
  .getByText("Implemented accessible library search.", { exact: true })
  .first()
  .waitFor();
await p.goto(testBase + "/profile");
await p
  .getByRole("heading", { name: "Recorded project participation" })
  .waitFor();
await b.close();
console.log(
  "PASS: explicit member contributions, completion transition, persistence and profile record",
);
