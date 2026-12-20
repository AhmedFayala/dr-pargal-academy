import { describe, expect, test } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { UiProvider } from "../ui/UiProvider";
import { InsetsProvider } from "../ui/insets";
import { WelcomeScreen } from "./WelcomeScreen";

function render(locale: "ar" | "en" = "en", mode: "light" | "dark" = "light"): string {
  return renderToStaticMarkup(
    <UiProvider locale={locale} mode={mode}>
      <InsetsProvider value={{ top: 24, bottom: 16, left: 0, right: 0 }}>
        <WelcomeScreen onSignIn={() => undefined} onCreateAccount={() => undefined} />
      </InsetsProvider>
    </UiProvider>,
  );
}

describe("welcome composition", () => {
  test("the arch, heading, subtitle and both buttons sit in one centred block", () => {
    const markup = render();
    expect(markup).toContain('data-testid="welcome-block"');
    const block = markup.slice(
      markup.indexOf('data-testid="welcome-block"'),
      markup.indexOf('data-testid="welcome-legal"'),
    );
    expect(block).toContain("M6 27V14a10 10 0 0 1 20 0v13");
    expect(block).toContain("Welcome");
    expect(block).toContain("Sign in to see your courses and subscription.");
    expect(block).toContain('data-testid="welcome-sign-in"');
    expect(block).toContain('data-testid="welcome-create-account"');
  });

  test("the rights line is pinned to the bottom of the page, outside the block", () => {
    const markup = render();
    const legalIndex = markup.indexOf('data-testid="welcome-legal"');
    expect(legalIndex).toBeGreaterThan(markup.indexOf('data-testid="welcome-create-account"'));
    const legal = markup.slice(Math.max(0, legalIndex - 400));
    expect(legal).toContain("bottom:28px");
    expect(legal).toContain("All rights reserved");
  });

  test("the developer credit sits in the footer above the rights line in both locales", () => {
    for (const [locale, credit] of [
      ["en", "Designed &amp; engineered by Ahmed"],
      ["ar", "تصميم وهندسة: أحمد"],
    ] as const) {
      const markup = render(locale);
      const creditIndex = markup.indexOf(credit);
      const rightsIndex = markup.indexOf(locale === "en" ? "All rights reserved" : "جميع الحقوق محفوظة");
      expect(creditIndex).toBeGreaterThan(-1);
      expect(rightsIndex).toBeGreaterThan(creditIndex);
    }
  });

  test("the centred block uses equal vertical padding so its centre is the screen centre", () => {
    const markup = render();
    // top inset 24 + gap 16 + row 48 + 16 = 104px on both sides.
    expect(markup).toContain("padding-top:104px");
    expect(markup).toContain("padding-bottom:104px");
    expect(markup).toContain("justify-content:center");
  });

  test("Arabic RTL renders the same block in dark mode", () => {
    const markup = render("ar", "dark");
    expect(markup).toContain("مرحبًا بك");
    expect(markup).toContain("تسجيل الدخول");
    expect(markup).toContain("إنشاء حساب");
    expect(markup).toContain('data-testid="welcome-legal"');
  });
});
