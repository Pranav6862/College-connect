import { baseURL as testBase } from "./config.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const b = await chromium.launch();
const p = await b.newPage();
await p.goto(testBase + "/faculty/skill-gaps");
await p.getByRole("button", { name: "Python", exact: true }).click();
const dialog = p.getByRole("dialog");
await dialog
  .getByRole("heading", { name: "Student representation (aggregate)" })
  .waitFor();
assert.match(await dialog.innerText(), /suppressed/);
assert.equal(await dialog.locator('a[href^="/people"]').count(), 0);
assert.equal(await dialog.locator('a[href="/profile"]').count(), 0);
await p.getByRole("button", { name: "Close", exact: true }).click();
await p.getByRole("button", { name: "NLP", exact: true }).click();
await dialog
  .getByText("No student in this mock campus lists this skill.", {
    exact: false,
  })
  .waitFor();
await p.getByRole("button", { name: "Close", exact: true }).click();
const downloading = p.waitForEvent("download");
await p.getByRole("button", { name: "Export CSV", exact: true }).click();
const download = await downloading;
const csv = await readFile(await download.path(), "utf8");
assert.match(csv, /"Python","4","Suppressed","Suppressed"/);
await b.close();
console.log(
  "PASS: aggregate-only report, small-cell suppression, privacy-preserving CSV and no student drilldown",
);
