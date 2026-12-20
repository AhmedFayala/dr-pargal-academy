import { describe, expect, test } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { t } from "@dr-pargal/i18n";
import { UiProvider } from "../ui/UiProvider";
import { LaunchScreen } from "./LaunchScreen";

function render(mode: "light" | "dark", locale: "ar" | "en" = "en"): string {
  return renderToStaticMarkup(
    <UiProvider locale={locale} mode={mode}>
      <LaunchScreen active ready={false} reducedMotion={false} onHidden={() => undefined} />
    </UiProvider>,
  );
}

describe("launch screen", () => {
  test("renders the complete arch from the first frame and the full two-line brand name", () => {
    for (const locale of ["en", "ar"] as const) {
      const markup = render("light", locale);
      expect(markup).toContain(t(locale, "brand.short"));
      expect(markup).toContain(t(locale, "brand.line1"));
      expect(markup).toContain(t(locale, "brand.line2"));
      expect(markup).toContain("M6 27V14a10 10 0 0 1 20 0v13");
      expect(markup).toContain("M12 27v-9a4 4 0 0 1 8 0v9");
      expect(markup).toContain("width:112px");
      expect(markup).toContain("width:100%");
      expect(markup).not.toContain("stroke-dasharray");
      expect(markup).not.toContain(t(locale, "gate.loading"));
    }
  });

  test("uses identical geometry in light and dark, only the tokens change", () => {
    const light = render("light");
    const dark = render("dark");
    expect(light).toContain("width:112px");
    expect(dark).toContain("width:112px");
    expect(light).toContain("background-color:rgba(247,244,237,1.00)");
    expect(dark).toContain("background-color:rgba(12,18,17,1.00)");
    expect(light).toContain("translateY(1.75px)");
    expect(dark).toContain("translateY(1.75px)");
    expect(light).not.toBe(dark);
  });
});
