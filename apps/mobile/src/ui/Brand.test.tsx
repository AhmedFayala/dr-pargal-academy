import { describe, expect, test } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { t } from "@dr-pargal/i18n";
import { UiProvider } from "./UiProvider";
import { BrandLockup, BrandWordmark, WORDMARK_SIZES } from "./Brand";
import { BrandTopRow } from "./TopControls";

function render(node: React.ReactNode, locale: "ar" | "en" = "en", mode: "light" | "dark" = "light") {
  return renderToStaticMarkup(
    <UiProvider locale={locale} mode={mode}>
      {node}
    </UiProvider>,
  );
}

describe("two-line brand wordmark", () => {
  test("both locales use the exact adopted brand wording in two lines", () => {
    for (const locale of ["en", "ar"] as const) {
      expect(`${t(locale, "brand.line1")} ${t(locale, "brand.line2")}`).toBe(t(locale, "brand.short"));
    }
    expect(t("ar", "brand.line1")).toBe("د. برجل");
    expect(t("ar", "brand.line2")).toBe("اكاديمي");
    expect(t("ar", "brand.short")).not.toContain("بارجال");
    expect(t("ar", "brand.short")).not.toContain("أكاديمي");
  });

  test("first line is larger and heavier; English second line is tracked, Arabic stays joined", () => {
    const en = render(<BrandWordmark />, "en");
    expect(en).toContain(t("en", "brand.line1"));
    expect(en).toContain(t("en", "brand.line2"));
    expect(en).toContain(`font-size:${WORDMARK_SIZES.first}px`);
    expect(en).toContain(`font-size:${WORDMARK_SIZES.second}px`);
    expect(en).toContain("font-weight:700");
    expect(en).toContain("font-weight:600");
    expect(en).toContain("letter-spacing:0.96px");

    const ar = render(<BrandWordmark />, "ar");
    expect(ar).toContain(t("ar", "brand.line1"));
    expect(ar).toContain(t("ar", "brand.line2"));
    expect(ar).toContain("letter-spacing:0px");
    expect(ar).not.toContain("letter-spacing:0.96px");
  });

  test("the arch sits beside both lines in the lockup and the full name is one accessible label", () => {
    const markup = render(<BrandLockup size="sm" />, "en");
    expect(markup).toContain("M6 27V14a10 10 0 0 1 20 0v13");
    expect(markup).toContain(t("en", "brand.short"));
    expect(markup).toContain("flex-direction:row");
    expect(markup).toContain("Dr. Pargal");
    expect(markup).toContain("Academy");
  });

  test("the shared top row never wraps and keeps the controls full size", () => {
    for (const locale of ["ar", "en"] as const) {
      const markup = render(<BrandTopRow />, locale);
      expect(markup).toContain("flex-wrap:nowrap");
      expect(markup).toContain("min-height:48px");
      expect(markup).toContain("width:48px");
      expect(markup).toContain("min-width:48px");
      expect(markup).toContain('data-testid="brand-top-row"');
    }
  });

  test("the brand column shrink chain constrains the wordmark instead of overflowing the row", () => {
    const markup = render(<BrandTopRow back={() => undefined} compact={false} />, "en");
    // Row: wrapper flex:1 min-width:0; lockup flex-shrink:1 min-width:0;
    // wordmark column flex-shrink:1 min-width:0; each line max-width:100% with one line.
    expect(markup).toContain("flex:1");
    expect(markup).toContain("min-width:0px");
    expect(markup.match(/flex-shrink:1/g)?.length ?? 0).toBeGreaterThanOrEqual(2);
    expect(markup).toContain("max-width:100%");
    expect(markup).toContain("flex-shrink:0");
  });
});
