import { describe, expect, test } from "vitest";
import { isThemeChoice, manualToggleChoice, resolveThemeMode } from "./theme-choice";

describe("theme choice precedence", () => {
  test("system follows the phone in both directions", () => {
    expect(resolveThemeMode("system", "dark")).toBe("dark");
    expect(resolveThemeMode("system", "light")).toBe("light");
    expect(resolveThemeMode("system", null)).toBe("light");
  });

  test("manual choices are never overridden by the phone", () => {
    expect(resolveThemeMode("light", "dark")).toBe("light");
    expect(resolveThemeMode("dark", "light")).toBe("dark");
  });

  test("header tap always produces a visible manual change", () => {
    expect(manualToggleChoice("light")).toBe("dark");
    expect(manualToggleChoice("dark")).toBe("light");
  });

  test("only the three ruled choices parse", () => {
    expect(isThemeChoice("system")).toBe(true);
    expect(isThemeChoice("light")).toBe(true);
    expect(isThemeChoice("dark")).toBe(true);
    expect(isThemeChoice("auto")).toBe(false);
    expect(isThemeChoice(null)).toBe(false);
  });
});
