import { describe, expect, test } from "vitest";

type TokensModule = typeof import("./tokens.js");

async function loadTokens(): Promise<TokensModule | null> {
  try {
    return await import("./tokens.js");
  } catch {
    return null;
  }
}

function channel(value: string): number {
  const v = Number.parseInt(value, 16) / 255;
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  return (
    0.2126 * channel(full.slice(0, 2)) +
    0.7152 * channel(full.slice(2, 4)) +
    0.0722 * channel(full.slice(4, 6))
  );
}

function contrast(a: string, b: string): number {
  const values = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (values[0]! + 0.05) / (values[1]! + 0.05);
}

describe("design tokens", () => {
  test("both themes define every semantic color", async () => {
    const mod = await loadTokens();
    expect(mod).not.toBeNull();

    for (const mode of mod!.THEME_MODES) {
      for (const name of mod!.SEMANTIC_COLORS) {
        expect(mod!.tokens[mode][name], `${mode}.${name}`).toMatch(
          /^#[0-9a-f]{6}$/i,
        );
      }
    }
  });

  test("light and dark differ on the core surfaces", async () => {
    const mod = await loadTokens();
    expect(mod).not.toBeNull();

    expect(mod!.tokens.light.background).not.toBe(mod!.tokens.dark.background);
    expect(mod!.tokens.light.foreground).not.toBe(mod!.tokens.dark.foreground);
  });

  test("foreground on background meets WCAG AA in both themes", async () => {
    const mod = await loadTokens();
    expect(mod).not.toBeNull();

    for (const mode of mod!.THEME_MODES) {
      expect(
        contrast(mod!.tokens[mode].foreground, mod!.tokens[mode].background),
        mode,
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  test("cssVariables emits one variable per semantic color", async () => {
    const mod = await loadTokens();
    expect(mod).not.toBeNull();

    const vars = mod!.cssVariables("dark");
    expect(Object.keys(vars)).toHaveLength(mod!.SEMANTIC_COLORS.length);
    expect(vars["--dpa-color-background"]).toBe(mod!.tokens.dark.background);
  });
});
