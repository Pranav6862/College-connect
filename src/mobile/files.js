import { Filesystem, Directory } from "@capacitor/filesystem";
import { FileTransfer } from "@capacitor/file-transfer";
import { Share } from "@capacitor/share";
import { apiUrl } from "./config.js";

// Download through native storage rather than copying large base64 data across
// the JS bridge. Cookie-jar parity with auth is a mandatory device release gate.
export async function downloadNativeEvidence(id, originalName) {
  if (!Number.isSafeInteger(Number(id)) || Number(id) <= 0)
    throw new Error("Invalid file identifier");
  const name =
    String(originalName || "document")
      .replace(/[^a-zA-Z0-9._-]/g, "_")
      .slice(-100) || "document";
  const path = `cc-evidence-${crypto.randomUUID()}-${name}`;
  const { uri } = await Filesystem.getUri({ directory: Directory.Cache, path });
  try {
    await FileTransfer.downloadFile({ url: apiUrl(`/files/${id}`), path: uri });
    if (!(await Share.canShare()).value)
      throw new Error("Sharing is unavailable on this device");
    await Share.share({
      title: name,
      files: [uri],
      dialogTitle: "Save or share document",
    });
    // Do not immediately delete a successful share: the recipient may still be
    // reading its granted URI. Cleanup is deferred to a later app startup.
  } catch (error) {
    await Filesystem.deleteFile({ directory: Directory.Cache, path }).catch(
      () => {},
    );
    throw error;
  }
}

export async function clearExpiredEvidence() {
  const { files } = await Filesystem.readdir({
    directory: Directory.Cache,
    path: "",
  });
  const cutoff = Date.now() - 60 * 60 * 1000;
  await Promise.all(
    files
      .filter(
        (file) =>
          file.name.startsWith("cc-evidence-") &&
          file.mtime &&
          file.mtime < cutoff,
      )
      .map((file) =>
        Filesystem.deleteFile({
          directory: Directory.Cache,
          path: file.name,
        }).catch(() => {}),
      ),
  );
}

export async function purgeEvidenceCache() {
  const { files } = await Filesystem.readdir({
    directory: Directory.Cache,
    path: "",
  });
  await Promise.all(
    files
      .filter((file) => file.name.startsWith("cc-evidence-"))
      .map((file) =>
        Filesystem.deleteFile({ directory: Directory.Cache, path: file.name }),
      ),
  );
}
