import { baseURL as testBase } from "./config.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch();
const page = await browser.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.goto(testBase + "/projects/1");
await page.getByRole("link", { name: "Your Skill Gaps" }).click();
await page.getByRole("heading", { name: "Your Skill Gaps" }).waitFor();
await page.getByText("Self-declared", { exact: true }).waitFor();
await page.getByLabel("Project role").selectOption("IoT developer");
await page.getByText("Python", { exact: true }).first().waitFor();
await page.getByText("Dev Patel", { exact: true }).waitFor();
await page.getByRole("link", { name: /Intro to practical/ }).waitFor();
await page.reload();
assert.equal(
  await page.getByLabel("Project role").inputValue(),
  "IoT developer",
);
await page.setViewportSize({ width: 390, height: 844 });
assert.equal(
  await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
  false,
);
await browser.close();
assert.equal(errors.length, 0);
console.log(
  "PASS: role-specific gaps, declared skills, partners, workshop links, refresh and mobile",
);
