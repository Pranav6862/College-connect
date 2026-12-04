import { apiUrl, isNative } from "../mobile/config.js";
import React, { useState } from "react";
import { remove, previewSession, downloadEvidence } from "../services/api";
export default function EvidenceFiles({ files = [], own = false }) {
  const [deleted, setDeleted] = useState([]),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(null);
  return (
    <>
      {files
        .filter((f) => !deleted.includes(f.id))
        .map((file) => (
          <div className="list-row" key={file.id}>
            <a
              className="text-link"
              href={isNative() ? "#" : apiUrl(`/files/${file.id}`)}
              download
              onClick={async (e) => {
                if (!isNative() && !previewSession()) return;
                e.preventDefault();
                setError("");
                try {
                  await downloadEvidence(file.id, file.original_name);
                } catch (error) {
                  setError(error.message);
                }
              }}
            >
              {file.original_name}
            </a>
            {own && (
              <button
                className="text-link"
                disabled={busy === file.id}
                onClick={async () => {
                  setBusy(file.id);
                  setError("");
                  try {
                    await remove(`/files/${file.id}`);
                    setDeleted((ids) => [...ids, file.id]);
                  } catch (e) {
                    setError(e.message);
                  } finally {
                    setBusy(null);
                  }
                }}
                aria-label={`Remove ${file.original_name}`}
              >
                Remove
              </button>
            )}
          </div>
        ))}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
