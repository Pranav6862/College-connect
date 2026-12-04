import { useEffect } from "react";
let locks = 0;
let originalOverflow = "";
// Shared by drawers and dialogs so opening a dialog from the drawer cannot
// prematurely unlock scrolling when the drawer cleans up.
export default function useBodyScrollLock(active) {
  useEffect(() => {
    if (!active) return;
    if (locks++ === 0) {
      originalOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    }
    return () => {
      if (--locks === 0) document.body.style.overflow = originalOverflow;
    };
  }, [active]);
}
