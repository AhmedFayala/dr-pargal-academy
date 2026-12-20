import { describe, expect, test } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import config from "../../app.config";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));

describe("native splash follows the same launch geometry in both themes", () => {
  const expo = config({
    config: {},
    projectRoot: ROOT,
    staticConfigPath: join(ROOT, "app.json"),
    packageJsonPath: join(ROOT, "package.json"),
  });
  const splash = expo.plugins?.find(
    (plugin): plugin is [string, Record<string, unknown>] =>
      Array.isArray(plugin) && plugin[0] === "expo-splash-screen",
  )?.[1];

  test("light and dark use their own background and splash mark", () => {
    expect(splash?.backgroundColor).toBe("#F7F4ED");
    expect(splash?.image).toBe("./assets/splash-icon-light.png");
    const dark = splash?.dark as Record<string, unknown> | undefined;
    expect(dark?.backgroundColor).toBe("#0C1211");
    expect(dark?.image).toBe("./assets/splash-icon-dark.png");
    expect(splash?.imageWidth).toBe(140);
  });

  test("both splash marks exist as 512px assets and the legacy image is gone", () => {
    for (const name of ["splash-icon-light.png", "splash-icon-dark.png"]) {
      const bytes = readFileSync(join(ROOT, "assets", name));
      expect(bytes.readUInt32BE(16)).toBe(512);
      expect(bytes.readUInt32BE(20)).toBe(512);
    }
    expect(() => readFileSync(join(ROOT, "assets", "splash-icon.png"))).toThrow();
  });
});
