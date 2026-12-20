import { describe, expect, test } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { UiProvider } from "../ui/UiProvider";
import { InsetsProvider } from "../ui/insets";
import { BrandTopRow, isCompactTopRow, TOP_ROW_COMPACT_BELOW } from "../ui/TopControls";
import { AppText, resolveTextAlign } from "../ui/AppText";
import {
  AUTH_FOOTER_BOTTOM_GAP,
  AUTH_FORM_GAP,
  AUTH_HEADING_GAP,
  AUTH_SECTION_GAP,
  AUTH_TOP_ROW_GAP,
  AUTH_TOP_ROW_HEIGHT,
  AuthLayout,
  AuthSwitch,
  authBottomReserve,
  authScrollable,
} from "./AuthLayout";

function renderAuth(locale: "ar" | "en" = "en", mode: "light" | "dark" = "light"): string {
  return renderToStaticMarkup(
    <UiProvider locale={locale} mode={mode}>
      <InsetsProvider value={{ top: 24, bottom: 16, left: 0, right: 0 }}>
        <AuthLayout
          title={locale === "en" ? "Sign in" : "تسجيل الدخول"}
          sub={locale === "en" ? "Enter your email and password." : "أدخل بريدك الإلكتروني وكلمة المرور."}
          back={() => undefined}
          footer={
            <AuthSwitch
              prompt={locale === "en" ? "New here?" : "جديد هنا؟"}
              actionLabel={locale === "en" ? "Create account" : "إنشاء حساب"}
              onPress={() => undefined}
              actionTestID="switch-create"
            />
          }
        >
          <AppText role="body">form child</AppText>
        </AuthLayout>
      </InsetsProvider>
    </UiProvider>,
  );
}

function slice(markup: string, start: string, end: string): string {
  const startAt = markup.indexOf(start);
  const from = startAt > 0 ? markup.lastIndexOf("<", startAt) : startAt;
  const to = markup.indexOf(end, from);
  expect(from).toBeGreaterThan(-1);
  expect(to).toBeGreaterThan(from);
  return markup.slice(from, to + end.length);
}

describe("auth family shell", () => {
  test("the back control lives inside the shared top row and there is no lone-arrow row", () => {
    const markup = renderAuth();
    const topRow = slice(markup, 'data-testid="brand-top-row"', 'data-testid="auth-scroll"');
    expect(topRow).toContain('data-testid="auth-back"');
    expect(markup.match(/data-testid="auth-back"/g)).toHaveLength(1);
    expect(markup.indexOf('data-testid="auth-back"')).toBeLessThan(
      markup.indexOf('data-testid="auth-heading"'),
    );
  });

  test("the heading is moderate (h2) with the subtitle at a 6dp gap and 24/12 rhythm", () => {
    const markup = renderAuth("en");
    expect(markup).toContain("font-size:32px");
    expect(markup).not.toContain("font-size:42px");
    const heading = slice(markup, 'data-testid="auth-heading"', 'data-testid="auth-form"');
    expect(heading).toContain("gap:6px");
    const block = slice(markup, 'data-testid="auth-block"', 'data-testid="auth-form"');
    expect(block).toContain("gap:24px");
    const form = slice(markup, 'data-testid="auth-form"', "</div>");
    expect(form).toContain("gap:12px");
    expect(AUTH_HEADING_GAP).toBe(6);
    expect(AUTH_SECTION_GAP).toBe(24);
    expect(AUTH_FORM_GAP).toBe(12);
  });

  test("the switch footer is pinned above the safe-area inset, outside the centred block", () => {
    const markup = renderAuth();
    const footerAt = markup.indexOf('data-testid="auth-footer"');
    const footerStart = markup.lastIndexOf("<", footerAt);
    expect(footerAt).toBeGreaterThan(markup.indexOf('data-testid="auth-block"'));
    const footer = markup.slice(footerStart);
    expect(footer).toContain("position:absolute");
    expect(footer).toContain(`bottom:${16 + AUTH_FOOTER_BOTTOM_GAP}px`);
    expect(footer).toContain("New here?");
    expect(footer).toContain('data-testid="switch-create"');
  });

  test("the centred block keeps the screen centre with the viewport ending above the pinned footer", () => {
    const markup = renderAuth();
    const reserve = 24 + AUTH_TOP_ROW_GAP + AUTH_TOP_ROW_HEIGHT + AUTH_TOP_ROW_GAP;
    // SSR has no measured footer height: footerArea = bottom inset 16 + bottom gap 12.
    const footerArea = 16 + AUTH_FOOTER_BOTTOM_GAP;
    expect(markup).toContain(`padding-top:${reserve}px`);
    expect(markup).toContain(`padding-bottom:${reserve - footerArea}px`);
    expect(markup).toContain(`margin-bottom:${footerArea}px`);
    expect(markup).toContain("justify-content:center");
    expect(reserve).toBe(104);
    expect(authBottomReserve(reserve, 76)).toBe(reserve - 76);
    expect(authBottomReserve(reserve, 200)).toBe(0);
  });

  test("light/dark and ar/en keep the same frame and spacings", () => {
    for (const locale of ["ar", "en"] as const) {
      for (const mode of ["light", "dark"] as const) {
        const markup = renderAuth(locale, mode);
        expect(markup, `${locale}/${mode}`).toContain("padding-top:104px");
        expect(markup, `${locale}/${mode}`).toContain("padding-bottom:76px");
        expect(markup, `${locale}/${mode}`).toContain("gap:24px");
        expect(markup, `${locale}/${mode}`).toContain("gap:12px");
        expect(markup, `${locale}/${mode}`).toContain("gap:6px");
        expect(markup, `${locale}/${mode}`).toContain("justify-content:center");
        expect(markup, `${locale}/${mode}`).toContain('data-testid="auth-back"');
      }
    }
    expect(renderAuth("en", "light")).not.toEqual(renderAuth("en", "dark"));
  });

  test("Arabic auth text uses logical start alignment so it resolves to the physical right", () => {
    expect(resolveTextAlign(undefined, true, "rtl", "right")).toBe("start");
    expect(resolveTextAlign(undefined, true, "ltr", "left")).toBe("left");
    expect(resolveTextAlign(undefined, false, "rtl", "right")).toBe("right");
    expect(resolveTextAlign("center", true, "rtl", "right")).toBe("center");
  });

  test("the scroll indicator predicate is true only when content overflows", () => {
    expect(authScrollable(0, 0)).toBe(false);
    expect(authScrollable(800, 800)).toBe(false);
    expect(authScrollable(800, 900)).toBe(false);
    expect(authScrollable(802, 800)).toBe(true);
    expect(authScrollable(1400, 700)).toBe(true);
  });

  test("narrow top rows use the compact icon-only language control and keep the back inside the row", () => {
    expect(TOP_ROW_COMPACT_BELOW).toBe(360);
    expect(isCompactTopRow(320)).toBe(true);
    expect(isCompactTopRow(359)).toBe(true);
    expect(isCompactTopRow(360)).toBe(false);
    expect(isCompactTopRow(393)).toBe(false);
    expect(isCompactTopRow(0)).toBe(false);

    const compact = renderToStaticMarkup(
      <UiProvider locale="en" mode="light">
        <BrandTopRow back={() => undefined} compact />
      </UiProvider>,
    );
    const arabicLabel = "Arabic";
    expect(compact).toContain("flex-wrap:nowrap");
    expect(compact).toContain('data-testid="auth-back"');
    expect(compact).toContain("min-height:48px");
    expect(compact).not.toContain(`>${arabicLabel}<`);

    const full = renderToStaticMarkup(
      <UiProvider locale="en" mode="light">
        <BrandTopRow back={() => undefined} compact={false} />
      </UiProvider>,
    );
    expect(full).toContain(`>${arabicLabel}<`);
    expect(full).toContain('data-testid="auth-back"');
  });
});
