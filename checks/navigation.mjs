import { baseURL as testBase } from "./config.mjs";
import assert from "node:assert/strict";
import { chromium } from "playwright";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const base = testBase;
await page.goto(base);
await page.locator("h1").waitFor();
const main = page.getByRole("navigation", {
  name: "Main navigation",
  exact: true,
});
assert.deepEqual(await main.getByRole("link").allTextContents(), [
  "Home",
  "Discover",
  "Teams1",
  "Activity",
  "Profile",
]);
assert.equal(
  await page.evaluate(() =>
    getComputedStyle(document.documentElement)
      .getPropertyValue("--green")
      .trim(),
  ),
  "#276549",
);
await main.getByRole("link", { name: "Discover", exact: true }).click();
const discover = page.getByRole("navigation", {
  name: "Discover sections",
  exact: true,
});
await discover
  .getByRole("link", { name: "Explore Projects", exact: true })
  .waitFor();
assert.equal(await discover.getByRole("link").count(), 4);
await page.getByLabel("Search projects", { exact: true }).fill("energy");
await page
  .getByLabel("Category", { exact: true })
  .selectOption("Sustainability");
await page.waitForURL("**category=Sustainability");
await page
  .getByRole("link", { name: "Campus energy monitor", exact: true })
  .click();
await page.locator(".back-link").click();
assert.equal(
  await page.getByLabel("Search projects", { exact: true }).inputValue(),
  "energy",
);
assert.equal(
  await page.getByLabel("Category", { exact: true }).inputValue(),
  "Sustainability",
);
await page.reload();
assert.equal(
  await page.getByLabel("Search projects", { exact: true }).inputValue(),
  "energy",
);
await page.getByRole("button", { name: "Reset filters", exact: true }).click();
await page.waitForURL("**/projects");
await page.waitForFunction(
  () =>
    document.querySelector("select[aria-label=Category]")?.value ===
    "All categories",
);
assert.equal(
  await page.getByLabel("Category", { exact: true }).inputValue(),
  "All categories",
);
await discover
  .getByRole("link", { name: "Find Teammates", exact: true })
  .click();
await page.getByLabel("Search teammates").fill("Zoya");
await page.getByRole("link", { name: "Zoya Ahmed", exact: true }).click();
await page.locator(".back-link").click();
assert.equal(await page.getByLabel("Search teammates").inputValue(), "Zoya");
await main.getByRole("link", { name: /Teams/ }).click();
const teams = page.getByRole("navigation", {
  name: "Teams sections",
  exact: true,
});
await teams.getByRole("link", { name: "My Teams", exact: true }).waitFor();
for (const label of [
  "My Teams",
  "Project Recruitment",
  "Applications & Invitations",
])
  assert.equal(
    await teams.getByRole("link", { name: new RegExp(label) }).count(),
    1,
  );
await page
  .getByRole("button", { name: "Completed Projects", exact: true })
  .click();
await page.reload();
await page
  .getByRole("button", { name: "Completed Projects", exact: true })
  .waitFor();
assert.match(
  await page.locator(".team-card").first().innerText(),
  /Campus event finder/,
);
await teams.getByRole("link", { name: /Applications & Invitations/ }).click();
await page.getByRole("button", { name: /Invitations/ }).click();
await page.reload();
assert.match(
  await page.locator(".application-card").first().innerText(),
  /Campus energy monitor/,
);
await main.getByRole("link", { name: "Activity", exact: true }).click();
await page
  .getByRole("navigation", { name: "Activity sections", exact: true })
  .getByRole("link", { name: "My Posts", exact: true })
  .click();
await page.getByRole("heading", { name: "My Posts", exact: true }).waitFor();
await main.getByRole("link", { name: "Profile", exact: true }).click();
await page
  .getByRole("navigation", { name: "Profile sections", exact: true })
  .getByRole("link", { name: "My Portfolio", exact: true })
  .click();
await page
  .getByRole("heading", { name: "My Portfolio", exact: true })
  .waitFor();
await page.getByLabel("Preview role").selectOption("faculty");
await page
  .getByRole("heading", { name: "Project Requirements", exact: true })
  .waitFor();
assert.deepEqual(await main.getByRole("link").allTextContents(), [
  "Projects",
  "Applicants",
  "Skill Gaps",
  "Workshops",
]);
await page
  .getByRole("navigation", { name: "Projects sections", exact: true })
  .getByRole("link", { name: "Project Teams" })
  .click();
await main.getByRole("link", { name: "Workshops", exact: true }).click();
await page.reload();
await page
  .getByRole("button", { name: "Publish workshop", exact: true })
  .waitFor();
await page.getByLabel("Preview role").selectOption("admin");
await page
  .getByRole("heading", { name: "User Management", exact: true })
  .waitFor();
assert.equal(await main.getByRole("link").count(), 3);
await page.getByLabel("Preview role").selectOption("student");
await page.locator(".dashboard-heading").waitFor();
for (const width of [360, 390, 768, 1440]) {
  await page.setViewportSize({ width, height: 844 });
  for (const route of [
    "/",
    "/projects",
    "/teammates",
    "/teams",
    "/recruitment",
    "/applications",
    "/student-posts",
    "/posts",
    "/profile",
    "/portfolio",
    "/skills",
    "/workshops",
  ]) {
    await page.goto(base + route);
    await page.locator("h1").first().waitFor();
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
      `Overflow ${width} ${route}`,
    );
  }
}
await page.setViewportSize({ width: 390, height: 844 });
await page.goto(base);
const bottom = page.getByRole("navigation", {
  name: "Mobile main navigation",
  exact: true,
});
await bottom.waitFor();
assert.equal(await bottom.getByRole("link").count(), 5);
await bottom.getByRole("link", { name: "Discover", exact: true }).click();
await page
  .getByRole("heading", { name: "Explore Projects", exact: true })
  .waitFor();
await page.getByRole("button", { name: "Open navigation" }).click();
await page.getByRole("dialog", { name: "Workspace navigation" }).waitFor();
await page.locator(".sidebar-profile").focus();
await page.keyboard.press("Tab");
assert.equal(
  await page
    .getByRole("button", { name: "Close navigation" })
    .evaluate((e) => e === document.activeElement),
  true,
);
await page.keyboard.press("Escape");
assert.equal(await page.locator(".sidebar").getAttribute("inert"), "");
await bottom.getByRole("link", { name: "Activity", exact: true }).click();
await page
  .getByRole("heading", { name: "Student Posts", exact: true })
  .waitFor();
await page
  .locator("#main-content")
  .getByRole("button", { name: "Create Post", exact: true })
  .click();
await page.getByRole("dialog").waitFor();
await page.keyboard.press("Escape");
assert.equal(await page.locator(".modal").count(), 0);
await page.goto(base);
await page.screenshot({ path: "checks/ux-home-mobile.png", fullPage: true });
await page.setViewportSize({ width: 1440, height: 1000 });
await page.screenshot({ path: "checks/ux-home-desktop.png", fullPage: true });
console.log(
  JSON.stringify(
    {
      status: "passed",
      checks: [
        "5 student sections and all secondary pages",
        "unchanged green accent",
        "search/filter restoration and reset",
        "teammate return context",
        "completed/applications tabs survive refresh",
        "4 faculty sections and role persistence",
        "admin separation",
        "48 route/viewport combinations without overflow",
        "5 mobile destinations",
        "menu focus trap and Escape",
        "post dialog keyboard access",
      ],
      errors,
    },
    null,
    2,
  ),
);
await browser.close();
assert.equal(errors.length, 0);
