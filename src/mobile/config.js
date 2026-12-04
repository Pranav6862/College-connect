import { Capacitor } from "@capacitor/core";

export const isNative = () => Capacitor.isNativePlatform();
export function validateApiOrigin(value) {
  if (!value)
    throw new Error(
      "Mobile server is not configured. Set VITE_NATIVE_API_ORIGIN to your deployed HTTPS API origin and rebuild the app.",
    );
  const url = new URL(value);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== "/"
  )
    throw new Error(
      "Mobile API must be an HTTPS origin without credentials, path, query or fragment.",
    );
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".test") ||
    host.endsWith(".invalid") ||
    /^\d+(\.\d+){3}$/.test(host) ||
    host.endsWith(".example") ||
    host === "example.com" ||
    host.endsWith(".example.com") ||
    /^(127\.|0\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(
      host,
    ) ||
    host.includes(":")
  )
    throw new Error(
      "Use a public deployed HTTPS API hostname, not a loopback/private/example address.",
    );
  return url.origin;
}
export function apiUrl(path) {
  if (!path.startsWith("/") || path.startsWith("//") || path.includes("\\"))
    throw new Error("Invalid API path");
  return (
    (isNative()
      ? validateApiOrigin(import.meta.env?.VITE_NATIVE_API_ORIGIN)
      : "") +
    "/api" +
    path
  );
}
