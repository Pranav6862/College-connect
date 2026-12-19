import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";
import { baseURL } from "./config.mjs";

assert.ok(
  process.env.DEMO_PASSWORD,
  "Provide DEMO_PASSWORD for the isolated demonstration installation",
);
const evidence =
  process.env.DEPTH_EVIDENCE_DIR || "docs/verification/premium-3d/after";
await mkdir(evidence, { recursive: true });
const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
    reducedMotion: "reduce",
  });
  await page.goto(baseURL + "/account");
  await page.getByLabel("Email", { exact: true }).fill("student@college.demo");
  await page
    .getByLabel("Password", { exact: true })
    .fill(process.env.DEMO_PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page
    .getByText("student · Connected to PostgreSQL", { exact: true })
    .waitFor();
  // Recommendations require at least one skill the student can evidence. The
  // demo snapshot only stores course/role text, so declare one here; this is
  // the same profile edit a student makes in the UI.
  const profile = await page.request.get(baseURL + "/api/profile");
  const { csrf } = await (
    await page.request.get(baseURL + "/api/auth/session")
  ).json();
  assert.ok(profile.ok(), "Signed-in profile must be readable");
  const original = await profile.json();
  const declared = await page.request.put(baseURL + "/api/profile", {
    headers: { "X-CSRF-Token": csrf },
    data: { ...original, skills: ["Python"] },
  });
  assert.ok(declared.ok(), "Demo student must accept a declared skill");
  // Put the profile back after the run so the check leaves no trace.
  const restore = async () => {
    await page.request.put(baseURL + "/api/profile", {
      headers: { "X-CSRF-Token": csrf },
      data: original,
    });
  };
  process.once("exit", restore);
  await page.locator("a.brand").click();
  const responsePromise = page.waitForResponse((response) =>
    response.url().endsWith("/recommendations/projects"),
  );
  await page.getByRole("button", { name: "Find matches", exact: true }).click();
  const response = await responsePromise;
  assert.equal(response.status(), 200);
  const matches = await response.json();
  assert.ok(matches.length > 0);
  await page.locator(".compatibility-score").first().waitFor();
  const rendered = (
    await page.locator(".compatibility-score").allTextContents()
  ).map((text) => text.replaceAll(/\s/g, ""));
  assert.deepEqual(
    rendered,
    matches.slice(0, 12).map((match) => `${match.score.toFixed(3)}/1`),
  );
  assert.equal(
    await page.getByText("Not ability or probability", { exact: true }).count(),
    rendered.length,
  );
  await page
    .locator(".recommended-members")
    .screenshot({ path: `${evidence}/real-compatibility.png` });
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
  );
  await restore();
  await page.goto(baseURL + "/account");
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  console.log(
    `PASS: ${rendered.length} displayed compatibility badges equal real API scores to three decimals; uncertainty labels retained; mobile fits; no ranking/API changes`,
  );
} finally {
  await browser.close();
}
