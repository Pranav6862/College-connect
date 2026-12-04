import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";
import { baseURL } from "./config.mjs";

const browser = await chromium.launch();
const errors = [];
const warnings = [];
const evidence = process.env.UI_EVIDENCE_DIR || ".cache/ui-refresh/screenshots";
await mkdir(evidence, { recursive: true });
try {
  // Anonymous contexts exercise the clearly labeled local preview only. No
  // campus records are created or modified by this visual/keyboard suite.
  for (const width of [1440, 768, 390]) {
    const context = await browser.newContext({
      viewport: { width, height: 1000 },
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") warnings.push(message.text());
    });
    for (const path of [
      "/",
      "/projects",
      "/projects/1",
      "/teammates",
      "/people/3",
      "/profile",
      "/skills",
      "/applications",
      "/teams",
      "/workshops",
      "/faculty",
      "/faculty/applicants",
      "/faculty/skill-gaps",
      "/admin",
      "/admin/reports",
    ]) {
      await page.goto(baseURL + path);
      await page.locator("h1").first().waitFor();
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
        false,
        `${path} overflows at ${width}`,
      );
      const capture =
        (width === 1440 &&
          ["/", "/projects", "/profile", "/faculty", "/admin"].includes(
            path,
          )) ||
        (width === 390 &&
          ["/", "/projects", "/skills", "/admin"].includes(path));
      if (capture)
        await page.screenshot({
          path: `${evidence}/${path === "/" ? "dashboard" : path.slice(1)}-${width}.png`,
          fullPage: true,
        });
    }
    await context.close();
  }
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
  });
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(baseURL);
  await page
    .getByRole("button", { name: "Notifications", exact: true })
    .click();
  await page
    .getByRole("region", { name: "Notifications", exact: true })
    .waitFor();
  await page.keyboard.press("Escape");
  assert.equal(
    await page
      .getByRole("button", { name: "Notifications", exact: true })
      .getAttribute("aria-expanded"),
    "false",
  );
  assert.equal(
    await page.evaluate(() =>
      document.activeElement.getAttribute("aria-label"),
    ),
    "Notifications",
  );
  await page
    .getByRole("button", { name: "Notifications", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Mark all read", exact: true })
    .click();
  assert.equal(await page.locator(".notification-button > i").count(), 0);
  await page.locator("h1").click();
  assert.equal(
    await page
      .getByRole("region", { name: "Notifications", exact: true })
      .count(),
    0,
  );

  await page
    .getByRole("button", { name: "Create Post", exact: true })
    .last()
    .click();
  const dialog = page.getByRole("dialog");
  assert.equal(
    await page.locator(".app-shell").evaluate((element) => element.inert),
    true,
  );
  await dialog.getByLabel("Title", { exact: true }).fill("   ");
  await dialog
    .getByLabel("Description", { exact: true })
    .fill("A keyboard validation test.");
  await dialog
    .getByLabel("Skills & technologies (comma separated)", { exact: true })
    .fill("React");
  await dialog.getByLabel("Date", { exact: true }).fill("2026-11-04");
  await dialog
    .getByRole("button", { name: "Publish post", exact: true })
    .click();
  await dialog.getByRole("alert").filter({ hasText: "Spaces alone" }).waitFor();
  assert.equal(
    await dialog
      .getByLabel("Title", { exact: true })
      .evaluate((element) => element === document.activeElement),
    true,
  );
  await dialog
    .getByRole("button", { name: "Publish post", exact: true })
    .focus();
  await page.keyboard.press("Tab");
  assert.equal(
    await dialog
      .getByRole("button", { name: "Close dialog", exact: true })
      .evaluate((element) => element === document.activeElement),
    true,
  );
  await page.keyboard.press("Shift+Tab");
  assert.equal(
    await dialog
      .getByRole("button", { name: "Publish post", exact: true })
      .evaluate((element) => element === document.activeElement),
    true,
  );
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  assert.equal(
    await page.locator(".app-shell").evaluate((element) => element.inert),
    false,
  );

  await page.goto(baseURL + "/projects");
  await page.getByLabel("Search projects", { exact: true }).fill("  energy  ");
  assert.equal(await page.locator(".project-card").count(), 1);
  await page
    .getByLabel("Search projects", { exact: true })
    .fill("no-match-ui-regression");
  await page
    .getByRole("button", { name: "Clear search & filters", exact: true })
    .click();
  await page.waitForFunction(
    () => document.querySelectorAll(".project-card").length > 1,
  );
  await page
    .getByLabel("Sort projects", { exact: true })
    .selectOption("Title A–Z");
  const titles = await page
    .locator(".project-card .card-title")
    .allTextContents();
  assert.deepEqual(
    titles,
    [...titles].sort((a, b) => a.localeCompare(b)),
  );

  await page.goto(baseURL + "/admin");
  const role = page.getByLabel("Role for Ananya Sharma", { exact: true });
  await role.selectOption("faculty");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Cancel", exact: true })
    .click();
  assert.equal(await role.inputValue(), "student");
  await role.selectOption("faculty");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Confirm role change", exact: true })
    .click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  assert.equal(await role.inputValue(), "faculty");
  await page
    .getByLabel("Search users", { exact: true })
    .fill("not-a-campus-user");
  await page.getByText("No matching users", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Clear search", exact: true }).click();
  assert.ok((await page.locator("tbody tr").count()) > 1);
  // A real empty notification collection, not merely already-read messages.
  await page.evaluate(() => {
    const key = "college-connect-v1";
    const saved = JSON.parse(localStorage.getItem(key));
    saved.notifications = [];
    localStorage.setItem(key, JSON.stringify(saved));
  });
  await page.reload();
  await page
    .getByRole("button", { name: "Notifications", exact: true })
    .click();
  await page.getByText("You’re all caught up", { exact: true }).waitFor();
  assert.deepEqual(errors, []);
  // Anonymous session discovery intentionally returns 401, so distinguish it
  // from real JavaScript/runtime errors; browser HTTP resource logs are not JS exceptions.
  assert.deepEqual(
    warnings.filter((message) => !message.includes("401 (Unauthorized)")),
    [],
  );
  console.log(
    "PASS: 45 route/width combinations, nine screenshots, no page overflow, notification read/dismiss/empty states, dialog keyboard trap/inert background, whitespace validation, search/reset/sort and admin role cancel/confirm",
  );
} finally {
  await browser.close();
}
