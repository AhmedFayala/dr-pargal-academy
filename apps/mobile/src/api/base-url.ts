/**
 * Security gate for the API base URL: https everywhere, plain http only for
 * the emulator's host-loopback mapping (10.0.2.2) and loopback hosts in
 * development. Release builds require an explicit https, non-loopback URL.
 */
function normalizedHost(hostname: string): string {
  const lower = hostname.toLowerCase();
  return lower.startsWith("[") && lower.endsWith("]") ? lower.slice(1, -1) : lower;
}

function parseIpv4(host: string): number[] | null {
  const parts = host.split(".");
  if (parts.length !== 4) return null;
  const octets: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const value = Number.parseInt(part, 10);
    if (value > 255) return null;
    octets.push(value);
  }
  return octets;
}

function ipv4MappedOctets(host: string): number[] | null {
  if (!host.startsWith("::ffff:")) return null;
  const tail = host.slice("::ffff:".length);
  const hex = /^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(tail);
  if (hex !== null) {
    const hi = Number.parseInt(hex[1] as string, 16);
    const lo = Number.parseInt(hex[2] as string, 16);
    return [(hi >> 8) & 0xff, hi & 0xff, (lo >> 8) & 0xff, lo & 0xff];
  }
  return parseIpv4(tail);
}

/** Loopback, localhost and emulator host forms, including IPv4-mapped IPv6. */
export function isLoopbackHost(hostname: string): boolean {
  const host = normalizedHost(hostname);
  if (
    host === "localhost" ||
    host === "localhost." ||
    host.endsWith(".localhost") ||
    host.endsWith(".localhost.")
  ) {
    return true;
  }
  if (host === "10.0.2.2") return true;
  if (host === "::1") return true;
  const mapped = ipv4MappedOctets(host);
  if (mapped !== null) return mapped[0] === 127;
  const v4 = parseIpv4(host);
  return v4 !== null && v4[0] === 127;
}

/** Unspecified/this-network addresses (0.0.0.0/8, :: and mapped 0/8). */
export function isUnspecifiedHost(hostname: string): boolean {
  const host = normalizedHost(hostname);
  if (host === "::") return true;
  const mapped = ipv4MappedOctets(host);
  if (mapped !== null) return mapped[0] === 0;
  const v4 = parseIpv4(host);
  return v4 !== null && v4[0] === 0;
}

export function assertSafeBaseUrl(value: string): string {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error("API base URL is not a valid URL");
  }
  if (parsed.protocol === "https:") return value.replace(/\/+$/, "");
  if (parsed.protocol === "http:" && isLoopbackHost(parsed.hostname)) {
    return value.replace(/\/+$/, "");
  }
  throw new Error("API base URL must use https; http is allowed only for loopback/emulator hosts");
}

/** Release builds never accept http, loopback, unspecified or emulator hosts. */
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
  if (isLoopbackHost(parsed.hostname) || isUnspecifiedHost(parsed.hostname)) {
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
