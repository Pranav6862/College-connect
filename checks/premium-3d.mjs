import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { baseURL } from "./config.mjs";

const evidence =
  process.env.DEPTH_EVIDENCE_DIR || "docs/verification/premium-3d/after";
await mkdir(evidence, { recursive: true });
// Software WebGL exercises real shaders/geometry, not native GPU performance.
const browser = await chromium.launch({
  args: [
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
  ],
});
const results = [];
const errors = [];
async function pageFor(options = {}, policy = {}) {
  const context = await browser.newContext(options);
  await context.addInitScript(({ memory, save, noGL, instrument }) => {
    Object.defineProperty(navigator, "deviceMemory", {
      get: () => memory ?? 8,
    });
    if (save)
      Object.defineProperty(navigator.connection, "saveData", {
        get: () => true,
      });
    const original = HTMLCanvasElement.prototype.getContext;
    const contexts = new Set();
    window.__depthCheck = { contexts: 0, losses: 0, deletedBuffers: 0 };
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      if (noGL && type.startsWith("webgl")) return null;
      const gl = original.call(this, type, ...args);
      if (instrument && type === "webgl2" && gl && !contexts.has(gl)) {
        contexts.add(gl);
        window.__depthCheck.contexts++;
        const getExtension = gl.getExtension.bind(gl);
        let lossExtension;
        gl.getExtension = (name) => {
          const ext = getExtension(name);
          if (name !== "WEBGL_lose_context" || !ext) return ext;
          if (!lossExtension)
            lossExtension = {
              loseContext() {
                window.__depthCheck.losses++;
                ext.loseContext();
              },
              restoreContext() {
                ext.restoreContext();
              },
            };
          return lossExtension;
        };
        const deleteBuffer = gl.deleteBuffer.bind(gl);
        gl.deleteBuffer = (buffer) => {
          window.__depthCheck.deletedBuffers++;
          deleteBuffer(buffer);
        };
      }
      return gl;
    };
  }, policy);
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  const requests = [];
  page.on("request", (request) => requests.push(request.url()));
  return { page, context, requests };
}
const state = (page) => page.locator(".collaboration-visual");
const frames = async (page) =>
  Number(
    await page.locator(".collaboration-canvas").getAttribute("data-frames"),
  );
async function settle(page) {
  for (let i = 0; i < 20; i++) {
    const before = await frames(page);
    await page.waitForTimeout(350);
    if (before > 0 && before === (await frames(page))) return before;
  }
  throw new Error("Scene did not settle");
}
const noOverflow = async (page) =>
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
  );
try {
  const { page, context, requests } = await pageFor(
    { viewport: { width: 1440, height: 1000 } },
    { instrument: true },
  );
  await page.goto(baseURL);
  await page.locator(".dashboard-hero").waitFor();
  assert.equal(
    requests.some((url) => url.includes("collaborationScene-")),
    false,
  );
  await page.screenshot({
    path: `${evidence}/dashboard-1440.png`,
    fullPage: true,
  });
  await page.goto(baseURL + "/welcome");
  await state(page)
    .filter({ has: page.locator("canvas") })
    .waitFor();
  await page.waitForFunction(() =>
    document.querySelector('[data-visual="webgl"]'),
  );
  const idle = await settle(page);
  await page.waitForTimeout(800);
  assert.equal(await frames(page), idle, "No idle rendering");
  // Readback also flushes SwiftShader's retained on-demand frame for capture.
  const initial = await page
    .locator("canvas")
    .evaluate((canvas) => canvas.toDataURL());
  await page.screenshot({ path: `${evidence}/landing-1440-viewport.png` });
  await page.screenshot({
    path: `${evidence}/landing-1440.png`,
    fullPage: true,
  });
  const bounds = await state(page).boundingBox();
  await page.mouse.move(
    bounds.x + bounds.width * 0.85,
    bounds.y + bounds.height * 0.35,
  );
  await page.waitForTimeout(150);
  assert.ok((await frames(page)) > idle, "Pointer wakes renderer");
  const moved = await settle(page);
  assert.notEqual(
    await page.locator("canvas").evaluate((canvas) => canvas.toDataURL()),
    initial,
  );
  await page.waitForTimeout(650);
  assert.equal(await frames(page), moved);
  results.push({
    check: "Actual WebGL / idle / pointer response / settles again",
    initialFrames: idle,
    pointerFrames: moved,
    pass: true,
  });

  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      get: () => true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
    document.querySelector(".collaboration-canvas").dispatchEvent(
      new PointerEvent("pointermove", {
        bubbles: true,
        clientX: 900,
        clientY: 300,
        pointerType: "mouse",
      }),
    );
  });
  const hidden = await frames(page);
  await page.waitForTimeout(500);
  assert.equal(await frames(page), hidden);
  await page.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await settle(page);
  results.push({
    check: "Synthetic document visibility signal pauses/resumes renderer",
    pass: true,
  });

  await page.setViewportSize({ width: 1440, height: 650 });
  await settle(page);
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(200);
  const offscreen = await frames(page);
  await page.waitForTimeout(500);
  assert.equal(await frames(page), offscreen);
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForTimeout(250);
  assert.ok((await frames(page)) > offscreen);
  await settle(page);
  results.push({
    check: "Real offscreen scroll pauses / re-entry redraws",
    pass: true,
  });

  for (let i = 0; i < 3; i++) {
    await page
      .getByRole("link", { name: "Enter workspace", exact: true })
      .click();
    await page.locator(".dashboard-hero").waitFor();
    assert.equal(await page.locator("canvas").count(), 0);
    const disposed = await page.evaluate(() => window.__depthCheck);
    assert.equal(disposed.contexts, disposed.losses);
    assert.ok(disposed.deletedBuffers > 0);
    if (i < 2) {
      // React-router handoff exercises unmount/remount without a document reset.
      await page.evaluate(() => {
        history.pushState(null, "", "/welcome");
        dispatchEvent(new PopStateEvent("popstate"));
      });
      await page.waitForFunction(() =>
        document.querySelector('[data-visual="webgl"]'),
      );
      await settle(page);
    }
  }
  results.push({
    check:
      "Three SPA mount/unmount cycles release contexts/buffers, remove canvases",
    ...(await page.evaluate(() => window.__depthCheck)),
    pass: true,
  });
  await context.close();

  for (const [label, options, policy] of [
    ["Reduced motion", { reducedMotion: "reduce" }, {}],
    ["Save-Data", {}, { save: true }],
    ["Low memory", {}, { memory: 2 }],
    ["WebGL unavailable", {}, { noGL: true }],
  ]) {
    const item = await pageFor(
      { viewport: { width: 1440, height: 1000 }, ...options },
      policy,
    );
    await item.page.goto(baseURL + "/welcome");
    await state(item.page).waitFor();
    if (policy.noGL)
      await item.page.waitForFunction(() =>
        document.querySelector('[data-visual="fallback"]'),
      );
    else {
      await item.page.waitForTimeout(450);
      assert.equal(
        item.requests.some((url) => url.includes("collaborationScene-")),
        false,
      );
    }
    assert.equal(await item.page.locator("canvas").count(), 0);
    assert.equal(
      await item.page
        .locator(".collaboration-static")
        .evaluate((element) => getComputedStyle(element).visibility),
      "visible",
    );
    await item.page.screenshot({
      path: `${evidence}/${label.toLowerCase().replaceAll(" ", "-")}.png`,
      fullPage: true,
    });
    await item.page
      .getByRole("link", { name: "Enter workspace", exact: true })
      .click();
    await item.page.locator(".dashboard-hero").waitFor();
    await item.context.close();
    results.push({
      check: label + ": static artwork, usable navigation",
      pass: true,
    });
  }

  const failed = await pageFor();
  await failed.page.route("**/assets/collaborationScene-*.js", (route) =>
    route.abort(),
  );
  await failed.page.goto(baseURL + "/welcome");
  await failed.page.waitForFunction(() =>
    document.querySelector('[data-visual="fallback"]'),
  );
  assert.equal(await failed.page.locator("canvas").count(), 0);
  await failed.context.close();
  results.push({
    check: "Failed lazy download retains static artwork",
    pass: true,
  });

  const change = await pageFor({}, { instrument: true });
  await change.page.goto(baseURL + "/welcome");
  await change.page.waitForFunction(() =>
    document.querySelector('[data-visual="webgl"]'),
  );
  await change.page
    .locator("canvas")
    .evaluate((canvas) =>
      canvas
        .getContext("webgl2")
        .getExtension("WEBGL_lose_context")
        .loseContext(),
    );
  await change.page.waitForFunction(() =>
    document.querySelector('[data-visual="fallback"]'),
  );
  assert.equal(await change.page.locator("canvas").count(), 0);
  await change.page.reload();
  await change.page.waitForFunction(() =>
    document.querySelector('[data-visual="webgl"]'),
  );
  await change.page.emulateMedia({ reducedMotion: "reduce" });
  await change.page.waitForFunction(
    () =>
      document.querySelector('[data-visual="static"]') &&
      !document.querySelector("canvas"),
  );
  await change.page.emulateMedia({ reducedMotion: "no-preference" });
  await change.page.waitForFunction(() =>
    document.querySelector('[data-visual="webgl"]'),
  );
  await change.context.close();
  results.push({
    check:
      "Context loss and live reduced-motion changes cleanly fall back / recover",
    pass: true,
  });

  for (const width of [320, 390, 768]) {
    const mobile = await pageFor({
      viewport: { width, height: 850 },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 3,
    });
    await mobile.page.goto(baseURL + "/welcome");
    await mobile.page.waitForFunction(() =>
      document.querySelector('[data-visual="webgl"]'),
    );
    await settle(mobile.page);
    await noOverflow(mobile.page);
    const ratio = await mobile.page
      .locator("canvas")
      .evaluate((canvas) => canvas.width / canvas.clientWidth);
    assert.ok(ratio <= 1.51, "DPR capped");
    const scrollBefore = await mobile.page.evaluate(() => scrollY);
    const box = await state(mobile.page).boundingBox();
    const client = await mobile.context.newCDPSession(mobile.page);
    const x = Math.round(box.x + box.width / 2);
    const y = Math.min(720, Math.round(box.y + 100));
    await client.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x, y }],
    });
    for (let offset = 20; offset <= 220; offset += 20) {
      await client.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x, y: y - offset }],
      });
      await mobile.page.waitForTimeout(16);
    }
    await client.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await mobile.page.waitForTimeout(150);
    assert.ok(
      (await mobile.page.evaluate(() => scrollY)) > scrollBefore,
      "Touch can scroll over visual",
    );
    await mobile.page.evaluate(() => scrollTo(0, 0));
    await mobile.page
      .locator("canvas")
      .evaluate((canvas) => canvas.toDataURL());
    await mobile.page.screenshot({
      path: `${evidence}/landing-${width}.png`,
      fullPage: true,
    });
    for (const path of ["/account", "/projects", "/profile"]) {
      await mobile.page.goto(baseURL + path);
      await mobile.page.locator("h1").first().waitFor();
      await noOverflow(mobile.page);
      assert.equal(await mobile.page.locator("canvas").count(), 0);
      if (width === 390)
        await mobile.page.screenshot({
          path: `${evidence}/${path.slice(1)}-390.png`,
          fullPage: true,
        });
    }
    await mobile.context.close();
    results.push({
      check: `Touch ${width}px: WebGL / capped DPR / scroll / account-projects-profile layout`,
      dpr: ratio,
      pass: true,
    });
  }
  assert.deepEqual(errors, []);
  await writeFile(
    `${evidence}/results.json`,
    JSON.stringify(
      {
        results,
        applicationErrors: errors,
        renderer: "Chromium ANGLE SwiftShader",
        limitations:
          "Visibility event is synthetic. No native GPU/physical device or Safari measurements.",
      },
      null,
      2,
    ),
  );
  console.log(JSON.stringify(results, null, 2));
  console.log(
    "PASS: selective premium depth checks; no uncaught application errors",
  );
} finally {
  await browser.close();
}
