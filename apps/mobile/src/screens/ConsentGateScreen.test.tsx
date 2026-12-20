// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { UiProvider } from "../ui/UiProvider";
import { ConsentGateScreen } from "./ConsentGateScreen";

afterEach(() => cleanup());

describe("consent gate student face", () => {
  test("shows the policy title and acceptance controls without the raw terms version or hash", () => {
    render(
      <UiProvider locale="en" mode="light">
        <ConsentGateScreen onAccept={vi.fn(async () => undefined)} onSignOut={vi.fn()} />
      </UiProvider>,
    );
    expect(screen.getByText("Terms of Use and Privacy Policy")).toBeTruthy();
    expect(screen.getByText("I accept the updated terms")).toBeTruthy();
    expect(screen.getByTestId("consent-gate-submit").getAttribute("aria-disabled")).toBe("true");
    expect(screen.queryByText(/Version/i)).toBeNull();
    expect(screen.queryByText(/^[a-f0-9]{64}$/)).toBeNull();
  });
});
