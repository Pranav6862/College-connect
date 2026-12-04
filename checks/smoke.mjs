import { baseURL as testBase } from "./config.mjs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
import { chromium } from "playwright";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.goto(testBase);
await page.screenshot({
  path: join(here, "dashboard.png"),
  fullPage: true,
});
for (const path of [
  "/projects",
  "/projects/1",
  "/teammates",
  "/people/3",
  "/posts",
  "/profile",
  "/teams",
  "/applications",
  "/portfolio",
  "/skills",
  "/faculty",
  "/faculty/applicants",
  "/admin",
  "/admin/projects",
  "/admin/reports",
  "/workshops",
  "/welcome",
]) {
  await page.goto(testBase + path);
  await page.locator("h1").first().waitFor();
}
await page.goto(testBase + "/posts");
await page
  .getByRole("button", { name: "Create Post", exact: true })
  .last()
  .click();
await page.getByLabel("Title", { exact: true }).fill("Smoke test experiment");
await page
  .getByLabel("Description", { exact: true })
  .fill("A small React experiment");
await page.getByLabel("Skills & technologies").fill("React, CSS");
await page.getByLabel("Date", { exact: true }).fill("2026-10-24");
await page.getByRole("button", { name: "Publish post" }).click();
await page.getByRole("heading", { name: "Smoke test experiment" }).waitFor();
await page.reload();
await page.getByRole("heading", { name: "Smoke test experiment" }).waitFor();
await page.goto(testBase + "/projects");
await page.getByRole("textbox", { name: "Search projects" }).fill("energy");
if ((await page.locator(".project-card").count()) !== 1)
  throw new Error("Search failed");
await page.goto(testBase + "/projects/1");
await page.getByRole("button", { name: "Apply to project" }).click();
await page
  .getByLabel("Why are you interested?")
  .fill("Interested in sustainability and frontend work.");
await page.getByRole("button", { name: "Send application" }).click();
await page.getByRole("button", { name: "Application sent" }).waitFor();
await page.goto(testBase + "/profile");
await page.getByRole("button", { name: "Edit profile" }).click();
await page.getByLabel("Full name").fill("Alex Test");
await page.getByRole("button", { name: "Save profile" }).click();
await page.getByRole("heading", { name: "Alex Test" }).waitFor();
await page.setViewportSize({ width: 390, height: 844 });
await page.goto(testBase);
await page.screenshot({ path: join(here, "mobile.png"), fullPage: true });
await page.getByRole("button", { name: "Open navigation" }).click();
await page
  .getByRole("combobox", { name: "Preview role" })
  .selectOption("student");
await page
  .getByRole("navigation", { name: "Mobile main navigation", exact: true })
  .getByRole("link", { name: "Discover", exact: true })
  .click();
if (
  await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)
)
  throw new Error("Mobile overflow");
console.log(
  JSON.stringify(
    {
      status: "passed",
      routes: 18,
      interactions: [
        "post create + persistence",
        "project search",
        "application submission",
        "profile edit",
        "mobile navigation",
      ],
      errors,
    },
    null,
    2,
  ),
);
await browser.close();
if (errors.length) process.exit(1);
