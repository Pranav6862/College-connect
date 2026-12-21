import { apiUrl } from "../mobile/config.js";
import { useEffect, useRef, useState } from "react";
import * as api from "../services/api";

const emptyFields = { name: "", email: "", password: "" };
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 12;
const MAX_PASSWORD = 160;

/**
 * Check the form before sending anything to the server.
 * Returns an object of field -> message. An empty object means the form is valid.
 * The server repeats these rules, so this is only for fast, friendly feedback.
 */
function validate(fields, register) {
  const issues = {};
  if (register && fields.name.trim().length < 2)
    issues.name = "Enter your name (at least 2 characters).";
  if (!EMAIL_PATTERN.test(fields.email.trim()))
    issues.email = "Enter a valid email address.";
  if (fields.password.length < MIN_PASSWORD)
    issues.password = `Use at least ${MIN_PASSWORD} characters.`;
  if (fields.password.length > MAX_PASSWORD)
    issues.password = `Use no more than ${MAX_PASSWORD} characters.`;
  return issues;
}

/**
 * Turn a failed sign-in/sign-up into a message the user can act on.
 *
 * `sessionCreated` is true when the account was created (or the login succeeded)
 * but loading the workspace failed afterwards. That case must not tell the user
 * to sign up again, or they would create a duplicate account.
 */
function explainFailure(error, { register, sessionCreated }) {
  const stage = error.stage || (sessionCreated ? "workspace" : "account");

  // The account exists but the browser kept no session. Signing in again is the
  // right next step; creating another account would only make a duplicate.
  if (stage === "session")
    return `${register ? "Your account was created" : "You signed in"}, but the browser did not keep the session. ${error.message}${
      register ? " Do not create another account." : ""
    }`;

  // Account created (or signed in) and the session is fine; only the data load
  // failed. Say so, and point at the retry rather than at signing up again.
  if (stage === "workspace")
    return `${register ? "Your account was created" : "You are signed in"}, but your workspace could not load. ${error.message} Use “Retry loading workspace” below; do not create another account.`;

  // Account creation itself was refused.
  if (error.message === "Email is already registered")
    return "This email already has an account. Choose “I have an account” below to sign in.";
  return error.message;
}

/**
 * useAccountAccess — state and actions for the sign-in / create-account screen.
 *
 * Groups four concerns the form needs:
 *   fields + validation   controlled inputs and per-field messages
 *   submit               sign in or register, then load the workspace
 *   health               is the API reachable (with a retry button)
 *   session actions      refresh the workspace, or sign out
 *
 * A ref (`lock`) prevents a double submit while a request is in flight, so one
 * click cannot create two accounts.
 */
export default function useAccountAccess({
  onConnect,
  onDisconnect,
  notify,
  pending = false,
}) {
  const [register, setRegister] = useState(false);
  const [fields, setFields] = useState(emptyFields);
  const [issues, setIssues] = useState({});
  const [phase, setPhase] = useState("");
  const [error, setError] = useState("");
  const [authenticated, setAuthenticated] = useState(null);
  const [health, setHealth] = useState("checking");
  const [healthAttempt, setHealthAttempt] = useState(0);

  const lock = useRef(false);
  const errorRef = useRef(null);
  const formRef = useRef(null);
  const busy = Boolean(phase);

  /* Is the API up? Runs on mount and whenever the user retries. */
  useEffect(() => {
    const controller = new AbortController();
    let mounted = true;
    const timer = setTimeout(() => controller.abort(), 4000);

    async function checkHealth() {
      setHealth("checking");
      try {
        const response = await fetch(apiUrl("/health"), {
          signal: controller.signal,
          credentials: "include",
        });
        const body = await response.json();
        if (!response.ok || body.status !== "ok") throw new Error();
        if (mounted) setHealth("ready");
      } catch {
        if (mounted) setHealth("offline");
      } finally {
        clearTimeout(timer);
      }
    }

    checkHealth();
    return () => {
      mounted = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [healthAttempt]);

  /* Announce an error to assistive technology by moving focus to it. */
  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);

  function change(event) {
    const { name, value } = event.target;
    setFields((current) => ({ ...current, [name]: value }));
    setIssues((current) => ({ ...current, [name]: undefined }));
  }

  /** After a successful sign in, load the workspace and reset the form. */
  async function loadWorkspace(session) {
    setPhase("workspace");
    await onConnect(session);
    setAuthenticated(null);
    setRegister(false);
    setFields(emptyFields);
    notify("Signed in. Changes now save to PostgreSQL.");
  }

  async function submit(event) {
    event.preventDefault();
    if (lock.current || pending) return;

    const found = validate(fields, register);
    setIssues(found);
    setError("");
    if (Object.keys(found).length) {
      formRef.current?.elements.namedItem(Object.keys(found)[0])?.focus();
      return;
    }

    lock.current = true;
    setPhase("auth");
    let session;
    try {
      session = await api.post(register ? "/auth/register" : "/auth/login", {
        email: fields.email.trim(),
        password: fields.password,
        ...(register ? { name: fields.name.trim() } : {}),
      });
      setAuthenticated(session);
      // Never keep the password in memory after authentication succeeds.
      setFields((current) => ({ ...current, password: "" }));
      await loadWorkspace(session);
    } catch (caught) {
      // No session object means the request itself failed: account stage.
      const err =
        !session && !caught.stage
          ? new api.AccessError("account", caught.message)
          : caught;
      setError(explainFailure(err, { register, sessionCreated: Boolean(session) }));
    } finally {
      lock.current = false;
      setPhase("");
    }
  }

  /** The sign-in worked but the workspace did not; try loading it again. */
  async function retryWorkspace() {
    if (lock.current) return;
    lock.current = true;
    setPhase("workspace");
    setError("");
    try {
      await loadWorkspace(authenticated);
    } catch (err) {
      // Never claim the session was saved: a "session" stage failure means it
      // was not, and saying otherwise sends the user round the same loop.
      setError(
        err.stage === "session"
          ? `You are still not signed in on this browser. ${err.message}`
          : `You are signed in, but your workspace could not load. ${err.message} If the session expired, reload this page and sign in again.`,
      );
    } finally {
      lock.current = false;
      setPhase("");
    }
  }

  function switchMode() {
    setRegister((current) => !current);
    setIssues({});
    setError("");
    setFields((current) => ({ ...current, password: "" }));
  }

  async function refreshWorkspace() {
    if (lock.current) return;
    lock.current = true;
    setPhase("refresh");
    setError("");
    try {
      await onConnect();
      notify("Workspace refreshed");
    } catch (err) {
      setError(err.message);
    } finally {
      lock.current = false;
      setPhase("");
    }
  }

  async function signOut() {
    if (lock.current) return;
    lock.current = true;
    setPhase("logout");
    setError("");
    try {
      await api.post("/auth/logout");
      onDisconnect();
    } catch (err) {
      setError(err.message);
    } finally {
      lock.current = false;
      setPhase("");
    }
  }

  return {
    register,
    fields,
    issues,
    phase,
    error,
    authenticated,
    health,
    busy,
    pending,
    errorRef,
    formRef,
    change,
    submit,
    switchMode,
    retryWorkspace,
    retryConnection: () => setHealthAttempt((value) => value + 1),
    refresh: refreshWorkspace,
    signOut,
  };
}
