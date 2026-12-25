import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  Eye,
  EyeOff,
  LoaderCircle,
  LockKeyhole,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { Button } from "../ui/button";
import { Input } from "@/components/ui/input";

export function AccountError({ access }) {
  return (
    access.error && (
      <p
        ref={access.errorRef}
        className="auth-error"
        role="alert"
        tabIndex={-1}
      >
        {access.error}
      </p>
    )
  );
}
function TextField({ name, title, access, ...input }) {
  const issue = access.issues[name];
  return (
    <div className="account-text-field">
      <label htmlFor={`account-${name}`}>
        {title}
        <Input
          id={`account-${name}`}
          name={name}
          required
          {...input}
          value={access.fields[name]}
          onChange={access.change}
          aria-invalid={Boolean(issue)}
          aria-describedby={issue ? `${name}-error` : undefined}
        />
      </label>
      {issue && (
        <p className="auth-field-error" id={`${name}-error`}>
          {issue}
        </p>
      )}
    </div>
  );
}
export default function AccountForm({ access }) {
  const {
    register,
    authenticated,
    health,
    phase,
    busy,
    pending,
    fields,
    issues,
    formRef,
    change,
    submit,
    retryConnection,
    retryWorkspace,
    switchMode,
  } = access;
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  useEffect(() => {
    setShowPassword(false);
    setCapsLock(false);
  }, [register]);
  return (
    <div className="account-form-panel" data-server-health={health}>
      <div className="account-form-kicker">
        <LockKeyhole size={14} /> YOUR COLLEGE CONNECT ACCOUNT
      </div>
      <h2>
        {authenticated
          ? "One more step."
          : register
            ? "Start something great."
            : "Welcome back."}
      </h2>
      <p className="account-form-intro">
        {authenticated
          ? "Your sign-in was accepted. Let’s finish opening your workspace."
          : register
            ? "Create a student account and find your people."
            : "Sign in to pick up where your ideas left off."}
      </p>
      {/* Health is surfaced only when it is a problem. A permanent
          "server reachable" line is noise on a sign-in form, and showing a
          healthy dot here could read as "connected" when the session itself
          is what failed. The state stays on data-server-health for tests. */}
      {health === "offline" && (
        <div className="account-server-status offline" role="status">
          <span />
          Campus server is unavailable
          <button type="button" onClick={retryConnection}>
            <RefreshCw size={12} /> Retry connection
          </button>
        </div>
      )}
      {health === "offline" && (
        <p className="auth-connection-help">
          The app can’t reach its server. Retry the connection before
          submitting. Your details stay on this page.
        </p>
      )}
      <AccountError access={access} />
      {authenticated ? (
        <Button
           className="account-submit"
          disabled={busy || pending}
          onClick={retryWorkspace}
        >
          {busy ? (
            <>
              <LoaderCircle size={17} className="auth-spinner" /> Loading your
              workspace…
            </>
          ) : (
            <>
              Retry loading workspace <ArrowRight size={16} />
            </>
          )}
        </Button>
      ) : (
        <form
          ref={formRef}
          onSubmit={submit}
          noValidate
          aria-label={register ? "Create student account" : "Sign in"}
          aria-busy={busy}
        >
          <fieldset disabled={busy || pending}>
            {register && (
              <TextField
                name="name"
                title="Name"
                access={access}
                minLength={2}
                maxLength={100}
                autoComplete="name"
                placeholder="Your full name"
              />
            )}
            <TextField
              name="email"
              title="Email"
              access={access}
              type="email"
              maxLength={254}
              autoComplete="username"
              inputMode="email"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="you@college.edu"
            />
            <label htmlFor="account-password">Password</label>
            <div className="account-password">
              <Input
                id="account-password"
                name="password"
                type={showPassword ? "text" : "password"}
                required
                minLength={12}
                maxLength={160}
                autoComplete={register ? "new-password" : "current-password"}
                placeholder={
                  register ? "Create a strong password" : "Enter your password"
                }
                value={fields.password}
                onChange={change}
                onKeyUp={(event) =>
                  setCapsLock(event.getModifierState("CapsLock"))
                }
                onBlur={() => setCapsLock(false)}
                aria-invalid={Boolean(issues.password)}
                aria-describedby={`password-hint${issues.password ? " password-error" : ""}${capsLock ? " caps-warning" : ""}`}
              />
              <button
                type="button"
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                onClick={() => setShowPassword((value) => !value)}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            <p className="account-password-hint" id="password-hint">
              At least 12 characters. Spaces and passphrases welcome.
            </p>
            {issues.password && (
              <p className="auth-field-error" id="password-error">
                {issues.password}
              </p>
            )}
            {capsLock && (
              <p className="auth-field-error" id="caps-warning">
                Caps Lock is on.
              </p>
            )}
            <Button
               className="account-submit"
              type="submit"
              disabled={busy || pending}
            >
              {busy ? (
                <>
                  <LoaderCircle size={17} className="auth-spinner" />
                  {phase === "workspace"
                    ? "Loading your workspace…"
                    : register
                      ? "Creating your account…"
                      : "Signing in…"}
                </>
              ) : (
                <>
                  {register ? "Create account" : "Sign in"}
                  <ArrowRight size={17} />
                </>
              )}
            </Button>
          </fieldset>
          <div className="account-switch">
            <span>
              {register
                ? "Already part of the community?"
                : "New to College Connect?"}
            </span>
            <button
              type="button"
              disabled={busy || pending}
              onClick={switchMode}
            >
              {register ? "I have an account" : "Create account"}
            </button>
          </div>
        </form>
      )}
      <p className="account-private-note">
        <ShieldCheck size={15} />
        <span>
          Your connected campus records stay separate from the local demo.{" "}
          {register && "New accounts have the student role."}
        </span>
      </p>
    </div>
  );
}
