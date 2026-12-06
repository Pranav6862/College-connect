/**
 * ScoreCoverage.jsx — say how much evidence a compatibility score rests on.
 *
 * A score is a weighted blend of five factors, but any factor with no data is
 * dropped and the remaining weights are rescaled. Two candidates showing "0.20"
 * may therefore have been measured on different factors and are not directly
 * comparable. The backend already reports which weights were used; this badge
 * puts that in front of the reader instead of letting the ranked list imply
 * more than the maths supports.
 */
import React from "react";

export const TOTAL_FACTORS = 5;

export function coverage(match) {
  const used = Object.keys(match?.weights || {}).length;
  // The backend owns the factor list and now reports its length; fall back to
  // the constant only if an older payload arrives without it.
  const total = match?.factorTotal || TOTAL_FACTORS;
  return {
    used,
    total,
    thin: used <= 2,
    partial: used > 2 && used < total,
  };
}

export function ScoreCoverage({ match }) {
  const { used, total, thin, partial } = coverage(match);
  if (!match) return null;
  const level = thin ? "thin" : partial ? "partial" : "full";
  const label =
    level === "full"
      ? `Based on all ${total} factors`
      : `Based on ${used} of ${total} factors`;
  const title =
    level === "full"
      ? "Every factor had data, so this score is directly comparable."
      : "Some factors had no data and were left out. This score is not directly comparable with a score that used different factors.";
  return (
    <span className={`score-coverage score-coverage-${level}`} title={title}>
      {label}
    </span>
  );
}

export default ScoreCoverage;
