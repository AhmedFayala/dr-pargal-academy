import { describe, expect, test } from "vitest";
import { buildTheme } from "./theme";
import { fontFamilyFor, textStyle } from "./typography";

const theme = buildTheme("light");

describe("typography", () => {
  test("loaded font families map every supported weight", () => {
    expect(fontFamilyFor("ar", 400)).toBe("IBMPlexSansArabic_400Regular");
    expect(fontFamilyFor("ar", 500)).toBe("IBMPlexSansArabic_500Medium");
    expect(fontFamilyFor("ar", 600)).toBe("IBMPlexSansArabic_600SemiBold");
    expect(fontFamilyFor("ar", 700)).toBe("IBMPlexSansArabic_700Bold");
    expect(fontFamilyFor("en", 400)).toBe("Inter_400Regular");
    expect(fontFamilyFor("en", 600)).toBe("Inter_600SemiBold");
    expect(fontFamilyFor("en", 700)).toBe("Inter_700Bold");
  });

  test("Arabic sets 6% larger with 12% more leading and zero tracking", () => {
    const ar = textStyle(theme, "ar", "h2");
    const en = textStyle(theme, "en", "h2");
    expect(ar.fontSize).toBeCloseTo(theme.type.h2 * theme.type.arabicSizeScale, 5);
    expect(ar.lineHeight).toBeCloseTo(
      ar.fontSize * theme.type.leading.heading * theme.type.arabicLeadingScale,
      5,
    );
    expect(ar.letterSpacing).toBe(0);
    expect(ar.fontFamily).toBe("IBMPlexSansArabic_600SemiBold");
    expect(en.fontSize).toBe(theme.type.h2);
    expect(en.lineHeight).toBeCloseTo(theme.type.h2 * theme.type.leading.heading, 5);
    expect(en.letterSpacing).toBeCloseTo(theme.type.h2 * theme.type.tracking.heading, 5);
    expect(en.fontFamily).toBe("Inter_600SemiBold");
  });

  test("body, data, label and bar label roles use token values", () => {
    const body = textStyle(theme, "en", "body");
    expect(body.fontSize).toBe(theme.type.body);
    expect(body.fontWeight).toBe("400");
    expect(body.letterSpacing).toBe(0);
    const data = textStyle(theme, "en", "data");
    expect(data.fontSize).toBe(theme.type.data);
    expect(data.fontWeight).toBe("600");
    expect(data.letterSpacing).toBeCloseTo(theme.type.data * theme.type.tracking.data, 5);
    const label = textStyle(theme, "en", "label");
    expect(label.letterSpacing).toBeCloseTo(12 * theme.type.tracking.label, 5);
    expect(textStyle(theme, "ar", "label").letterSpacing).toBe(0);
    const bar = textStyle(theme, "ar", "barLabel");
    expect(bar.fontSize).toBeCloseTo(11 * theme.type.arabicSizeScale, 5);
  });
});
