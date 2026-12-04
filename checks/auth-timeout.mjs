import assert from "node:assert/strict";
import { request } from "../src/services/api.js";

const original = {
  fetch: globalThis.fetch,
  setTimeout: globalThis.setTimeout,
  sessionStorage: globalThis.sessionStorage,
};
const values = new Map();
globalThis.sessionStorage = {
  getItem: (key) => values.get(key) || null,
  setItem: (key, value) => values.set(key, value),
  removeItem: (key) => values.delete(key),
};
// Accelerate only the existing 15-second request deadline, not application logic.
globalThis.setTimeout = (callback, ms, ...args) =>
  original.setTimeout(callback, ms === 15000 ? 25 : ms, ...args);
try {
  globalThis.fetch = async (_url, { signal }) =>
    new Response(
      new ReadableStream({
        start(controller) {
          signal.addEventListener(
            "abort",
            () => controller.error(new DOMException("Aborted", "AbortError")),
            { once: true },
          );
          controller.enqueue(new TextEncoder().encode('{"user":'));
        },
      }),
      { headers: { "Content-Type": "application/json" } },
    );
  await assert.rejects(
    request("/auth/login", { method: "POST", body: {} }),
    /server took too long/,
  );
  console.log(
    "PASS: deadline remains active after headers while JSON body stalls; auth form receives a timeout error",
  );
  globalThis.fetch = async (_url, { signal }) =>
    new Promise((_resolve, reject) =>
      signal.addEventListener(
        "abort",
        () => reject(new DOMException("Aborted", "AbortError")),
        { once: true },
      ),
    );
  await assert.rejects(request("/profile"), /Request timed out/);
  globalThis.fetch = async () => new Response("<html>not an API</html>");
  await assert.rejects(request("/auth/login"), /unexpected response/);
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ detail: "Invalid email or password" }), {
      status: 401,
    });
  await assert.rejects(request("/auth/login"), /Invalid email or password/);
  globalThis.fetch = async () => {
    throw new TypeError("Failed to fetch");
  };
  await assert.rejects(request("/auth/login"), /Cannot reach the server/);
  console.log(
    "PASS: pre-header timeout, malformed JSON, real API error text and network failure are surfaced, not silent successes",
  );
} finally {
  Object.assign(globalThis, original);
}
