import React, { useState } from "react";
import { Modal } from "./UI";
import { Button } from "./ui/button";

export default function ConfirmationDialog({
  title,
  children,
  confirmLabel,
  onConfirm,
  onClose,
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function confirm() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await onConfirm();
      onClose();
    } catch (failure) {
      setError(
        failure.message || "Could not save this change. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      title={title}
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      {children}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="modal-actions">
        <Button  variant="secondary" disabled={busy} onClick={onClose}>
          Cancel
        </Button>
        <Button  disabled={busy} onClick={confirm}>
          {busy ? "Saving…" : confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}
