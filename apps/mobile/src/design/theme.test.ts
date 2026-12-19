import { describe, expect, test } from "vitest";
import {
  COLOR_ROLES,
  LAYOUT,
  MOTION,
  RADIUS,
  SPACE,
  TYPE,
  dashboardTokens,
  materialTokens,
} from "@dr-pargal/design-tokens";
import { buildTheme, pxValue, THEME_GEOMETRY_KEYS } from "./theme";

const px = (value: string): number => Number.parseFloat(value);

describe("mobile theme adapter", () => {
  test("both themes carry every dashboard colour role with the identical value", () => {
    for (const mode of ["light", "dark"] as const) {
      const theme = buildTheme(mode);
      expect(Object.keys(theme.colors).sort()).toEqual([...COLOR_ROLES].sort());
      for (const role of COLOR_ROLES) {
        expect(theme.colors[role], `${mode}.${role}`).toBe(dashboardTokens[mode][role]);
      }
      for (const [name, value] of Object.entries(materialTokens[mode])) {
        expect((theme.material as Record<string, string>)[name], `${mode}.${name}`).toBe(value);
      }
    }
  });

  test("geometry is identical in light and dark and comes from the token package", () => {
    const light = buildTheme("light");
    const dark = buildTheme("dark");
    for (const key of THEME_GEOMETRY_KEYS) {
      expect(light[key], key).toEqual(dark[key]);
    }
    expect(light.space).toEqual(
      Object.fromEntries(Object.entries(SPACE).map(([k, v]) => [k, px(v)])),
    );
    expect(light.radius).toEqual(
      Object.fromEntries(Object.entries(RADIUS).map(([k, v]) => [k, px(v)])),
    );
    expect(light.layout.tap).toBe(px(LAYOUT.tap));
    expect(light.layout.ringWidth).toBe(px(LAYOUT["ring-width"]));
    expect(light.motion.page).toBe(px(MOTION["motion-page"]));
    expect(light.motion.standard).toBe(MOTION["ease-standard"]);
    expect(light.type.body).toBe(px(TYPE["text-body"]));
    expect(light.type.arabicSizeScale).toBe(Number.parseFloat(TYPE["arabic-size-scale"]));
  });

  test("pxValue rejects a non-px token so a unit drift fails loudly", () => {
    expect(pxValue("14px")).toBe(14);
    expect(() => pxValue("1.6")).toThrow();
    expect(() => pxValue("0")).toThrow();
  });

  test("light and dark differ only in colour and material values", () => {
    const light = buildTheme("light");
    const dark = buildTheme("dark");
    expect(light.colors).not.toEqual(dark.colors);
    expect(light.material).not.toEqual(dark.material);
    expect(light.mode).toBe("light");
    expect(dark.mode).toBe("dark");
  });
});
