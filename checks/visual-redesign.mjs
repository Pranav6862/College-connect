import assert from "node:assert/strict";
import { chromium } from "playwright";
import { baseURL } from "./config.mjs";

const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
  });
  await page.goto(baseURL);
  await page.getByRole("heading", { name: /Welcome back,/ }).waitFor();
  assert.equal(
    await page
      .locator(".sidebar")
      .evaluate((element) => getComputedStyle(element).backgroundColor),
    "rgb(25, 62, 48)",
  );
  assert.equal(await page.locator(".dashboard-hero").count(), 1);
  assert.ok(
    (await page
      .locator(".dashboard-hero h1")
      .evaluate((element) => parseFloat(getComputedStyle(element).fontSize))) >=
      36,
  );
  const shortcuts = page.getByRole("navigation", {
    name: "Workspace shortcuts",
    exact: true,
  });
  assert.equal(await shortcuts.getByRole("link").count(), 3);
  await shortcuts.getByRole("link", { name: /Skill Exchange/ }).click();
  await page
    .getByRole("heading", { name: "Skill Exchange", exact: true })
    .waitFor();
  await page.goto(baseURL + "/projects");
  await page.locator(".project-card").first().waitFor();
  assert.equal(
    await page.locator(".project-cover").count(),
    await page.locator(".project-card").count(),
  );
  assert.ok((await page.locator(".card-view").count()) > 0);
  assert.equal(
    await page.evaluate(() =>
      getComputedStyle(document.documentElement)
        .getPropertyValue("--green")
        .trim(),
    ),
    "#276549",
  );
  console.log(
    "PASS: served UI has the forest navigation, larger hero, working shortcut links, new project headers/actions, and preserved green accent",
  );
} finally {
  await browser.close();
}
