import React from "react";

// CSS only: small reusable depth accent; never imports the WebGL scene.
export default function DepthMark({ className = "" }) {
  return (
    <span className={`depth-mark ${className}`} aria-hidden="true">
      <i />
      <i />
      <i>
        <b />
        <b />
        <b />
      </i>
      <em />
    </span>
  );
}
