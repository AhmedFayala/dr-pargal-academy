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
  authBlockCentre,
  authFrame,
  authInnerHeight,
  authKeyboardLift,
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

  test("the settled frame keeps the screen centre after the footer is measured", () => {
    const screenH = 851;
    const base = {
      insets: { top: 48, bottom: 24 },
      topRowHeight: AUTH_TOP_ROW_HEIGHT,
      hasFooter: true,
      keyboardHeight: 0,
    };
    const transient = authFrame({ ...base, footerHeight: 0 });
    const settled = authFrame({ ...base, footerHeight: 48 });
    expect(settled.topReserve).toBe(128);
    expect(transient.footerArea).toBe(24 + AUTH_FOOTER_BOTTOM_GAP);
    expect(transient.marginBottom).toBe(transient.footerArea);
    expect(transient.paddingTop).toBe(128);
    expect(transient.paddingBottom).toBe(128 - transient.footerArea);
    expect(settled.footerArea).toBe(48 + 24 + AUTH_FOOTER_BOTTOM_GAP);
    expect(settled.marginBottom).toBe(settled.footerArea);
    expect(settled.paddingTop).toBe(128);
    expect(settled.paddingBottom).toBe(128 - settled.footerArea);
    // The transient SSR frame and the settled frame share the screen centre.
    expect(authBlockCentre(screenH, transient)).toBe(screenH / 2);
    expect(authBlockCentre(screenH, settled)).toBe(screenH / 2);

    const markup = renderAuth();
    // The rendered initial frame (footer unmeasured) has the same top/bottom
    // spacer heights the frame function predicts and the same centre.
    expect(markup).toContain("height:104px");
    expect(markup).toContain("height:76px");
    expect(markup).toContain("margin-bottom:28px");
    expect(markup).toContain("justify-content:center");
  });

  test("a footer taller than the top reserve moves padding to the top instead of clamping off centre", () => {
    const screenH = 851;
    const frame = authFrame({
      insets: { top: 24, bottom: 16 },
      topRowHeight: AUTH_TOP_ROW_HEIGHT,
      footerHeight: 80,
      hasFooter: true,
      keyboardHeight: 0,
    });
    // topReserve = 104, footerArea = 80 + 16 + 12 = 108 > topReserve.
    expect(frame.footerArea).toBe(108);
    expect(frame.paddingTop).toBe(108);
    expect(frame.paddingBottom).toBe(0);
    expect(frame.marginBottom).toBe(108);
    expect(authBlockCentre(screenH, frame)).toBe(screenH / 2);
  });

  test("the measured top row height drives the reserve instead of the 48dp constant", () => {
    const frame = authFrame({
      insets: { top: 24, bottom: 16 },
      topRowHeight: 56,
      footerHeight: 0,
      hasFooter: true,
      keyboardHeight: 0,
    });
    expect(frame.topReserve).toBe(24 + AUTH_TOP_ROW_GAP + 56 + AUTH_TOP_ROW_GAP);
  });

  test("the keyboard lift adds the Android system-bar inset the RN event subtracts", () => {
    expect(authKeyboardLift("android", 279, 24)).toBe(303);
    expect(authKeyboardLift("ios", 279, 24)).toBe(279);
    expect(authKeyboardLift("android", 0, 24)).toBe(24);
  });

  test("the keyboard-open frame has no phantom bottom reserve and centres above the IME", () => {
    const screenH = 851;
    const frame = authFrame({
      insets: { top: 48, bottom: 24 },
      topRowHeight: AUTH_TOP_ROW_HEIGHT,
      footerHeight: 48,
      hasFooter: true,
      keyboardHeight: 303,
    });
    expect(frame.keyboardOpen).toBe(true);
    expect(frame.footerVisible).toBe(false);
    expect(frame.marginBottom).toBe(303);
    expect(frame.paddingTop).toBe(128);
    expect(frame.paddingBottom).toBe(0);
    expect(authBlockCentre(screenH, frame)).toBe((screenH - 303 + 128) / 2);

    const viewport = screenH - frame.marginBottom;
    const inner = authInnerHeight(screenH, frame);
    expect(inner).toBe(viewport - frame.paddingTop);
    // A form that fits in the visible region is not scrollable; one that overflows is.
    const fits = frame.paddingTop + inner + frame.paddingBottom;
    expect(authScrollable(fits, viewport)).toBe(false);
    const overflows = frame.paddingTop + inner + 40 + frame.paddingBottom;
    expect(authScrollable(overflows, viewport)).toBe(true);
  });

  test("light/dark and ar/en keep the same frame and spacings", () => {
    for (const locale of ["ar", "en"] as const) {
      for (const mode of ["light", "dark"] as const) {
        const markup = renderAuth(locale, mode);
        expect(markup, `${locale}/${mode}`).toContain("height:104px");
        expect(markup, `${locale}/${mode}`).toContain("height:76px");
        expect(markup, `${locale}/${mode}`).toContain("gap:24px");
        expect(markup, `${locale}/${mode}`).toContain("gap:12px");
        expect(markup, `${locale}/${mode}`).toContain("gap:6px");
        expect(markup, `${locale}/${mode}`).toContain("justify-content:center");
        expect(markup, `${locale}/${mode}`).toContain('data-testid="auth-back"');
      }
    }
    expect(renderAuth("en", "light")).not.toEqual(renderAuth("en", "dark"));
  });

  test("the shell forces layout direction per locale so logical start resolves natively", () => {
    const ar = renderAuth("ar");
    const en = renderAuth("en");
    // react-native-web normalises "start" at style time without an inherited
    // direction; the native contract is the forced Yoga direction on the shell
    // root plus the logical "start" returned by resolveTextAlign.
    expect(ar).toMatch(/direction:\s*rtl/i);
    expect(en).toMatch(/direction:\s*ltr/i);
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
