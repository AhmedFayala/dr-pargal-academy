/**
 * Security gate for the API base URL: https everywhere, plain http only for
 * the emulator's host-loopback mapping (10.0.2.2) and loopback hosts in
 * development. Release builds require an explicit https, non-loopback URL.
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
    parsed.hostname === "10.0.2.2" ||
    parsed.hostname === "::1" ||
    parsed.hostname === "[::1]";
  if (parsed.protocol === "https:") return value.replace(/\/+$/, "");
  if (parsed.protocol === "http:" && loopback) return value.replace(/\/+$/, "");
  throw new Error("API base URL must use https; http is allowed only for loopback/emulator hosts");
}

/** Release builds never accept http, loopback or the emulator host mapping. */
export function assertReleaseBaseUrl(value: string): string {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error("API base URL is not a valid URL");
  }
  if (parsed.protocol !== "https:") {
    throw new Error("API base URL must use https in release builds");
  }
  const loopback =
    parsed.hostname === "localhost" ||
    parsed.hostname === "127.0.0.1" ||
    parsed.hostname === "10.0.2.2" ||
    parsed.hostname === "::1" ||
    parsed.hostname === "[::1]";
  if (loopback) {
    throw new Error("API base URL must not point to a loopback or emulator host in release builds");
  }
  return value.replace(/\/+$/, "");
}

export const DEFAULT_EMULATOR_API_BASE = "http://10.0.2.2:18080";

/**
 * Build-time URL resolution used by app.config.ts. Production builds without
 * EXPO_PUBLIC_API_BASE_URL fail during config evaluation, so a release bundle
 * can never silently inherit the cleartext emulator default.
 */
export function resolveBuildApiBaseUrl(
  env: Record<string, string | undefined>,
  isProduction: boolean,
): string | null {
  const configured = env.EXPO_PUBLIC_API_BASE_URL?.trim();
  if (configured !== undefined && configured.length > 0) {
    return isProduction ? assertReleaseBaseUrl(configured) : assertSafeBaseUrl(configured);
  }
  // Production keeps null: no emulator default is ever embedded in a release
  // config; runtimeApiBaseUrlFrom refuses null outside development and fails
  // at boot before an API client can be constructed.
  if (isProduction) return null;
  return DEFAULT_EMULATOR_API_BASE;
}

/**
 * Runtime base URL gate used by the app services factory. The emulator default
 * exists only in a development build; a release build with a missing or
 * non-HTTPS/loopback URL fails at boot instead of sending credentials there.
 */
export function runtimeApiBaseUrlFrom(
  configured: string | null | undefined,
  isDev: boolean,
): string {
  const value = configured?.trim();
  if (value !== undefined && value.length > 0) {
    return isDev ? assertSafeBaseUrl(value) : assertReleaseBaseUrl(value);
  }
  if (isDev) return DEFAULT_EMULATOR_API_BASE;
  throw new Error("API base URL is required for release builds");
}
