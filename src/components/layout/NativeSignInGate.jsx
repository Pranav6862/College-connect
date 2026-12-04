import React from "react";
import { GraduationCap } from "lucide-react";
import Account from "../../pages/Account";

/**
 * NativeSignInGate
 *
 * The Android/iOS shell has no anonymous sample workspace, so an unauthenticated
 * user only ever sees the account screen. The website keeps its clearly labelled
 * local prototype instead (see App.jsx), which is why this gate is native-only.
 *
 * Props
 *   saving        true while a request is in flight
 *   onConnect     called with the session after a successful sign in / sign up
 *   onDisconnect  called after sign out
 *   notify        shows a toast message
 *   toast         current toast text
 *   toastError    true when the toast is an error
 */
export default function NativeSignInGate({
  saving,
  onConnect,
  onDisconnect,
  notify,
  toast,
  toastError,
}) {
  return (
    <main className="native-signin workspace-v2">
      <header className="native-brand">
        <GraduationCap size={24} /> College Connect
      </header>
      <Account
        data={{ remote: false }}
        pending={saving}
        onConnect={onConnect}
        onDisconnect={onDisconnect}
        notify={notify}
      />
      {toast && <p role={toastError ? "alert" : "status"}>{toast}</p>}
    </main>
  );
}
