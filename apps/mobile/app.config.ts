import type { ConfigContext, ExpoConfig } from "expo/config";
import { dashboardTokens } from "@dr-pargal/design-tokens";
import appJson from "./app.json";

const DEFAULT_EMULATOR_API_BASE = "http://10.0.2.2:18080";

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

/** Mirrors src/api/base-url.ts `isLoopbackHost` (Expo loads this config without TS imports). */
function isLoopbackHost(hostname: string): boolean {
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

function isUnspecifiedHost(hostname: string): boolean {
  const host = normalizedHost(hostname);
  if (host === "::") return true;
  const mapped = ipv4MappedOctets(host);
  if (mapped !== null) return mapped[0] === 0;
  const v4 = parseIpv4(host);
  return v4 !== null && v4[0] === 0;
}

/**
 * Build-time API base URL gate. Expo evaluates this config in Node and its
 * loader does not follow local TypeScript imports, so the small gate lives
 * here and mirrors src/api/base-url.ts (both covered by tests). A production
 * config without EXPO_PUBLIC_API_BASE_URL embeds null (never the cleartext
 * emulator default) and the release runtime refuses it at boot; an insecure or
 * loopback URL supplied to production throws here.
 */
function resolveBuildApiBaseUrl(): string | null {
  const configured = process.env.EXPO_PUBLIC_API_BASE_URL?.trim();
  const production = process.env.NODE_ENV === "production";
  if (configured !== undefined && configured.length > 0) {
    let parsed: URL;
    try {
      parsed = new URL(configured);
    } catch {
      throw new Error("API base URL is not a valid URL");
    }
    if (production) {
      if (parsed.protocol !== "https:") {
        throw new Error("API base URL must use https in release builds");
      }
      if (isLoopbackHost(parsed.hostname) || isUnspecifiedHost(parsed.hostname)) {
        throw new Error(
          "API base URL must not point to a loopback or emulator host in release builds",
        );
      }
    } else if (!(parsed.protocol === "https:" || (parsed.protocol === "http:" && isLoopbackHost(parsed.hostname)))) {
      throw new Error("API base URL must use https; http is allowed only for loopback/emulator hosts");
    }
    return configured.replace(/\/+$/, "");
  }
  // Production embeds no fallback; the runtime refuses a null URL at boot.
  if (production) return null;
  return DEFAULT_EMULATOR_API_BASE;
}

/**
 * Native splash and adaptive-icon colours come from the same dashboard token
 * package the app renders with; no colour value is written here.
 */
export default function config({ config }: ConfigContext): ExpoConfig {
  return {
    ...appJson.expo,
    ...config,
    android: {
      ...appJson.expo.android,
      ...config.android,
      adaptiveIcon: {
        // Brand panel + cream arch: 9.61:1 arch contrast and the arch sits
        // inside Android's 66dp safe circle (see tools/assets/generate-mobile-icons.py).
        backgroundColor: dashboardTokens.light["brand-panel"],
        foregroundImage: "./assets/adaptive-icon.png",
        monochromeImage: "./assets/adaptive-icon-monochrome.png",
      },
    },
    plugins: [
      "./plugins/with-release-signing",
      [
        "expo-splash-screen",
        {
          backgroundColor: dashboardTokens.light.bg,
          image: "./assets/splash-icon-light.png",
          imageWidth: 140,
          dark: {
            backgroundColor: dashboardTokens.dark.bg,
            image: "./assets/splash-icon-dark.png",
          },
        },
      ],
      "./plugins/with-window-background",
      "expo-secure-store",
    ],
    extra: {
      apiBaseUrl: resolveBuildApiBaseUrl(),
    },
  } as ExpoConfig;
}
