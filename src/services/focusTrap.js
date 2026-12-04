/**
 * focusTrap.js — keyboard focus containment for the mobile drawer and dialogs.
 *
 * Keeps Tab/Shift+Tab inside an open overlay so keyboard and screen-reader users
 * cannot tab into the visually hidden page behind it.
 */
// Shared by dialogs and the mobile navigation drawer. Hidden/disabled controls
// must not become the first or last keyboard target.
export function focusableElements(container) {
  return [
    ...container.querySelectorAll(
      'a[href],button,input,textarea,select,[tabindex="0"]',
    ),
  ].filter(
    (element) =>
      !element.disabled &&
      element.tabIndex >= 0 &&
      !element.closest("[inert]") &&
      element.getClientRects().length > 0,
  );
}
export function trapFocus(event, container) {
  if (event.key !== "Tab" || !container) return;
  const nodes = focusableElements(container);
  const first = nodes[0],
    last = nodes[nodes.length - 1];
  if (!first) {
    event.preventDefault();
    container.focus();
  } else if (
    event.shiftKey &&
    (document.activeElement === first ||
      !nodes.includes(document.activeElement))
  ) {
    event.preventDefault();
    last.focus();
  } else if (
    !event.shiftKey &&
    (document.activeElement === last || !nodes.includes(document.activeElement))
  ) {
    event.preventDefault();
    first.focus();
  }
}
