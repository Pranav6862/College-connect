/**
 * useNotificationPoll.js — keep notifications current without reloading the page.
 *
 * Notifications were written correctly by the server but only read once at sign
 * in, so an accepted application stayed invisible until a manual refresh. This
 * hook asks a small endpoint for new items and merges them into workspace state.
 *
 * Three deliberate choices:
 *
 *   - Polling, not WebSockets. The app already runs on a plain HTTP API with no
 *     socket infrastructure, and a 30 second interval is enough for a campus
 *     workflow.
 *   - Paused while the tab is hidden, and refreshed immediately when it becomes
 *     visible again, so a background tab costs nothing and returning to it shows
 *     current data.
 *   - One poll at a time. A slow request is never overlapped by the next tick.
 */
import { useEffect, useRef } from "react";
import { get } from "../services/api";

const INTERVAL_MS = 30000;

export default function useNotificationPoll({ enabled, onMerge }) {
  // A ref keeps the latest callback without restarting the timer on every render.
  const mergeRef = useRef(onMerge);
  mergeRef.current = onMerge;

  useEffect(() => {
    if (!enabled) return undefined;

    let timer = null;
    let running = false;
    let cancelled = false;

    const tick = async () => {
      if (cancelled || document.hidden || running) return;
      running = true;
      try {
        mergeRef.current(await get("/notifications", { limit: 50 }));
      } catch {
        // A failed poll is not worth a toast. The next tick retries.
      } finally {
        running = false;
      }
    };

    const start = () => {
      if (timer) return;
      timer = setInterval(tick, INTERVAL_MS);
    };

    // Clearing an interval does not clear the handle, so it must be reset here.
    // Without this, a stop followed by a start leaves the timer looking alive
    // while nothing is scheduled.
    const stop = () => {
      clearInterval(timer);
      timer = null;
    };

    const onVisibility = () => {
      if (document.hidden) {
        stop();
      } else {
        tick(); // catch up immediately rather than waiting out the interval
        start();
      }
    };

    tick();
    start();
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelled = true;
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [enabled]);
}
