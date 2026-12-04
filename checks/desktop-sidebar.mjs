import { baseURL as testBase } from "./config.mjs";
import assert from "node:assert/strict";
import { chromium } from "playwright";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.goto(testBase);
const sidebar = page.locator(".sidebar");
await page.getByRole("button", { name: "Hide sidebar", exact: true }).waitFor();
assert.equal(await sidebar.isVisible(), true);
for (let i = 0; i < 5; i++) {
  await page.getByRole("button", { name: "Hide sidebar", exact: true }).click();
  await page
    .getByRole("button", { name: "Show sidebar", exact: true })
    .waitFor();
  assert.equal(await sidebar.isVisible(), false);
  assert.equal(
    await page
      .locator(".app-body")
      .evaluate((e) => e.getBoundingClientRect().left),
    0,
  );
  assert.equal(await page.locator(".mobile-bottom-nav").count(), 0);
  await page.getByRole("button", { name: "Show sidebar", exact: true }).click();
  await page
    .getByRole("button", { name: "Hide sidebar", exact: true })
    .waitFor();
  assert.equal(await sidebar.isVisible(), true);
}
await page.getByRole("button", { name: "Hide sidebar", exact: true }).click();
await page.reload();
await page.getByRole("button", { name: "Show sidebar", exact: true }).waitFor();
assert.equal(await sidebar.isVisible(), false);
await page.setViewportSize({ width: 390, height: 844 });
await page.getByRole("button", { name: "Open navigation" }).click();
await page.getByRole("dialog", { name: "Workspace navigation" }).waitFor();
assert.equal(await sidebar.isVisible(), true);
assert.equal(await page.locator(".mobile-bottom-nav").count(), 0);
await page.keyboard.press("Escape");
await page.locator(".mobile-bottom-nav").waitFor();
await page.setViewportSize({ width: 1440, height: 900 });
await page.getByRole("button", { name: "Show sidebar", exact: true }).waitFor();
assert.equal(await sidebar.isVisible(), false);
await page.getByRole("button", { name: "Show sidebar", exact: true }).focus();
await page.keyboard.press("Enter");
await page.getByRole("button", { name: "Hide sidebar", exact: true }).waitFor();
await page
  .getByRole("navigation", { name: "Main navigation", exact: true })
  .getByRole("link", { name: "Discover", exact: true })
  .click();
await page
  .getByRole("heading", { name: "Explore Projects", exact: true })
  .waitFor();
assert.equal(await sidebar.isVisible(), true);
console.log(
  JSON.stringify(
    {
      status: "passed",
      checks: [
        "five desktop hide/show cycles",
        "content fills released width",
        "no desktop bottom nav",
        "collapsed state survives refresh",
        "independent mobile drawer",
        "desktop preference restored after resize",
        "keyboard toggle and navigation",
      ],
      errors,
    },
    null,
    2,
  ),
);
await browser.close();
assert.equal(errors.length, 0);
