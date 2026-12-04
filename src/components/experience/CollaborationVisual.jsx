import React, { useEffect, useRef, useState } from "react";
import useMediaQuery from "../../hooks/useMediaQuery";

function StaticCollaboration() {
  return (
    <div className="collaboration-static">
      <span className="static-shadow" />
      <div className="static-stack">
        <i />
        <i />
        <i>
          <b />
          <em />
          <em />
          <em />
          <span />
          <span />
          <span />
        </i>
      </div>
      <span className="static-node node-one" />
      <span className="static-node node-two" />
      <span className="static-node node-three" />
      <span className="static-ring" />
      <span className="static-cube" />
    </div>
  );
}

export default function CollaborationVisual() {
  const root = useRef(null);
  const host = useRef(null);
  const reduced = useMediaQuery("(prefers-reduced-motion: reduce)");
  const [status, setStatus] = useState("static");
  useEffect(() => {
    const connection = navigator.connection;
    let dead = false;
    let dispose;
    let idle = 0;
    let timer = 0;
    let observer;
    let started = false;
    let failed = false;
    let generation = 0;
    setStatus("static");
    function staticOnly() {
      return (
        reduced ||
        connection?.saveData ||
        (navigator.deviceMemory && navigator.deviceMemory < 4)
      );
    }
    function teardown() {
      generation++;
      started = false;
      window.cancelIdleCallback?.(idle);
      clearTimeout(timer);
      dispose?.();
      dispose = undefined;
      setStatus("static");
    }
    function inView() {
      const bounds = root.current?.getBoundingClientRect();
      return bounds && bounds.bottom > 0 && bounds.top < window.innerHeight;
    }
    async function start() {
      if (dead || staticOnly() || document.hidden || !inView()) {
        started = false;
        return;
      }
      const current = generation;
      try {
        const { mountCollaborationScene } =
          await import("./collaborationScene");
        if (dead || staticOnly() || current !== generation) return;
        if (!inView() || document.hidden) {
          started = false;
          return;
        }
        dispose = mountCollaborationScene(host.current, {
          onReady: () => {
            if (!dead) setStatus("webgl");
          },
          onFailure: () => {
            if (!dead) {
              failed = true;
              teardown();
              setStatus("fallback");
            }
          },
        });
      } catch {
        if (!dead && current === generation) {
          failed = true;
          teardown();
          setStatus("fallback");
        }
      }
    }
    function queue() {
      if (started || dead || failed || staticOnly() || document.hidden) return;
      started = true;
      if ("requestIdleCallback" in window)
        idle = window.requestIdleCallback(start, { timeout: 1600 });
      else timer = window.setTimeout(start, 120);
    }
    function policyChanged() {
      if (staticOnly()) teardown();
      else {
        tabVisible();
      }
    }
    function tabVisible() {
      const bounds = root.current?.getBoundingClientRect();
      if (
        !document.hidden &&
        bounds &&
        bounds.bottom > 0 &&
        bounds.top < window.innerHeight
      )
        queue();
    }
    if ("IntersectionObserver" in window) {
      observer = new IntersectionObserver(([entry]) => {
        if (entry.isIntersecting) queue();
      });
      observer.observe(root.current);
    } else queue();
    connection?.addEventListener?.("change", policyChanged);
    document.addEventListener("visibilitychange", tabVisible);
    return () => {
      dead = true;
      observer?.disconnect();
      window.cancelIdleCallback?.(idle);
      clearTimeout(timer);
      connection?.removeEventListener?.("change", policyChanged);
      document.removeEventListener("visibilitychange", tabVisible);
      dispose?.();
    };
  }, [reduced]);
  return (
    <div
      ref={root}
      className="collaboration-visual"
      data-visual={status}
      aria-hidden="true"
    >
      <span className="visual-orbit orbit-outer" />
      <span className="visual-orbit orbit-inner" />
      <StaticCollaboration />
      <div ref={host} className="collaboration-canvas" />
      <span className="visual-caption">Ideas connect. Good work follows.</span>
    </div>
  );
}
