/**
 * initials.js — turn a full name into avatar letters.
 *
 * "Alex Morgan" -> "AM". Used by avatars, which show the first letter of each
 * word. Kept in one place so every avatar agrees.
 */
export default function initials(name = "") {
  return String(name)
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word[0].toUpperCase())
    .join("");
}
