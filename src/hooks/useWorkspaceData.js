/**
 * useWorkspaceData.js — data, saving and session restore for the whole app.
 *
 * One hook owns the workspace object so no screen has to know how loading or
 * saving works. See the doc block on the exported function for the two modes
 * (local prototype vs connected) and the serialised write queue.
 */
import { useCallback, useRef, useState } from "react";
import { isNative } from "../mobile/config.js";
import { loadData } from "../services/localWorkspaceStore";
import {
  fetchWorkspace,
  persistField,
  applySavedProfile,
} from "../services/workspaceApi";

/**
 * The native app has no anonymous sample workspace. Native users must sign in,
 * so the starting state carries no example records.
 */
const anonymousNativeWorkspace = () => ({ remote: false, invitations: [] });

/**
 * useWorkspaceData
 *
 * Owns everything about "what data does this screen show, and how is a change
 * saved". Two modes share one API:
 *
 *   local  Browser prototype. Data comes from localStorage via
 *          services/localWorkspaceStore, so the site is usable before sign-in.
 *   remote Signed-in mode. Data comes from PostgreSQL through the FastAPI
 *          workspace endpoints in services/workspaceApi.
 *
 * Saving is deliberately serialised. Rapid edits (typing a skill, toggling two
 * checkboxes) are queued in `writes` so the API receives them in order and a
 * failed write cannot leave the UI showing data the server rejected.
 *
 * Returns
 *   data        current workspace object (see the shape in data/mock.js)
 *   update      update(key, value | updaterFn) — persists and refreshes
 *   saving      true while at least one write is queued/running
 *   restoring   true during the initial session check
 *   connect     (session) => Promise — load the signed-in workspace
 *   disconnect  () => void — sign out back to the anonymous state
 *   fail        (message) => void — raised by App when a save or load fails
 */
export default function useWorkspaceData(fail) {
  const [data, setData] = useState(() =>
    isNative() ? anonymousNativeWorkspace() : loadData(),
  );
  const [restoring, setRestoring] = useState(true);
  const [saving, setSaving] = useState(false);

  // A ref mirrors `data` so queued writes always read the newest value even
  // though they run after the render that scheduled them.
  const currentData = useRef(data);
  currentData.current = data;

  const writes = useRef(Promise.resolve());
  const pendingWrites = useRef(0);

  const applyData = useCallback((next) => {
    currentData.current = next;
    setData(next);
  }, []);

  /**
   * Load the workspace for an authenticated session and switch to remote mode.
   * Called after sign-in and after a page reload that restored a session.
   */
  const connect = useCallback(
    async (session) => {
      try {
        const workspace = await fetchWorkspace(
          session?.user ? session : undefined,
        );
        sessionStorage.setItem("cc-connected", "true");
        applyData(workspace);
        return workspace;
      } finally {
        setRestoring(false);
      }
    },
    [applyData],
  );

  /** Sign out of the workspace and return to the anonymous state. */
  const disconnect = useCallback(() => {
    sessionStorage.removeItem("cc-connected");
    applyData(isNative() ? anonymousNativeWorkspace() : loadData());
  }, [applyData]);

  /**
   * update(key, value)
   *
   * Local mode: replace the key in state immediately (synchronous, no server).
   * Remote mode: queue a persistField call, then refresh from the server so the
   * screen reflects committed database values rather than optimistic guesses.
   */
  const update = useCallback(
    (key, value) => {
      if (!currentData.current.remote) {
        setData((d) => ({
          ...d,
          [key]: typeof value === "function" ? value(d[key]) : value,
        }));
        return;
      }
      const snapshot = currentData.current;
      pendingWrites.current++;
      setSaving(true);
      const operation = writes.current
        .catch(() => {})
        .then(async () => {
          const previous =
            typeof value === "function" ? currentData.current : snapshot;
          const next =
            typeof value === "function" ? value(previous[key]) : value;
          const resource = await persistField(
            key,
            next,
            previous[key],
            previous,
          );
          if (key === "profile") {
            if (!resource?.profile)
              throw new Error(
                "Profile saved, but confirmation was incomplete. Reload your workspace.",
              );
            applyData(applySavedProfile(currentData.current, resource.profile));
          } else {
            applyData(await fetchWorkspace());
          }
          return resource;
        });
      writes.current = operation;
      operation
        .catch((error) => fail(error.message))
        .finally(() => {
          pendingWrites.current--;
          if (!pendingWrites.current) setSaving(false);
        });
      return operation;
    },
    [applyData, fail],
  );

  /** End the restore phase when no session was found. */
  const settleRestore = useCallback(() => setRestoring(false), []);

  /** True while writes are queued; used to delay success toasts. */
  const hasPendingWrites = () => pendingWrites.current > 0;
  /** Resolves once the current queue drains (used before showing a toast). */
  const afterWrites = (show) => {
    if (pendingWrites.current) writes.current.then(show).catch(() => {});
    else show();
  };

  return {
    data,
    update,
    saving,
    restoring,
    connect,
    disconnect,
    settleRestore,
    applyData,
    hasPendingWrites,
    afterWrites,
  };
}
