// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { UiProvider } from "../ui/UiProvider";
import { ForgotPasswordScreen } from "./ForgotPasswordScreen";

afterEach(() => cleanup());

function renderForgot(
  onRequest: (email: string) => Promise<void> = vi.fn(async () => undefined),
  onConfirm: (token: string, newPassword: string) => Promise<void> = vi.fn(async () => undefined),
  onBack: () => void = vi.fn(),
) {
  return render(
    <UiProvider locale="en" mode="light">
      <ForgotPasswordScreen onRequest={onRequest} onConfirm={onConfirm} onBack={onBack} />
    </UiProvider>,
  );
}

describe("reset-password screen component", () => {
  test("the request primary is disabled while email is empty and the switch link goes back to sign in", async () => {
    const onRequest = vi.fn(async () => undefined);
    const onBack = vi.fn();
    renderForgot(onRequest, vi.fn(async () => undefined), onBack);
    const submit = screen.getByTestId("forgot-request-submit");
    expect(submit.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(submit);
    expect(onRequest).not.toHaveBeenCalled();
    expect(screen.getByText("Remembered your password?")).toBeTruthy();
    fireEvent.click(screen.getByTestId("forgot-switch-signin"));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  test("request then token step with truthful disabled primary and confirmation call", async () => {
    const onRequest = vi.fn(async () => undefined);
    const onConfirm = vi.fn(async () => undefined);
    renderForgot(onRequest, onConfirm);
    fireEvent.change(screen.getByTestId("forgot-email"), {
      target: { value: "student@demo.invalid" },
    });
    const requestSubmit = screen.getByTestId("forgot-request-submit");
    expect(requestSubmit.getAttribute("aria-disabled")).not.toBe("true");
    fireEvent.click(requestSubmit);
    await waitFor(() => expect(onRequest).toHaveBeenCalledWith("student@demo.invalid"));

    await waitFor(() => expect(screen.getByTestId("forgot-token")).toBeTruthy());
    const submit = screen.getByTestId("forgot-submit");
    expect(submit.getAttribute("aria-disabled")).toBe("true");
    fireEvent.change(screen.getByTestId("forgot-token"), {
      target: { value: "a".repeat(43) },
    });
    expect(submit.getAttribute("aria-disabled")).toBe("true");
    fireEvent.change(screen.getByTestId("forgot-new-password"), {
      target: { value: "long-secure-pass-2026" },
    });
    expect(submit.getAttribute("aria-disabled")).not.toBe("true");
    fireEvent.click(submit);
    await waitFor(() =>
      expect(onConfirm).toHaveBeenCalledWith("a".repeat(43), "long-secure-pass-2026"),
    );
    await waitFor(() => expect(screen.getByTestId("forgot-back-signin")).toBeTruthy());
    expect(screen.getByText("Your password was changed. Sign in with the new password.")).toBeTruthy();
  });
});
