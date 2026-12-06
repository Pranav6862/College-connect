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
 *   - Merged by id, never replaced wholesale, so an item being read locally is
 *     not undone by an in-flight response.
 */
import { useEffect, useRef } from "react";
import { get } from "../services/api";

const INTERVAL_MS = 30000;

export default function useNotificationPoll({ enabled, onMerge }) {
  const mergeRef = useRef(onMerge);
  mergeRef.current = onMerge;

  useEffect(() => {
    if (!enabled) return undefined;
    let timer = null;
    let cancelled = false;

    const tick = async () => {
      if (document.hidden || cancelled) return;
      try {
        const latest = await get("/notifications", { limit: 50 });
        if (!cancelled) mergeRef.current(latest);
      } catch {
        // A failed poll is not worth a toast. The next tick retries.
      }
    };

    const start = () => {
      if (timer) return;
      timer = setInterval(tick, INTERVAL_MS);
    };
    const stop = () => {
      clearInterval(timer);
      timer = null;
    };

    const onVisibility = () => {
      if (document.hidden) stop();
      else {
        tick();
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
