// Run against a dedicated demonstration installation. No password is bundled
// into frontend code: provide DEMO_PASSWORD only in this test process's env.
import assert from "node:assert/strict";
import { chromium } from "playwright";

const base = process.env.BASE_URL || "http://localhost:8080";
const password = process.env.DEMO_PASSWORD;
assert.ok(password, "Set DEMO_PASSWORD before running this verification");
const browser = await chromium.launch();
try {
  for (const role of ["student", "faculty", "admin"]) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    assert.equal((await context.cookies()).length, 0);
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(base + "/account");
    assert.equal(await page.evaluate(() => sessionStorage.getItem("cc-preview-session")), null);
    await page.getByLabel("Email", { exact: true }).fill(`${role}@college.demo`);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.getByText(`${role} · Connected to PostgreSQL`, { exact: true }).waitFor();
    if (process.env.EXPECT_COOKIE_ONLY === "true") {
      assert.equal(await page.evaluate(() => sessionStorage.getItem("cc-preview-session")), null);
      const cookie = (await context.cookies()).find((item) => item.name === "cc_session");
      assert.ok(cookie?.httpOnly && cookie.sameSite === "Lax" && !cookie.secure);
    }
    // Existing login UX confirms the role on Account. The brand opens the
    // role-aware root dashboard without changing the preserved navigation/UI.
    await page.locator("a.brand").click();
    const heading = role === "faculty" ? "Project Requirements"
      : role === "admin" ? "User Management" : /Welcome back,/;
    await page.getByRole("heading", { name: heading, exact: typeof heading === "string" }).waitFor();
    const access = await page.evaluate(async () => {
      const token = sessionStorage.getItem("cc-preview-session");
      const headers = token ? { "X-CC-Preview-Session": token } : {};
      const check = async (path) => {
        const response = await fetch("/api" + path, { headers });
        return response.status;
      };
      const response = await fetch("/api/auth/session", { headers });
      const session = await response.json();
      return {
        role: session.user.role,
        faculty: await check("/faculty/skill-gaps"),
        admin: await check("/admin/users"),
        moderation: await check("/admin/reports"),
        csrfDenied: (await fetch("/api/profile", {
          method: "PUT", headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({ name: "Must not save without CSRF" }),
        })).status,
      };
    });
    assert.equal(access.role, role);
    assert.equal(access.faculty, role === "student" ? 403 : 200);
    assert.equal(access.admin, role === "admin" ? 200 : 403);
    assert.equal(access.moderation, role === "admin" ? 200 : 403);
    assert.equal(access.csrfDenied, 403);
    await page.reload();
    await page.getByRole("heading", { name: heading, exact: typeof heading === "string" }).waitFor();
    await page.goto(base + "/account");
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await page.getByRole("button", { name: "Sign in", exact: true }).waitFor();
    assert.equal((await page.request.get(base + "/api/profile")).status(), 401);
    assert.deepEqual(errors, []);
    console.log(`PASS: ${role}: fresh empty context, actual password login, correct dashboard, backend role/CSRF checks, reload and logout`);
    await context.close();
  }
} finally {
  await browser.close();
}
