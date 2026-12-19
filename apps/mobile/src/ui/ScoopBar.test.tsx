import { describe, expect, test } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { UiProvider, createUiValue } from "./UiProvider";
import { ScoopBarView } from "./ScoopBar";
import { barLayout } from "../design/scoop-path";
import { scoopFrame } from "../design/scoop-motion";
import { SCOOP_BAR } from "../design/scoop-spec";

function barMarkup(locale: "ar" | "en", mode: "light" | "dark", activeIndex: number, width: number): string {
  const ui = createUiValue(locale, mode);
  const layout = barLayout(width, 0);
  const frame = scoopFrame({
    layout,
    direction: ui.dir,
    fromIndex: activeIndex,
    toIndex: activeIndex,
    t: 1,
  });
  const labels = {
    home: ui.t("app.tab.home"),
    courses: ui.t("app.tab.courses"),
    subscription: ui.t("app.tab.subscription"),
    account: ui.t("app.tab.account"),
  };
  return renderToStaticMarkup(
    <UiProvider locale={locale} mode={mode}>
      <ScoopBarView
        width={width}
        insetBottom={0}
        direction={ui.dir}
        theme={ui.theme}
        labels={labels}
        tablistLabel={ui.t("app.tabs.label")}
        activeIndex={activeIndex}
        fromIndex={activeIndex}
        toIndex={activeIndex}
        frame={frame}
        onSelect={() => undefined}
      />
    </UiProvider>,
  );
}

const paths = (markup: string): string[] => [...markup.matchAll(/<path[^>]*d="([^"]+)"/g)].map((m) => m[1] ?? "");
const barPath = (markup: string): string => {
  const all = paths(markup);
  const bar = all.filter((d) => d.endsWith("Z"));
  expect(bar).toHaveLength(1);
  return bar[0] ?? "";
};

describe("ScoopBar view (component, rendered through react-native-web)", () => {
  test("renders one tablist with four labelled tabs and aria-selected on the active one", () => {
    const en = barMarkup("en", "light", 1, 320);
    expect(en).toContain('role="tablist"');
    expect(en.match(/role="tab"/g)).toHaveLength(4);
    expect(en).toContain("Home");
    expect(en).toContain("Courses");
    expect(en).toContain("My subscription");
    expect(en).toContain("Account");
    expect(en.match(/aria-selected="true"/g)).toHaveLength(1);
  });

  test("Arabic renders Arabic labels and RTL direction; English renders LTR", () => {
    const ar = barMarkup("ar", "light", 0, 320);
    const en = barMarkup("en", "light", 0, 320);
    expect(ar).toContain("الرئيسية");
    expect(ar).toContain("اشتراكي");
    expect(ar).not.toContain("My subscription");
    expect(ar).toMatch(/direction:\s*rtl/i);
    expect(en).toMatch(/direction:\s*ltr/i);
  });

  test("the bar is one continuous path in every theme and language, with identical geometry", () => {
    for (const locale of ["ar", "en"] as const) {
      const light = barMarkup(locale, "light", 2, 390);
      const dark = barMarkup(locale, "dark", 2, 390);
      const d = barPath(light);
      expect(d.match(/M/g)).toHaveLength(1);
      expect(d.match(/Z/g)).toHaveLength(1);
      expect(d).toContain("11");
      // identical geometry: same d in both themes
      expect(barPath(dark)).toBe(d);
      // themes differ only in colour tokens (markup differs, path does not)
      expect(light).not.toBe(dark);
    }
  });

  test("the path mirrors in RTL and honours the 320dp lens clamp", () => {
    const ltr = barPath(barMarkup("en", "light", 0, 320));
    const rtl = barPath(barMarkup("ar", "light", 0, 320));
    expect(ltr).not.toBe(rtl);
    // LTR Home centre = 36; lens clamped to 16dp (lip at x=28, the corner end)
    expect(ltr).toContain("L 28 0");
    expect(ltr).toContain("36 11");
    // RTL Home centre = 288 - 36 = 252
    expect(rtl).toContain("252 11");
  });

  test("the bar height is the specified 72dp in the rendered wrapper", () => {
    const markup = barMarkup("en", "light", 0, 320);
    expect(markup).toContain(`height:${SCOOP_BAR.height}px`);
  });
});
