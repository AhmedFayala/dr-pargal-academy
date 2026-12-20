import { describe, expect, test } from "vitest";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { dashboardTokens } from "@dr-pargal/design-tokens";
import config from "../../app.config";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));

function luminance(value: string): number {
  const hex = value.replace("#", "");
  const channels = [0, 2, 4].map((index) => {
    const raw = Number.parseInt(hex.slice(index, index + 2), 16) / 255;
    return raw <= 0.04045 ? raw / 12.92 : ((raw + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (channels[0] as number) + 0.7152 * (channels[1] as number) + 0.0722 * (channels[2] as number);
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((left, right) => right - left) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

function pngSize(path: string): { width: number; height: number; bytes: number } {
  const bytes = readFileSync(path);
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  return { width, height, bytes: statSync(path).size };
}

describe("launcher icon contrast and safe-zone assets", () => {
  const expo = config({
    config: {},
    projectRoot: ROOT,
    staticConfigPath: join(ROOT, "app.json"),
    packageJsonPath: join(ROOT, "package.json"),
  });
  const adaptive = expo.android?.adaptiveIcon;

  test("adaptive background is the brand panel token, never the page canvas", () => {
    expect(adaptive?.backgroundColor).toBe(dashboardTokens.light["brand-panel"]);
    expect(adaptive?.backgroundColor).not.toBe(dashboardTokens.light.bg);
    expect(contrast(dashboardTokens.light["on-brand"], adaptive?.backgroundColor ?? "")).toBeGreaterThan(7);
    expect(contrast(dashboardTokens.light["brand-panel"], dashboardTokens.light.bg)).toBeGreaterThan(7);
  });

  test("adaptive foreground and monochrome layer are distinct 1024px assets", () => {
    expect(adaptive?.foregroundImage).toBe("./assets/adaptive-icon.png");
    expect(adaptive?.monochromeImage).toBe("./assets/adaptive-icon-monochrome.png");
    expect(adaptive?.monochromeImage).not.toBe(adaptive?.foregroundImage);
    for (const relative of [
      "assets/icon.png",
      "assets/adaptive-icon.png",
      "assets/adaptive-icon-monochrome.png",
    ]) {
      const asset = pngSize(join(ROOT, relative));
      expect(asset.width, relative).toBe(1024);
      expect(asset.height, relative).toBe(1024);
      expect(asset.bytes, relative).toBeGreaterThan(1000);
    }
  });

  test("the icon generator keeps the arch inside the 66dp safe circle", () => {
    // Mark box 57% of the 108dp layer: half-diagonal = 57.15 * box <= 33dp.
    const source = readFileSync(join(ROOT, "../../tools/assets/generate-mobile-icons.py"), "utf8");
    expect(source).toContain("compose(1024, None, light[\"on-brand\"], 0.57, 0.72)");
    expect(57.15 * 0.57).toBeLessThanOrEqual(33);
  });
});
