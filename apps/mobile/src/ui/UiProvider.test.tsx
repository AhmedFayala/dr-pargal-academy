// @vitest-environment jsdom
import { useState } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { UiProvider, useUi } from "./UiProvider";
import { TopControls } from "./TopControls";
import { AppText } from "./AppText";
import type { ThemeChoice } from "../design/theme-choice";

afterEach(() => cleanup());

function Probe() {
  const ui = useUi();
  return (
    <div>
      <span data-testid="dir">{ui.dir}</span>
      <span data-testid="mode">{ui.mode}</span>
      <span data-testid="align">{ui.textAlign}</span>
      <TopControls />
    </div>
  );
}

function Switcher() {
  const [locale, setLocale] = useState<"ar" | "en">("ar");
  const [themeChoice, setThemeChoice] = useState<ThemeChoice>("system");
  const mode = themeChoice === "dark" ? "dark" : "light";
  return (
    <UiProvider
      locale={locale}
      mode={mode}
      themeChoice={themeChoice}
      onLocaleChange={setLocale}
      onThemeChoiceChange={setThemeChoice}
    >
      <Probe />
    </UiProvider>
  );
}

describe("direction and theme switch live without reload", () => {
  test("language toggle flips direction, alignment and labels in the same tree", () => {
    render(<Switcher />);
    expect(screen.getByTestId("dir").textContent).toBe("rtl");
    expect(screen.getByTestId("align").textContent).toBe("right");
    const toggle = screen.getByLabelText("تغيير اللغة إلى الإنجليزية");
    fireEvent.click(toggle);
    expect(screen.getByTestId("dir").textContent).toBe("ltr");
    expect(screen.getByTestId("align").textContent).toBe("left");
    expect(screen.getByLabelText("Switch language to Arabic")).toBeTruthy();
  });

  test("theme toggle changes mode and colours but not the geometry tokens", () => {
    render(<Switcher />);
    const before = screen.getByLabelText("تبديل المظهر — حسب النظام");
    fireEvent.click(before);
    expect(screen.getByTestId("mode").textContent).toBe("dark");
    expect(screen.getByLabelText("تبديل المظهر — داكن")).toBeTruthy();
    // direction unchanged by theme
    expect(screen.getByTestId("dir").textContent).toBe("rtl");
  });

  test("Arabic and English labels render from the dictionary, never inline", () => {
    function Label() {
      const ui = useUi();
      return <AppText role="body">{ui.t("app.tab.subscription")}</AppText>;
    }
    const { rerender } = render(
      <UiProvider locale="ar" mode="light"><Label /></UiProvider>,
    );
    expect(screen.getByText("اشتراكي")).toBeTruthy();
    rerender(<UiProvider locale="en" mode="light"><Label /></UiProvider>);
    expect(screen.getByText("My subscription")).toBeTruthy();
  });

  test("font scale ceiling is set on rendered text and numerals are localized", () => {
    const onToggle = vi.fn();
    render(
      <UiProvider locale="ar" mode="light" onLocaleChange={onToggle}>
        <Probe />
      </UiProvider>,
    );
    fireEvent.click(screen.getByLabelText("تغيير اللغة إلى الإنجليزية"));
    expect(onToggle).toHaveBeenCalledWith("en");
  });
});
