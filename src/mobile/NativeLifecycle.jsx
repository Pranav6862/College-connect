import { useEffect } from "react";
import { isNative } from "./config.js";

export default function NativeLifecycle() {
  useEffect(() => {
    if (!isNative()) return;
    document.documentElement.classList.add("native-app");
    let gone = false;
    const listeners = [];
    async function listen(plugin, name, handler) {
      const handle = await plugin.addListener(name, handler);
      if (gone) await handle.remove();
      else listeners.push(handle);
    }
    async function mount() {
      const [{ App }, { Keyboard }, { StatusBar, Style }] = await Promise.all([
        import("@capacitor/app"),
        import("@capacitor/keyboard"),
        import("@capacitor/status-bar"),
      ]);
      if (gone) return;
      const { clearExpiredEvidence } = await import("./files.js");
      await clearExpiredEvidence().catch(() => {});
      if (gone) return;
      await listen(App, "backButton", ({ canGoBack }) => {
        const dialog = document.querySelector('[role="dialog"]');
        if (dialog) {
          dialog.querySelector('button[aria-label="Close dialog"]')?.click();
          return;
        }
        const close = document.querySelector(".sidebar-close");
        if (close && close.getClientRects().length) close.click();
        else if (canGoBack) window.history.back();
        else App.minimizeApp().catch(() => {});
      });
      await listen(Keyboard, "keyboardWillShow", () =>
        document.documentElement.classList.add("native-keyboard"),
      );
      await listen(Keyboard, "keyboardWillHide", () =>
        document.documentElement.classList.remove("native-keyboard"),
      );
      await StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
    }
    mount().catch(() =>
      console.warn(
        "Native lifecycle setup unavailable; device verification required.",
      ),
    );
    return () => {
      gone = true;
      listeners.forEach((handle) => handle.remove());
      document.documentElement.classList.remove(
        "native-app",
        "native-keyboard",
      );
    };
  }, []);
  return null;
}
