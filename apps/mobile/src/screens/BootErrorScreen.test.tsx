// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { UiProvider } from "../ui/UiProvider";
import { BootErrorScreen } from "./BootErrorScreen";

afterEach(() => cleanup());

describe("boot and consent failure retry screen", () => {
  test("a boot failure is truthful and offers Retry", () => {
    const onRetry = vi.fn();
    render(
      <UiProvider locale="en" mode="light">
        <BootErrorScreen kind="boot" onRetry={onRetry} />
      </UiProvider>,
    );
    expect(screen.getByText("Couldn’t start the app")).toBeTruthy();
    expect(screen.getByText("Something went wrong while starting. Check your connection and try again.")).toBeTruthy();
    fireEvent.click(screen.getByTestId("boot-error-retry"));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("consent-error-sign-out")).toBeNull();
  });

  test("a consent check failure offers Retry and Sign out in Arabic", () => {
    const onRetry = vi.fn();
    const onSignOut = vi.fn();
    render(
      <UiProvider locale="ar" mode="light">
        <BootErrorScreen kind="consent" onRetry={onRetry} onSignOut={onSignOut} />
      </UiProvider>,
    );
    expect(screen.getByText("تعذّر التحقق من الشروط")).toBeTruthy();
    fireEvent.click(screen.getByTestId("boot-error-retry"));
    fireEvent.click(screen.getByTestId("consent-error-sign-out"));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(onSignOut).toHaveBeenCalledTimes(1);
  });
});
