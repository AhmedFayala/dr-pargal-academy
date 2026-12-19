/**
 * Security gate for the API base URL: https everywhere, plain http only for
 * the emulator's host-loopback mapping (10.0.2.2) and loopback hosts.
 */
export function assertSafeBaseUrl(value: string): string {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error("API base URL is not a valid URL");
  }
  const loopback =
    parsed.hostname === "localhost" ||
    parsed.hostname === "127.0.0.1" ||
    parsed.hostname === "10.0.2.2";
  if (parsed.protocol === "https:") return value.replace(/\/+$/, "");
  if (parsed.protocol === "http:" && loopback) return value.replace(/\/+$/, "");
  throw new Error("API base URL must use https; http is allowed only for loopback/emulator hosts");
}

export const DEFAULT_EMULATOR_API_BASE = "http://10.0.2.2:18080";
