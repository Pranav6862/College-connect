/**
 * api.js — the single HTTP layer.
 *
 * Every network call in the app goes through `request()` so these concerns are
 * handled once instead of being re-implemented per screen:
 *
 *   - base URL ............ relative /api on the web, absolute on native
 *   - credentials ......... cookies included so the session cookie is sent
 *   - CSRF ................ the token from sign-in is attached to writes
 *   - timeouts ............ short for normal calls, long for AI calls
 *   - error text .......... network and timeout failures become readable messages
 *   - cleanup ............. a 401 on the session check clears local session state
 *
 * `get/post/put/patch/remove` are thin verb helpers. `downloadEvidence` streams a
 * protected file and works on both web and native.
 */
import { apiUrl, isNative } from "../mobile/config.js";

const PREVIEW_KEY = "cc-preview-session";
const NORMAL_TIMEOUT_MS = 15000;
const AI_TIMEOUT_MS = 180000;

/** The CSRF token from sign-in, kept in memory only. */
let csrf = "";

/**
 * A message from the server explaining that the browser will refuse the
 * session cookie (for example a Secure cookie sent over http). Set by the
 * sign-in response, cleared on sign-out, so the UI can tell the user what
 * actually happened instead of guessing.
 */
let sessionWarning = "";

export function getSessionWarning() {
  return sessionWarning;
}

/**
 * A failure at one specific stage of signing in.
 *
 * Sign-in has three stages that fail for completely different reasons, and the
 * user needs to know which one broke:
 *   "account"   the server refused to create the account (email taken, weak
 *               password, server error) — retrying may be pointless
 *   "session"   the account exists but no usable session came back, so every
 *               later request will be unauthorised — retrying sign-in is right
 *   "workspace" signed in fine, but loading the campus data failed — the
 *               account and session are good, only the load needs retrying
 */
export class AccessError extends Error {
  constructor(stage, message) {
    super(message);
    this.name = "AccessError";
    this.stage = stage;
  }
}

/**
 * Some sandboxed previews block cookies. In that mode the server returns a
 * session token that the client repeats in a header instead. Native builds never
 * use this path.
 */
export function previewSession() {
  return isNative() ? "" : sessionStorage.getItem(PREVIEW_KEY) || "";
}

function authHeaders() {
  const token = previewSession();
  return token ? { "X-CC-Preview-Session": token } : {};
}

function clearSession() {
  sessionStorage.removeItem(PREVIEW_KEY);
  csrf = "";
}

/**
 * Signing out is the only thing that discards the warning. It is deliberately
 * NOT cleared on a 401: that 401 is usually the very symptom the warning
 * explains, so wiping it there would throw away the diagnosis.
 */
function forgetSessionWarning() {
  sessionWarning = "";
}

/** AI calls are genuinely slower than a normal save, so they get more time. */
function timeoutFor(path) {
  return path.includes("recommend") || path.startsWith("/ai/")
    ? AI_TIMEOUT_MS
    : NORMAL_TIMEOUT_MS;
}

/**
 * Build the fetch body.
 * A FormData upload must be sent untouched; anything else is sent as JSON.
 */
function encodeBody(body) {
  if (body === undefined) return undefined;
  if (body instanceof FormData) return body;
  return JSON.stringify(body);
}

/**
 * Turn a failure into a sentence the user can act on.
 * `aborted` means our own timeout fired rather than the server refusing.
 */
function describeFailure(error, path, aborted) {
  if (aborted) {
    if (path.startsWith("/auth/"))
      return "The server took too long to respond. Check the connection and try signing in. If you were creating an account, it may already have been created.";
    return "Request timed out. Refresh your workspace before retrying a save.";
  }
  if (error instanceof TypeError)
    return "Cannot reach the server. Check your connection and try again.";
  return error.message;
}

/**
 * Send one authenticated request and return the parsed JSON body.
 * Throws an Error whose message is already safe to show in the UI.
 */
export async function request(path, { method = "GET", body } = {}) {
  const headers = authHeaders();
  if (body !== undefined && !(body instanceof FormData))
    headers["Content-Type"] = "application/json";
  if (!["GET", "HEAD"].includes(method) && csrf)
    headers["X-CSRF-Token"] = csrf;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutFor(path));

  let response;
  let payload;
  try {
    response = await fetch(apiUrl(path), {
      method,
      signal: controller.signal,
      credentials: "include",
      headers,
      body: encodeBody(body),
    });
    // Keep the deadline active while reading the body: headers can arrive while
    // a stalled body would otherwise leave the form stuck in a busy state.
    try {
      payload = await response.json();
    } catch (error) {
      if (controller.signal.aborted) throw error;
      throw new Error(
        "The server returned an unexpected response. Check the API connection and try again.",
        { cause: error },
      );
    }
  } catch (error) {
    throw new Error(describeFailure(error, path, controller.signal.aborted), {
      cause: error,
    });
  } finally {
    clearTimeout(timer);
  }

  if (response.status === 401 && path === "/auth/session") clearSession();

  if (!response.ok)
    throw new Error(
      typeof payload.detail === "string"
        ? payload.detail
        : "Request validation failed. Check the form fields.",
    );

  if (payload.csrf) csrf = payload.csrf;
  // A sign-in response always states the position, including "" when the cookie
  // is fine, so a successful sign-in clears any earlier warning.
  if (path.startsWith("/auth/register") || path.startsWith("/auth/login"))
    sessionWarning = payload.session_warning || "";
  if (!isNative() && payload.preview_session)
    sessionStorage.setItem(PREVIEW_KEY, payload.preview_session);

  if (path === "/auth/logout") {
    clearSession();
    forgetSessionWarning();
    if (isNative()) {
      const { purgeEvidenceCache } = await import("../mobile/files.js");
      await purgeEvidenceCache().catch(() =>
        console.warn("Temporary file cleanup needs retry on next startup."),
      );
    }
  }

  return payload;
}

/**
 * Build a query string from an object, dropping empty values.
 * get("/projects", { q: "api", limit: 20 }) -> "/projects?q=api&limit=20"
 */
export function withQuery(path, params = {}) {
  const search = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join("&");
  return search ? `${path}${path.includes("?") ? "&" : "?"}${search}` : path;
}

export const get = (path, params) =>
  request(params ? withQuery(path, params) : path);
export const post = (path, body) => request(path, { method: "POST", body });
export const put = (path, body) => request(path, { method: "PUT", body });
export const patch = (path, body) => request(path, { method: "PATCH", body });
export const remove = (path) => request(path, { method: "DELETE" });

/**
 * Download a protected evidence file.
 *
 * On the web the bytes are fetched with credentials and handed to the browser as
 * a temporary object URL. On native the file plugin saves it to the app cache.
 * The endpoint still performs its own permission check.
 */
export async function downloadEvidence(id, name) {
  if (isNative()) {
    const { downloadNativeEvidence } = await import("../mobile/files.js");
    return downloadNativeEvidence(id, name);
  }
  const response = await fetch(apiUrl(`/files/${id}`), {
    credentials: "include",
    headers: authHeaders(),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.detail || "Could not download evidence");
  }
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
