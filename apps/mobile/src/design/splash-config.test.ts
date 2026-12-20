import { describe, expect, test } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { AndroidConfig } from "expo/config-plugins";
import { dashboardTokens } from "@dr-pargal/design-tokens";
import config from "../../app.config";
import { LAUNCH_GEOMETRY } from "./launch-motion";
import {
  alphaBounds,
  colorDistance,
  countExactOpaque,
  pixelAt,
  readPng,
  rgbToHex,
  type PngImage,
} from "../test/png";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const requirePlugin = createRequire(import.meta.url);

type StyleItem = { $: { name: string }; _?: string };
type StyleGroup = { $: { name: string; parent?: string }; item?: StyleItem[] };
type StylesXml = { resources: { style?: StyleGroup[] } };

type WindowBackgroundPlugin = (config: Record<string, unknown>) => {
  mods: {
    android: {
      styles: (config: { modResults: StylesXml }) => Promise<{ modResults: StylesXml }>;
    };
  };
};

// The tracked Expo config plugin is CommonJS (loaded by `expo prebuild`).
const withWindowBackground = requirePlugin(
  "../../plugins/with-window-background.js",
) as WindowBackgroundPlugin;

const STYLES_FIXTURE = join(ROOT, "src/design/fixtures/styles.xml");

async function readFixture(): Promise<StylesXml> {
  return (await AndroidConfig.Styles.readStylesXMLAsync({
    path: STYLES_FIXTURE,
  })) as unknown as StylesXml;
}

async function executePlugin(xml: StylesXml): Promise<StylesXml> {
  const pluginConfig = withWindowBackground({
    name: "pro.ahmedsaleh.drpargal",
    slug: "dr-pargal-academy",
  });
  const result = await pluginConfig.mods.android.styles({ modResults: xml });
  return result.modResults;
}

function appThemeItems(xml: StylesXml): Record<string, string | undefined> {
  const theme = (xml.resources.style ?? []).find((style) => style.$.name === "AppTheme");
  return Object.fromEntries((theme?.item ?? []).map((item) => [item.$.name, item._]));
}

function hexRgb(hex: string): [number, number, number] {
  const value = hex.replace("#", "");
  return [
    Number.parseInt(value.slice(0, 2), 16),
    Number.parseInt(value.slice(2, 4), 16),
    Number.parseInt(value.slice(4, 6), 16),
  ];
}

function luminance(rgb: readonly number[]): number {
  const channels = rgb.slice(0, 3).map((value) => {
    const raw = (value as number) / 255;
    return raw <= 0.04045 ? raw / 12.92 : ((raw + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (channels[0] as number) + 0.7152 * (channels[1] as number) + 0.0722 * (channels[2] as number);
}

function contrast(a: readonly number[], b: readonly number[]): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((left, right) => right - left) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

function alphaMismatchCount(a: PngImage, b: PngImage): number {
  if (a.width !== b.width || a.height !== b.height) return Number.POSITIVE_INFINITY;
  let mismatches = 0;
  for (let i = 3; i < a.data.length; i += 4) {
    if (a.data[i] !== b.data[i]) mismatches += 1;
  }
  return mismatches;
}

const LIGHT_SPLASH = readPng(readFileSync(join(ROOT, "assets/splash-icon-light.png")));
const DARK_SPLASH = readPng(readFileSync(join(ROOT, "assets/splash-icon-dark.png")));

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

  test("window background plugin executes against a styles fixture and writes the AppTheme item", async () => {
    const plugins = expo.plugins ?? [];
    expect(
      plugins.some((plugin) => typeof plugin === "string" && plugin.includes("with-window-background")),
    ).toBe(true);

    const result = await executePlugin(await readFixture());
    const items = appThemeItems(result);
    // The fixture's existing AppTheme item survives; the plugin adds the day/night resource.
    expect(items["android:windowIsTranslucent"]).toBe("false");
    expect(items["android:windowBackground"]).toBe("@color/splashscreen_background");
    // The item lands under AppTheme only, never in another style.
    const carriers = (result.resources.style ?? []).filter((style) =>
      (style.item ?? []).some((item) => item.$.name === "android:windowBackground"),
    );
    expect(carriers.map((style) => style.$.name)).toEqual(["AppTheme"]);
  });

  test("window background plugin replaces a stale value under AppTheme instead of duplicating it", async () => {
    const xml = await readFixture();
    const theme = (xml.resources.style ?? []).find((style) => style.$.name === "AppTheme");
    theme?.item?.push({ $: { name: "android:windowBackground" }, _: "@color/stale_background" });

    const result = await executePlugin(xml);
    const items = appThemeItems(result);
    expect(items["android:windowBackground"]).toBe("@color/splashscreen_background");
    const theme2 = (result.resources.style ?? []).find((style) => style.$.name === "AppTheme");
    expect(
      (theme2?.item ?? []).filter((item) => item.$.name === "android:windowBackground"),
    ).toHaveLength(1);
    expect(Object.values(items)).not.toContain("@color/stale_background");
  });

  test("splash pixels are actual theme-accent strokes on transparency, never cream-on-cream", () => {
    for (const [image, mode, backgroundHex] of [
      [LIGHT_SPLASH, "light", splash?.backgroundColor as string],
      [DARK_SPLASH, "dark", (splash?.dark as Record<string, unknown>).backgroundColor as string],
    ] as const) {
      expect(pixelAt(image, 0, 0)[3]).toBe(0);
      expect(pixelAt(image, 511, 511)[3]).toBe(0);
      const accentHex = dashboardTokens[mode].accent;
      const accent = hexRgb(accentHex);
      expect(countExactOpaque(image, accent)).toBeGreaterThan(10_000);
      expect(rgbToHex(accent)).toBe(accentHex.toUpperCase());
      expect(contrast(accent, hexRgb(backgroundHex))).toBeGreaterThan(3);
      expect(colorDistance(accent, hexRgb(backgroundHex))).toBeGreaterThan(80);
    }
  });

  test("light and dark splash alpha masks are pixel-identical geometry", () => {
    expect(alphaMismatchCount(LIGHT_SPLASH, DARK_SPLASH)).toBe(0);
  });

  test("splash mark size and centre match the launch arch box and window centre", () => {
    const bounds = alphaBounds(LIGHT_SPLASH);
    const centreX = (bounds.minX + bounds.maxX) / 2;
    const centreY = (bounds.minY + bounds.maxY) / 2;
    expect(centreX).toBeCloseTo(255.5, 1);
    expect(centreY).toBeCloseTo(255.5, 1);
    const imageWidth = Number(splash?.imageWidth);
    const visualWidthDp = ((bounds.maxX - bounds.minX + 1) / 512) * imageWidth;
    const visualHeightDp = ((bounds.maxY - bounds.minY + 1) / 512) * imageWidth;
    const launchWidthDp = (22.4 / 32) * LAUNCH_GEOMETRY.archSize;
    const launchHeightDp = (25.4 / 32) * LAUNCH_GEOMETRY.archSize;
    expect(Math.abs(visualWidthDp - launchWidthDp)).toBeLessThan(2.5);
    expect(Math.abs(visualHeightDp - launchHeightDp)).toBeLessThan(2.5);
    expect(LAUNCH_GEOMETRY.archVisualOffset).toBeCloseTo(1.75, 5);
  });
});
