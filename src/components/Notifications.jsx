import React, { useEffect, useRef, useState } from "react";
import { Bell, CheckCheck } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { Button } from "./ui/button";

export default function Notifications({ items, update, saving, dismissKey }) {
  const [open, setOpen] = useState(false);
  const container = useRef(null);
  const trigger = useRef(null);
  const location = useLocation();
  const navigate = useNavigate();
  const unread = items.filter((item) => !item.read).length;
  useEffect(() => setOpen(false), [location.key, dismissKey]);
  useEffect(() => {
    if (!open) return;
    const dismiss = (event) => {
      if (!container.current?.contains(event.target)) setOpen(false);
    };
    const keyboard = (event) => {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", keyboard);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", keyboard);
    };
  }, [open]);
  async function read(item) {
    try {
      if (!item.read)
        await update("notifications", (current) =>
          current.map((n) => (n.id === item.id ? { ...n, read: true } : n)),
        );
      setOpen(false);
      navigate(
        item.path ||
          (item.text.includes("Open Library")
            ? "/teams"
            : "/applications?tab=invitations"),
      );
    } catch {
      // The shared write handler reports the failure. Keep the item available.
    }
  }
  return (
    <div className="notification-wrap" ref={container}>
      <Button
        ref={trigger}
         variant="ghost" className="icon-button notification-button"
        aria-label="Notifications"
        aria-expanded={open}
        aria-controls="workspace-notifications"
        onClick={() => setOpen((value) => !value)}
      >
        <Bell size={19} />
        {unread > 0 && <i />}
      </Button>
      {open && (
        <section
          id="workspace-notifications"
          className="notification-popover"
          aria-label="Notifications"
        >
          <div className="section-heading">
            <h3>
              Notifications{" "}
              {unread > 0 && <span className="count">{unread}</span>}
            </h3>
            <button
               className="text-link"
              disabled={!unread || saving}
              onClick={() => {
                const result = update("notifications", (current) =>
                  current.map((item) => ({ ...item, read: true })),
                );
                result?.catch(() => {});
              }}
            >
              <CheckCheck size={14} /> Mark all read
            </button>
          </div>
          {items.length ? (
            <div className="notification-list">
              {items.map((item) => (
                <button
                  className={`notification-entry ${item.read ? "read" : ""}`}
                  key={item.id}
                  disabled={saving}
                  onClick={() => read(item)}
                >
                  {!item.read && <i />}
                  <span>{item.text}</span>
                </button>
              ))}
            </div>
          ) : (
            <div className="notification-empty">
              <Bell size={24} />
              <strong>You’re all caught up</strong>
              <p>Project and team updates will appear here.</p>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
