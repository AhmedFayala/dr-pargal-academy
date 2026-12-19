import { createRequire } from "node:module";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const require = createRequire(import.meta.url);
const pluginPath = join(ROOT, "apps/mobile/plugins/with-release-signing.js");
const plugin = require(pluginPath) as {
  applyToBuildGradle: (source: string) => string;
  applyGradleProperties: (
    properties: Array<{ type: string; key?: string; value?: string }>,
  ) => Array<{ type: string; key?: string; value?: string }>;
  RELEASE_ENV: string[];
};

const TEMPLATE = `apply plugin: "com.android.application"
apply plugin: "org.jetbrains.kotlin.android"
apply plugin: "com.facebook.react"

android {
    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            // Caution! In production, you need to generate your own keystore file.
            // see https://reactnative.dev/docs/signed-apk-android.
            signingConfig signingConfigs.debug
        }
    }
}
`;

describe("release signing config (ADR-0038)", () => {
  test("release variant points at the external release keystore and never the debug key", () => {
    const out = plugin.applyToBuildGradle(TEMPLATE);
    expect(out).toContain("signingConfig signingConfigs.release");
    const releaseTail = out.slice(out.indexOf("        release {", out.indexOf("    buildTypes {")));
    expect(releaseTail).not.toContain("signingConfig signingConfigs.debug");
    expect(releaseTail).toContain("signingConfig signingConfigs.release");
    expect(out).toContain('System.getenv("DPA_RELEASE_KEYSTORE_PATH")');
    expect(out).toContain('System.getenv("DPA_RELEASE_KEYSTORE_PASSWORD")');
    expect(out).toContain('System.getenv("DPA_RELEASE_KEY_PASSWORD")');
    expect(out).toContain("Release build requires environment variable");
    expect(out).toContain('System.getenv("DPA_RELEASE_KEY_ALIAS") ?: "drpargal"');
    expect(out).toContain('System.getenv("DPA_RELEASE_KEYSTORE_TYPE") ?: "PKCS12"');
    // Debug variant keeps its debug signing config for emulator/debug builds.
    expect(out).toContain("        debug {\n            signingConfig signingConfigs.debug");
  });

  test("refuses a template whose release block shape changed instead of leaving the debug key", () => {
    expect(() => plugin.applyToBuildGradle("apply plugin: \"com.android.application\"\n")).toThrow(
      /release signing block not found/,
    );
  });

  test("size properties use the Expo gradle-properties key field", () => {
    const input = [
      { type: "property", key: "hermesEnabled", value: "true" },
      { type: "property", key: "android.enableMinifyInReleaseBuilds", value: "false" },
    ];
    const out = plugin.applyGradleProperties(input);
    expect(out).toContainEqual({ type: "property", key: "android.enableBundleCompression", value: "true" });
    expect(out).toContainEqual({ type: "property", key: "android.enableShrinkResourcesInReleaseBuilds", value: "true" });
    expect(out).toContainEqual({ type: "property", key: "android.enableMinifyInReleaseBuilds", value: "true" });
    expect(out).toHaveLength(4);
    expect(out.some((item) => item.type === "property" && (item as { name?: string }).name !== undefined)).toBe(false);
  });

  test("plugin is registered in app config and the build script refuses CI", () => {
    const appConfig = readFileSync(join(ROOT, "apps/mobile/app.config.ts"), "utf8");
    expect(appConfig).toContain('"./plugins/with-release-signing"');
    const scriptPath = join(ROOT, "apps/mobile/scripts/build-release.sh");
    const script = readFileSync(scriptPath, "utf8");
    expect(script).toContain("refusing release signing in CI");
    expect(script).toContain("DPA_RELEASE_KEYSTORE_PATH");
    expect(script).toContain("assembleRelease");
    expect(statSync(scriptPath).mode & 0o111).not.toBe(0);
    // The repository never carries a keystore, passphrase, or env file.
    expect(script).not.toMatch(/storePassword\s*=/);
    expect(plugin.RELEASE_ENV).toEqual([
      "DPA_RELEASE_KEYSTORE_PATH",
      "DPA_RELEASE_KEYSTORE_PASSWORD",
      "DPA_RELEASE_KEY_PASSWORD",
    ]);
  });
});
