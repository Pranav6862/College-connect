import assert from "node:assert/strict";
import { chromium } from "playwright";
import https from "node:https";
import http from "node:http";
import { mkdirSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
mkdirSync(".cache/embedded-auth", { recursive: true });
execFileSync(
  "openssl",
  [
    "req",
    "-x509",
    "-newkey",
    "rsa:2048",
    "-nodes",
    "-keyout",
    ".cache/embedded-auth/key.pem",
    "-out",
    ".cache/embedded-auth/cert.pem",
    "-days",
    "1",
    "-subj",
    "/CN=localhost",
  ],
  { stdio: "ignore" },
);
const frontendPort = Number(process.env.FRONTEND_PORT || 5173);
let port;
const server = https.createServer(
  {
    key: readFileSync(".cache/embedded-auth/key.pem"),
    cert: readFileSync(".cache/embedded-auth/cert.pem"),
  },
  (req, res) => {
    if (req.url === "/embedded-test") {
      res.setHeader("Content-Type", "text/html");
      res.end(
        `<iframe src="https://127.0.0.1:${port}/account" style="width:1400px;height:1000px"></iframe>`,
      );
      return;
    }
    const upstream = http.request(
      {
        hostname: "127.0.0.1",
        port: frontendPort,
        path: req.url,
        method: req.method,
        headers: { ...req.headers, host: `localhost:${frontendPort}` },
      },
      (response) => {
        res.writeHead(response.statusCode, response.headers);
        response.pipe(res);
      },
    );
    upstream.on("error", () => {
      res.statusCode = 502;
      res.end("Proxy unavailable");
    });
    req.pipe(upstream);
  },
);
await new Promise((resolve) => server.listen(0, "0.0.0.0", resolve));
port = server.address().port;
const browser = await chromium.launch({
  args: ["--test-third-party-cookie-phaseout"],
});
try {
  const context = await browser.newContext({ ignoreHTTPSErrors: true });
  const page = await context.newPage();
  await page.goto(`https://localhost:${port}/embedded-test`);
  const frame = page.frameLocator("iframe");
  await frame.getByLabel("Email", { exact: true }).fill("student@college.demo");
  await frame.getByLabel("Password", { exact: true }).fill("CollegeDemo!2026");
  const loginResponse = page.waitForResponse((r) =>
    r.url().endsWith("/api/auth/login"),
  );
  await frame.getByRole("button", { name: "Sign in", exact: true }).click();
  assert.match(
    (await (await loginResponse).allHeaders())["set-cookie"],
    /Partitioned/,
  );
  await frame
    .getByText("student · Connected to PostgreSQL", { exact: true })
    .waitFor();
  const cookie = (await context.cookies(`https://127.0.0.1:${port}`)).find(
    (c) => c.name === "cc_session",
  );
  assert.ok(cookie?.secure && cookie.httpOnly && cookie.sameSite === "None");
  // Actual HTTPS networking, not request interception: verify CHIPS partition.
  assert.ok(
    cookie.partitionKey,
    "The browser must retain a partitioned session cookie",
  );
  await page.reload();
  await page
    .frameLocator("iframe")
    .getByText("student · Connected to PostgreSQL", { exact: true })
    .waitFor();
  await page
    .frameLocator("iframe")
    .getByRole("button", { name: "Sign out", exact: true })
    .click();
  await page
    .frameLocator("iframe")
    .getByRole("button", { name: "Sign in", exact: true })
    .waitFor();
  assert.equal(
    (await context.cookies(`https://127.0.0.1:${port}`)).filter(
      (c) => c.name === "cc_session",
    ).length,
    0,
  );
  console.log(
    "PASS: real cross-site HTTPS iframe sign-in, partitioned HttpOnly cookie, reload and logout with third-party cookie restrictions",
  );
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
