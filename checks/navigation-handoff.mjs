import { baseURL as testBase } from "./config.mjs";
import assert from "node:assert/strict";
import { chromium } from "playwright";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.goto(testBase);
const toggle = page.getByRole("button", { name: "Open navigation" });
const bottom = page.locator(".mobile-bottom-nav");
for (let i = 0; i < 8; i++) {
  await toggle.click();
  await page.getByRole("dialog", { name: "Workspace navigation" }).waitFor();
  assert.equal(await bottom.count(), 0);
  assert.equal(
    await page.evaluate(() => document.body.style.overflow),
    "hidden",
  );
  if (i % 2) await page.keyboard.press("Escape");
  else await page.getByRole("button", { name: "Close navigation" }).click();
  await bottom.waitFor();
  assert.equal(await page.evaluate(() => document.body.style.overflow), "");
}
await toggle.click();
await page
  .getByRole("navigation", { name: "Main navigation", exact: true })
  .getByRole("link", { name: "Home", exact: true })
  .click();
await bottom.waitFor();
await toggle.click();
await page
  .getByRole("dialog", { name: "Workspace navigation" })
  .getByRole("button", { name: "Create Post", exact: true })
  .click();
await page.getByRole("dialog", { name: "Create Post", exact: true }).waitFor();
assert.equal(await bottom.count(), 0);
assert.equal(await page.evaluate(() => document.body.style.overflow), "hidden");
await page.keyboard.press("Escape");
await bottom.waitFor();
assert.equal(await page.evaluate(() => document.body.style.overflow), "");
for (const width of [701, 700, 1440, 390, 1024, 699, 701, 390]) {
  if (await toggle.isVisible()) {
    await toggle.click();
  }
  await page.setViewportSize({ width, height: 844 });
  if (width > 700) {
    await page.waitForFunction(
      () =>
        !document.querySelector(".app-body").inert &&
        getComputedStyle(document.querySelector(".sidebar")).visibility ===
          "visible",
    );
    assert.equal(await bottom.count(), 0);
    assert.equal(await page.locator(".sidebar").getAttribute("role"), null);
    assert.equal(await page.evaluate(() => document.body.style.overflow), "");
    await page
      .getByRole("navigation", { name: "Main navigation", exact: true })
      .getByRole("link", { name: "Discover", exact: true })
      .click();
    await page
      .getByRole("heading", { name: "Explore Projects", exact: true })
      .waitFor();
  } else {
    await page.waitForFunction(
      () => !!document.querySelector(".mobile-bottom-nav"),
    );
    assert.equal(await page.locator(".sidebar").isVisible(), false);
  }
}
console.log(
  JSON.stringify(
    {
      status: "passed",
      checks: [
        "8 repeated open/close cycles",
        "bottom nav hidden while drawer open",
        "same-page navigation closes drawer",
        "drawer-to-dialog scroll lock",
        "700/701px and desktop breakpoint handoff",
        "persistent clickable desktop sidebar",
      ],
      errors,
    },
    null,
    2,
  ),
);
await browser.close();
assert.equal(errors.length, 0);
