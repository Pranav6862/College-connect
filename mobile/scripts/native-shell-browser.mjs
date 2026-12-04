import assert from "node:assert/strict";
import { chromium } from "playwright";
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => { window.CapacitorCustomPlatform = { name: "android" }; });
  await page.goto((process.env.BASE_URL || "http://localhost:8081") + "/");
  await page.locator(".native-signin").waitFor();
  assert.equal(await page.locator(".project-card").count(), 0);
  assert.equal(await page.locator(".sidebar").count(), 0);
  assert.equal(await page.evaluate(() => localStorage.getItem("college-connect-v1")), null);
  await page.getByLabel("Email", { exact: true }).fill("test@example.test");
  await page.getByLabel("Password", { exact: true }).fill("InvalidPassword!2026");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByRole("alert").filter({ hasText: "Mobile server is not configured" }).waitFor();
  assert.equal(await page.getByRole("button", { name: "Sign in", exact: true }).isEnabled(), true);
  assert.deepEqual(errors, []);
  await page.screenshot({ path: "mobile/reports/native-shell-simulated.png", fullPage: true });
  console.log("PASS: simulated native platform shows only account UI (no demo records/storage); missing API config gives recoverable error. Chromium simulation, NOT an Android/device test.");
} finally { await browser.close(); }
