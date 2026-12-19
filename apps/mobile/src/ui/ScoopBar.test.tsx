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
      expect(barPath(dark)).toBe(d);
      expect(light).not.toBe(dark);
    }
  });

  test("the path mirrors in RTL and honours the corner clamp at 320dp while the lens keeps its width", () => {
    const ltrMarkup = barMarkup("en", "light", 0, 320);
    const ltr = barPath(ltrMarkup);
    const rtl = barPath(barMarkup("ar", "light", 0, 320));
    expect(ltr).not.toBe(rtl);
    // LTR Home centre = 36; scoop clamped to 16dp (lip at x=28, the corner end)
    expect(ltr).toContain("L 28 0");
    expect(ltr).toContain("36 11");
    // RTL Home centre = 288 - 36 = 252
    expect(rtl).toContain("252 11");
    // lens is still segment - 8 (72 - 8 = 64), not clamped to the scoop span
    expect(ltrMarkup).toContain("width:64px");
  });

  test("inner destination renders the adopted segment+12 scoop and the segment-8 x 60 lens element", () => {
    // 390dp: barWidth 358, segment 89.5, inner centre 134.25
    const markup = barMarkup("en", "light", 1, 390);
    const d = barPath(markup);
    expect(d).toContain("134.25 11");
    expect(d).toContain("L 83.5 0"); // 134.25 - (89.5 + 12) / 2
    expect(d).toContain("185 0"); // 134.25 + 101.5 / 2 (right lip ends the second cubic)
    expect(markup).toContain('data-testid="scoop-lens"');
    expect(markup).toContain(`height:${SCOOP_BAR.lensHeight}px`);
    expect(markup).toContain(`border-top-left-radius:${SCOOP_BAR.lensRadius}px`);
    expect(markup).toContain(`border-bottom-right-radius:${SCOOP_BAR.lensRadius}px`);
    expect(markup).toContain("width:81.5px"); // 89.5 - 8, no width cap
  });

  test("settle is applied to the lens offset and the scoop depth", () => {
    const ui = createUiValue("en", "light");
    const labels = {
      home: ui.t("app.tab.home"),
      courses: ui.t("app.tab.courses"),
      subscription: ui.t("app.tab.subscription"),
      account: ui.t("app.tab.account"),
    };
    const markup = renderToStaticMarkup(
      <UiProvider locale="en" mode="light">
        <ScoopBarView
          width={390}
          insetBottom={0}
          direction="ltr"
          theme={ui.theme}
          labels={labels}
          tablistLabel={ui.t("app.tabs.label")}
          activeIndex={1}
          fromIndex={1}
          toIndex={1}
          frame={{
            progress: 1,
            centerX: 134.25,
            lensWidth: 81.5,
            scoopWidth: 101.5,
            settleY: 1.5,
          }}
          onSelect={() => undefined}
        />
      </UiProvider>,
    );
    expect(barPath(markup)).toContain("134.25 12.5");
    expect(markup).toContain("translateY(1.5px)");
  });

  test("the bar height is the specified 72dp in the rendered wrapper", () => {
    const markup = barMarkup("en", "light", 0, 320);
    expect(markup).toContain(`height:${SCOOP_BAR.height}px`);
  });
});
