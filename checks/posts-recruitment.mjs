import { baseURL as testBase } from "./config.mjs";
import { chromium } from "playwright";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const base = testBase;
await page.goto(base + "/student-posts");
await page
  .getByRole("heading", { name: "Student Posts", exact: true })
  .waitFor();
await page
  .getByRole("textbox", { name: "Search student posts" })
  .fill("occupancy");
if ((await page.locator(".campus-post").count()) !== 1)
  throw Error("Post search failed");
await page.getByRole("textbox", { name: "Search student posts" }).fill("");
await page
  .getByRole("button", { name: "Create Post", exact: true })
  .last()
  .click();
await page.getByLabel("Title", { exact: true }).fill("Learning React state");
await page
  .getByLabel("Category", { exact: true })
  .selectOption("Learning update");
await page
  .getByLabel("Description", { exact: true })
  .fill("Built a simple timer while learning component state.");
await page.getByLabel("Skills & technologies").fill("React, State management");
await page.getByLabel("Date", { exact: true }).fill("2026-10-24");
await page.getByRole("button", { name: "Publish post" }).click();
await page
  .getByRole("heading", { name: "Learning React state", exact: true })
  .waitFor();
await page.goto(base + "/profile");
await page
  .locator(".activity-profile")
  .getByText("Learning React state", { exact: true })
  .waitFor();
const selfSkills = await page.locator(".detail-grid .tags").first().innerText();
if (selfSkills.includes("State management"))
  throw Error("Activity incorrectly changed self-declared expertise");
await page.goto(base + "/recruitment");
await page
  .getByRole("button", { name: "Post a Project Requirement", exact: true })
  .first()
  .click();
await page.getByLabel("Project title").fill("Energy sensor prototype");
await page
  .getByLabel("Category", { exact: true })
  .selectOption("Sustainability");
await page
  .getByLabel("Project objective")
  .fill("Build an energy sensor and accessible campus dashboard.");
await page.getByLabel("Required skills").fill("Python, IoT, React");
await page.getByLabel("Open roles").fill("IoT developer, Frontend developer");
await page.getByLabel("Total team size").fill("4");
await page.getByLabel("Weekly availability").fill("4–6 hours / week");
await page.getByRole("button", { name: "Publish requirement" }).click();
await page
  .getByRole("heading", { name: "Recommended Members", exact: true })
  .waitFor();
await page
  .locator(".member-recommendation")
  .filter({ hasText: "Rohan Das" })
  .getByRole("button", { name: "Invite to this project" })
  .click();
if (!(await page.getByLabel("Project", { exact: true }).inputValue()))
  throw Error("Project not preselected");
await page
  .getByLabel("Message", { exact: true })
  .fill("Would you like to help build our sensor prototype?");
await page
  .getByRole("button", { name: "Send invitation", exact: true })
  .click();
await page
  .locator(".member-recommendation")
  .filter({ hasText: "Rohan Das" })
  .getByRole("button", { name: "Invitation saved" })
  .waitFor();
await page.goto(base + "/recruitment");
await page.getByRole("button", { name: "Sent Invitations" }).click();
await page.getByRole("heading", { name: "Rohan Das", exact: true }).waitFor();
await page.reload();
await page.getByRole("button", { name: "Sent Invitations" }).click();
await page.getByRole("heading", { name: "Rohan Das", exact: true }).waitFor();
await page.getByRole("button", { name: "Withdraw", exact: true }).click();
await page.getByText("Withdrawn", { exact: true }).waitFor();
for (const width of [390, 768, 1440]) {
  await page.setViewportSize({ width, height: 900 });
  for (const route of [
    "/student-posts",
    "/recruitment",
    "/projects/1",
    "/people/2",
    "/profile",
    "/",
  ]) {
    await page.goto(base + route);
    await page.locator("h1").first().waitFor();
    if (
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      )
    )
      throw Error(`Overflow ${route} at ${width}`);
  }
}
await page.setViewportSize({ width: 1440, height: 1000 });
await page.goto(base + "/student-posts");
await page.screenshot({ path: "checks/student-posts.png", fullPage: true });
await page.goto(base + "/projects/1#recommended-members");
await page.screenshot({
  path: "checks/recommended-members.png",
  fullPage: true,
});
console.log(
  JSON.stringify(
    {
      status: "passed",
      checks: [
        "student post search",
        "publish visible in community",
        "activity profile update without expertise inference",
        "student requirement publication",
        "recommended member evidence",
        "contextual invitation + persistence + withdrawal",
        "six routes at mobile/tablet/desktop widths",
      ],
      errors,
    },
    null,
    2,
  ),
);
await browser.close();
if (errors.length) process.exit(1);
