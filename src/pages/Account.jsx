import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight, CheckCircle2, ShieldCheck } from "lucide-react";
import AccountArtwork from "../components/experience/AccountArtwork";
import AccountForm, { AccountError } from "../components/account/AccountForm";
import useAccountAccess from "../hooks/useAccountAccess";
import { Heading } from "../components/UI";

export default function Account({ data, ...props }) {
  const access = useAccountAccess(props);
  const { busy, pending, phase, refresh, signOut } = access;
  return (
    <div className="account-page">
      <Heading
        title="Account"
        description="Your campus. Your people. Your next idea."
      />
      {data.remote ? (
        <section className="panel account-connected">
          <span className="account-connected-icon">
            <CheckCircle2 size={30} />
          </span>
          <span className="eyebrow">YOU’RE ALL SET</span>
          <h2>You’re signed in.</h2>
          <p>Your campus workspace is ready, {data.user.name.split(" ")[0]}.</p>
          <div className="account-identity">
            <strong>{data.user.name}</strong>
            <span>{data.user.email}</span>
            <p>{data.user.role} · Connected to PostgreSQL</p>
          </div>
          {data.sessionTransport === "preview" && (
            <p className="evidence-notice">
              Preview session · this browser tab · expires after 8 hours
            </p>
          )}
          <AccountError access={access} />
          <Link className="primary account-open" to="/">
            Open workspace <ArrowRight size={16} />
          </Link>
          <div className="account-session-actions">
            <button
              className="secondary"
              disabled={busy || pending}
              onClick={refresh}
            >
              {phase === "refresh" ? "Refreshing…" : "Refresh workspace"}
            </button>
            <button
              className="secondary"
              disabled={busy || pending}
              onClick={signOut}
            >
              {phase === "logout" ? "Signing out…" : "Sign out"}
            </button>
          </div>
        </section>
      ) : (
        <section className="account-access">
          <aside className="account-story">
            <div className="account-story-label">
              <span /> MADE FOR CAMPUS CONNECTIONS
            </div>
            <AccountArtwork />
            <div className="account-story-copy">
              <h2>
                Good ideas.
                <br />
                Great people.
                <br />
                <span>Better together.</span>
              </h2>
              <p>
                Find your collaborators, build something meaningful, and make
                your next idea happen.
              </p>
            </div>
            <div className="account-story-footer">
              <ShieldCheck size={15} /> Your work. Your community. One
              workspace.
            </div>
          </aside>
          <AccountForm access={access} />
        </section>
      )}
    </div>
  );
}
