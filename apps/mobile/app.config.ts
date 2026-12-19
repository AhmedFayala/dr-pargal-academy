import type { ConfigContext, ExpoConfig } from "expo/config";
import { dashboardTokens } from "@dr-pargal/design-tokens";
import appJson from "./app.json";

const DEFAULT_EMULATOR_API_BASE = "http://10.0.2.2:18080";

function isLoopbackHost(hostname: string): boolean {
  return (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "10.0.2.2" ||
    hostname === "::1" ||
    hostname === "[::1]"
  );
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
      if (isLoopbackHost(parsed.hostname)) {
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
        backgroundColor: dashboardTokens.light.bg,
        foregroundImage: "./assets/adaptive-icon.png",
        monochromeImage: "./assets/adaptive-icon.png",
      },
    },
    plugins: [
      [
        "expo-splash-screen",
        {
          backgroundColor: dashboardTokens.dark.bg,
          image: "./assets/splash-icon.png",
          imageWidth: 120,
        },
      ],
      "expo-secure-store",
    ],
    extra: {
      apiBaseUrl: resolveBuildApiBaseUrl(),
    },
  } as ExpoConfig;
}
