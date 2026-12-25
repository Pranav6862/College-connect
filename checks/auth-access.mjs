import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { baseURL } from "./config.mjs";
assert.equal(
  process.env.AUTH_TEST_ISOLATED,
  "true",
  "Run signup tests ONLY against an isolated test database/upload folder; set AUTH_TEST_ISOLATED=true after configuring it",
);
const browser = await chromium.launch();
const evidence = "docs/verification/auth-refresh";
await mkdir(evidence, { recursive: true });
const results = [];
const errors = [];
const password = "AuthFlowTest!2026";
const email = `auth-flow-${Date.now()}@example.test`;
async function fresh(options = {}) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    reducedMotion: "reduce",
    ...options,
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  return { context, page };
}
async function open(page) {
  await page.goto(baseURL + "/account");
  await page.getByRole("button", { name: "Sign in", exact: true }).waitFor();
}
async function credentials(page, address = email, secret = password) {
  await page.getByLabel("Email", { exact: true }).fill(address);
  await page.getByLabel("Password", { exact: true }).fill(secret);
}
async function connected(page) {
  await page
    .getByText("student · Connected to PostgreSQL", { exact: true })
    .waitFor();
}
async function logout(page) {
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await page.getByRole("button", { name: "Sign in", exact: true }).waitFor();
}
try {
  const first = await fresh();
  const p = first.page;
  const writes = [];
  p.on("request", (request) => {
    if (/\/auth\/(login|register)$/.test(request.url()))
      writes.push(request.url());
  });
  await open(p);
  await p.getByRole("button", { name: "Sign in", exact: true }).click();
  await p.getByText("Enter a valid email address.", { exact: true }).waitFor();
  assert.equal(
    await p
      .locator("#account-email")
      .evaluate((element) => element === document.activeElement),
    true,
  );
  await credentials(p, email, "short");
  await p.getByRole("button", { name: "Sign in", exact: true }).click();
  assert.equal(
    await p.locator("#account-password").getAttribute("aria-invalid"),
    "true",
  );
  assert.equal(writes.length, 0);
  await p.getByRole("button", { name: "Show password", exact: true }).click();
  assert.equal(
    await p.locator("#account-password").getAttribute("type"),
    "text",
  );
  await p.getByRole("button", { name: "Create account", exact: true }).click();
  assert.equal(
    await p.getByLabel("Email", { exact: true }).inputValue(),
    email,
  );
  assert.equal(
    await p.getByLabel("Password", { exact: true }).inputValue(),
    "",
  );
  await p.getByLabel("Name", { exact: true }).fill(" ");
  await p.getByLabel("Password", { exact: true }).fill(password);
  await p.getByRole("button", { name: "Create account", exact: true }).click();
  await p
    .getByText("Enter your name (at least 2 characters).", { exact: true })
    .waitFor();
  assert.equal(writes.length, 0);
  await p.getByLabel("Name", { exact: true }).fill("Campus Auth Test");
  const registered = p.waitForResponse((response) =>
    response.url().endsWith("/auth/register"),
  );
  await p.getByRole("button", { name: "Create account", exact: true }).click();
  assert.equal((await registered).status(), 201);
  await connected(p);
  await p.screenshot({ path: `${evidence}/connected.png`, fullPage: true });
  await p.reload();
  await connected(p);
  await logout(p);
  results.push(
    "Real signup creates a student account, loads workspace, survives reload and signs out; inline validation blocks invalid requests and password visibility works",
  );

  await p.getByRole("button", { name: "Create account", exact: true }).click();
  await p.getByLabel("Name", { exact: true }).fill("Campus Auth Test");
  await credentials(p);
  await p.getByRole("button", { name: "Create account", exact: true }).click();
  await p
    .getByRole("alert")
    .filter({ hasText: "already has an account" })
    .waitFor();
  await p
    .getByRole("button", { name: "I have an account", exact: true })
    .click();
  await credentials(p, email, "WrongPassword!2026");
  await p.getByRole("button", { name: "Sign in", exact: true }).click();
  await p
    .getByRole("alert")
    .filter({ hasText: "Invalid email or password" })
    .waitFor();
  assert.equal(
    await p.getByRole("button", { name: "Sign in", exact: true }).isEnabled(),
    true,
  );
  assert.equal(
    await p.getByLabel("Email", { exact: true }).inputValue(),
    email,
  );
  await credentials(p);
  let loginRequests = 0;
  await p.route("**/api/auth/login", async (route) => {
    loginRequests++;
    await new Promise((resolve) => setTimeout(resolve, 500));
    await route.continue();
  });
  await p.getByRole("button", { name: "Sign in", exact: true }).click();
  await p.getByRole("button", { name: "Signing in…", exact: true }).waitFor();
  assert.equal(
    await p
      .getByRole("button", { name: "Signing in…", exact: true })
      .isDisabled(),
    true,
  );
  await p.locator("form").evaluate((form) => {
    form.requestSubmit();
    form.requestSubmit();
  });
  await connected(p);
  assert.equal(loginRequests, 1);
  await logout(p);
  await first.context.close();
  results.push(
    "Duplicate email / wrong password are explained; real sign-in recovers; visible loading and submission lock prevent duplicate login requests",
  );

  const partial = await fresh();
  let registrations = 0;
  let failProfile = true;
  partial.page.on("request", (request) => {
    if (request.url().endsWith("/auth/register")) registrations++;
  });
  await partial.page.route("**/api/profile", (route) =>
    failProfile
      ? route.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({
            detail: "Temporarily unavailable (injected test)",
          }),
        })
      : route.continue(),
  );
  await open(partial.page);
  await partial.page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await partial.page.getByLabel("Name", { exact: true }).fill("Recovery Test");
  await credentials(partial.page, `recovery-${email}`);
  await partial.page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await partial.page
    .getByRole("alert")
    .filter({ hasText: "Your account was created" })
    .waitFor();
  assert.equal(await partial.page.locator("#account-password").count(), 0);
  failProfile = false;
  await partial.page
    .getByRole("button", { name: "Retry loading workspace", exact: true })
    .click();
  await connected(partial.page);
  assert.equal(registrations, 1);
  await logout(partial.page);
  await partial.context.close();
  results.push(
    "Real signup + injected workspace 503: account creation is not repeated; retry loads the existing session with exactly one registration request",
  );

  const offline = await fresh();
  await offline.page.route("**/api/health", (route) => route.abort());
  await open(offline.page);
  await offline.page
    .getByText("Campus server is unavailable", { exact: false })
    .waitFor();
  await offline.page.unroute("**/api/health");
  await offline.page
    .getByRole("button", { name: "Retry connection", exact: true })
    .click();
  // Health is only rendered when it is a problem, so recovery is proven by
  // the panel's own state reaching "ready" and the error being gone.
  await offline.page.locator('[data-server-health="ready"]').waitFor();
  await offline.page
    .getByText("Campus server is unavailable", { exact: false })
    .waitFor({ state: "detached" });
  await offline.page.route("**/api/auth/login", (route) => route.abort());
  await credentials(offline.page);
  await offline.page
    .getByRole("button", { name: "Sign in", exact: true })
    .click();
  await offline.page
    .getByRole("alert")
    .filter({ hasText: "Cannot reach the server" })
    .waitFor();
  assert.equal(
    await offline.page
      .getByRole("button", { name: "Sign in", exact: true })
      .isEnabled(),
    true,
  );
  await offline.context.close();
  results.push(
    "Offline health / retry / failed auth fetch show useful feedback and re-enable submission",
  );

  for (const width of [320, 390, 768, 1440]) {
    const item = await fresh({ viewport: { width, height: 900 } });
    const requests = [];
    item.page.on("request", (request) => requests.push(request.url()));
    await open(item.page);
    for (const mode of ["sign-in", "sign-up"]) {
      if (mode === "sign-up")
        await item.page
          .getByRole("button", { name: "Create account", exact: true })
          .click();
      assert.equal(
        await item.page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
        false,
      );
      await item.page.screenshot({
        path: `${evidence}/${mode}-${width}.png`,
        fullPage: true,
      });
    }
    assert.equal(
      requests.some((url) => url.includes("collaborationScene")),
      false,
    );
    assert.equal(
      await item.page
        .locator(".account-art-stack")
        .evaluate((element) => getComputedStyle(element).animationName),
      "none",
    );
    await item.context.close();
  }
  results.push(
    "Both modes fit 320/390/768/1440px, reduced motion disables animation, account page never downloads Three.js",
  );
  const animated = await fresh({ reducedMotion: "no-preference" });
  await open(animated.page);
  assert.equal(
    await animated.page
      .locator(".account-art-stack")
      .evaluate((element) => getComputedStyle(element).animationIterationCount),
    "1",
  );
  await animated.page.waitForTimeout(3900);
  assert.equal(
    await animated.page
      .locator(".account-art-stack")
      .evaluate((element) =>
        element
          .getAnimations()
          .every((animation) => animation.playState === "finished"),
      ),
    true,
  );
  const before = await animated.page
    .locator(".account-art-pose")
    .evaluate((element) => getComputedStyle(element).transform);
  const bounds = await animated.page.locator(".account-artwork").boundingBox();
  await animated.page.mouse.move(
    bounds.x + bounds.width * 0.8,
    bounds.y + bounds.height * 0.4,
  );
  await animated.page.waitForTimeout(500);
  assert.notEqual(
    await animated.page
      .locator(".account-art-pose")
      .evaluate((element) => getComputedStyle(element).transform),
    before,
  );
  await animated.context.close();
  results.push(
    "CSS 3D entrance finishes (no infinite idle animation); fine-pointer parallax responds",
  );
  assert.deepEqual(errors, []);
  await writeFile(
    `${evidence}/auth-results.json`,
    JSON.stringify(
      {
        results,
        uncaughtErrors: errors,
        note: "Real registration/login use an isolated restored PostgreSQL database; network/503/validation cases are explicit fault injections. Chromium only.",
      },
      null,
      2,
    ),
  );
  console.log(results.map((result) => "PASS: " + result).join("\n"));
} finally {
  await browser.close();
}
