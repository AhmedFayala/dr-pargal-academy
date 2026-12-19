// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ApiError } from "../api/client";
import { UiProvider } from "../ui/UiProvider";
import { VerifyEmailScreen } from "./VerifyEmailScreen";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function renderVerify(onResend: () => Promise<void>) {
  return render(
    <UiProvider locale="en" mode="light">
      <VerifyEmailScreen
        email="student@demo.invalid"
        onVerify={async () => "invalid"}
        onResend={onResend}
        onChangeEmail={() => undefined}
        readClipboard={async () => ""}
      />
    </UiProvider>,
  );
}

describe("verify email resend copy", () => {
  test("a network resend failure reports the connection honestly, not rate limiting", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    const onResend = vi.fn(async () => {
      throw new ApiError("NETWORK");
    });
    renderVerify(onResend);
    act(() => {
      vi.advanceTimersByTime(31_000);
    });
    fireEvent.click(screen.getByTestId("verify-resend"));
    await waitFor(() => expect(onResend).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByText("Check your connection and try again.")).toBeTruthy());
    expect(screen.queryByText("Too many attempts. Please try again shortly.")).toBeNull();
  });

  test("a rate-limited resend failure reports rate limiting", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    const onResend = vi.fn(async () => {
      throw new ApiError("RATE_LIMITED", { status: 429, retryAfterSeconds: 30 });
    });
    renderVerify(onResend);
    act(() => {
      vi.advanceTimersByTime(31_000);
    });
    fireEvent.click(screen.getByTestId("verify-resend"));
    await waitFor(() =>
      expect(screen.getByText("Too many attempts. Please try again shortly.")).toBeTruthy(),
    );
  });
});
