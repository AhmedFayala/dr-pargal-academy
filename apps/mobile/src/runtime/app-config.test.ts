import { describe, expect, test } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const appJson = JSON.parse(
  readFileSync(fileURLToPath(new URL("../../app.json", import.meta.url)), "utf8"),
) as {
  expo: {
    android: {
      permissions?: string[];
      blockedPermissions?: string[];
    };
  };
};

describe("Android permission policy", () => {
  test("only INTERNET is declared and every unused merged permission is blocked explicitly", () => {
    expect(appJson.expo.android.permissions).toEqual(["android.permission.INTERNET"]);
    const blocked = appJson.expo.android.blockedPermissions ?? [];
    for (const permission of [
      "android.permission.ACCESS_LOCAL_NETWORK",
      "android.permission.READ_EXTERNAL_STORAGE",
      "android.permission.SYSTEM_ALERT_WINDOW",
      "android.permission.USE_BIOMETRIC",
      "android.permission.USE_FINGERPRINT",
      "android.permission.VIBRATE",
      "android.permission.WRITE_EXTERNAL_STORAGE",
      "com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE",
    ]) {
      expect(blocked, permission).toContain(permission);
    }
    expect(blocked).not.toContain("android.permission.INTERNET");
  });

  test("the production app config embeds no URL fallback and release boot refuses it", async () => {
    const { runtimeApiBaseUrlFrom } = await import("../api/base-url");
    const previousNodeEnv = process.env.NODE_ENV;
    const previousBase = process.env.EXPO_PUBLIC_API_BASE_URL;
    try {
      process.env.NODE_ENV = "production";
      delete (process.env as Record<string, string | undefined>).EXPO_PUBLIC_API_BASE_URL;
      const { default: config } = await import("../../app.config");
      const missing = config({ config: {} } as never) as { extra?: { apiBaseUrl?: string | null } };
      expect(missing.extra?.apiBaseUrl).toBeNull();
      expect(() => runtimeApiBaseUrlFrom(missing.extra?.apiBaseUrl, false)).toThrow(
        /API base URL is required/,
      );
      process.env.EXPO_PUBLIC_API_BASE_URL = "https://staging.ahmedsaleh.pro";
      const result = config({ config: {} } as never) as { extra?: { apiBaseUrl?: string } };
      expect(result.extra?.apiBaseUrl).toBe("https://staging.ahmedsaleh.pro");
      process.env.EXPO_PUBLIC_API_BASE_URL = "http://10.0.2.2:18080";
      expect(() => config({ config: {} } as never)).toThrow();
      for (const variant of [
        "https://127.0.0.2",
        "https://0.0.0.0",
        "https://localhost.",
        "https://api.localhost",
        "https://[::]",
        "https://[::ffff:127.0.0.1]",
        "https://10.0.2.2",
      ]) {
        process.env.EXPO_PUBLIC_API_BASE_URL = variant;
        expect(() => config({ config: {} } as never), variant).toThrow();
      }
      process.env.NODE_ENV = "development";
      process.env.EXPO_PUBLIC_API_BASE_URL = "http://127.0.0.2:18090";
      const devLoopback = config({ config: {} } as never) as { extra?: { apiBaseUrl?: string } };
      expect(devLoopback.extra?.apiBaseUrl).toBe("http://127.0.0.2:18090");
      process.env.EXPO_PUBLIC_API_BASE_URL = "http://0.0.0.0:18090";
      expect(() => config({ config: {} } as never)).toThrow();
    } finally {
      if (previousNodeEnv === undefined)
        delete (process.env as Record<string, string | undefined>).NODE_ENV;
      else process.env.NODE_ENV = previousNodeEnv;
      if (previousBase === undefined)
        delete (process.env as Record<string, string | undefined>).EXPO_PUBLIC_API_BASE_URL;
      else process.env.EXPO_PUBLIC_API_BASE_URL = previousBase;
    }
  });
});
