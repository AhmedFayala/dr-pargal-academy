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
  test("shows the brand name with the arch paths and no spinner or status text", () => {
    const markup = render("light");
    expect(markup).toContain(t("en", "brand.short"));
    expect(markup).toContain("M6 27V14a10 10 0 0 1 20 0v13");
    expect(markup).toContain("M12 27v-9a4 4 0 0 1 8 0v9");
    expect(markup).toContain("stroke-dasharray");
    expect(markup).toContain("launch-screen");
    expect(markup).not.toContain(t("en", "gate.loading"));
  });

  test("uses identical geometry in light and dark, only the tokens change", () => {
    const light = render("light");
    const dark = render("dark");
    expect(light).toContain('width="112"');
    expect(dark).toContain('width="112"');
    expect(light).toContain("background-color:rgba(247,244,237,1.00)");
    expect(dark).toContain("background-color:rgba(12,18,17,1.00)");
    expect(light).not.toBe(dark);
  });
});
