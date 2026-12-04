import { baseURL } from "./config.mjs";
import assert from "node:assert/strict";
import { chromium } from "playwright";
const browser = await chromium.launch();
try {
  const context = await browser.newContext();
  // Model the real failure exactly: neither send nor accept any auth cookie.
  await context.route("**/api/**", async (route) => {
    const response = await route.fetch({
      headers: { ...route.request().headers(), cookie: "" },
    });
    const headers = { ...response.headers() };
    delete headers["set-cookie"];
    await context.clearCookies();
    await route.fulfill({ response, headers });
  });
  const page = await context.newPage();
  await page.goto(baseURL + "/account");
  await page.getByLabel("Email", { exact: true }).fill("student@college.demo");
  await page.getByLabel("Password", { exact: true }).fill("CollegeDemo!2026");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page
    .getByText("student · Connected to PostgreSQL", { exact: true })
    .waitFor();
  await page
    .getByText("Preview session · this browser tab · expires after 8 hours", {
      exact: true,
    })
    .waitFor();
  assert.equal(
    (await context.cookies()).filter((c) => c.name === "cc_session").length,
    0,
  );
  const access = await page.evaluate(async () => {
    const token = sessionStorage.getItem("cc-preview-session");
    const headers = token ? { "X-CC-Preview-Session": token } : {};
    const read = async (path) => (await fetch("/api" + path, { headers })).json();
    const own = await read("/profile");
    return {
      name: own.name,
      session: (await read("/auth/session")).transport,
    };
  });
  assert.equal(access.name, "Alex Morgan");
  assert.equal(access.session, "preview");
  await page.reload();
  await page
    .getByText("student · Connected to PostgreSQL", { exact: true })
    .waitFor();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await page.getByRole("button", { name: "Sign in", exact: true }).waitFor();
  assert.equal(
    await page.evaluate(() => sessionStorage.getItem("cc-preview-session")),
    null,
  );
  console.log(
    "PASS: sign-in, authenticated profile access, full reload and logout with ALL session cookies stripped",
  );
} finally {
  await browser.close();
}
