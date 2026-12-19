// @vitest-environment jsdom
import { useState } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { UiProvider } from "./UiProvider";
import { OtpCode, type OtpOutcome } from "./OtpCode";

afterEach(() => cleanup());

function Harness({
  onComplete,
  readClipboard,
}: {
  onComplete: (digits: string) => Promise<OtpOutcome>;
  readClipboard: () => Promise<string>;
}) {
  const [code, setCode] = useState("");
  return (
    <UiProvider locale="en" mode="light">
      <OtpCode
        label="Six-digit code"
        submitLabel="Verify"
        code={code}
        onChange={setCode}
        onComplete={onComplete}
        readClipboard={readClipboard}
      />
    </UiProvider>
  );
}

const input = (): HTMLInputElement => screen.getByLabelText("Six-digit code") as HTMLInputElement;
const paste = (): HTMLElement => screen.getByLabelText("Paste code");

describe("OtpCode paste-only auto-submit", () => {
  test("a complete pasted code fills six cells and submits exactly once", async () => {
    const onComplete = vi.fn(async () => "success" as OtpOutcome);
    render(<Harness onComplete={onComplete} readClipboard={async () => "123 456"} />);
    fireEvent.click(paste());
    await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1));
    expect(onComplete).toHaveBeenCalledWith("123456");
    expect(input().value).toBe("123456");
    await waitFor(() => expect(screen.getByTestId("otp-status").textContent).toBe("Verified."));
  });

  test("manual typing six digits never auto-submits; the Verify button submits", async () => {
    const onComplete = vi.fn(async () => "success" as OtpOutcome);
    render(<Harness onComplete={onComplete} readClipboard={async () => ""} />);
    for (const partial of ["1", "12", "123", "1234", "12345", "123456"]) {
      fireEvent.change(input(), { target: { value: partial } });
    }
    expect(onComplete).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId("otp-submit"));
    await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1));
    expect(onComplete).toHaveBeenCalledWith("123456");
  });

  test("native paste of a grouped code uses the strict grammar and auto-submits once", async () => {
    const onComplete = vi.fn(async () => "success" as OtpOutcome);
    render(<Harness onComplete={onComplete} readClipboard={async () => ""} />);
    fireEvent.change(input(), { target: { value: "123 456" } });
    await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1));
    expect(onComplete).toHaveBeenCalledWith("123456");
    expect(input().value).toBe("123456");
  });

  test("the hidden input does not cap text before the paste grammar can read it", () => {
    render(<Harness onComplete={vi.fn(async () => "success" as OtpOutcome)} readClipboard={async () => ""} />);
    expect(input().maxLength).toBe(-1);
  });

  test("native paste of Arabic-Indic grouped digits normalises and auto-submits", async () => {
    const onComplete = vi.fn(async () => "success" as OtpOutcome);
    render(<Harness onComplete={onComplete} readClipboard={async () => ""} />);
    fireEvent.change(input(), { target: { value: "١٢٣ ٤٥٦" } });
    await waitFor(() => expect(onComplete).toHaveBeenCalledWith("123456"));
  });

  test("native paste of unrelated text is rejected and leaves the cells unchanged", async () => {
    const onComplete = vi.fn(async () => "success" as OtpOutcome);
    render(<Harness onComplete={onComplete} readClipboard={async () => ""} />);
    fireEvent.change(input(), { target: { value: "call 123456" } });
    await waitFor(() =>
      expect(screen.getByTestId("otp-status").textContent).toContain("not a six-digit code"),
    );
    expect(input().value).toBe("");
    expect(onComplete).not.toHaveBeenCalled();
  });

  test("native paste of a partial code fills cells without auto-submitting", async () => {
    const onComplete = vi.fn(async () => "success" as OtpOutcome);
    render(<Harness onComplete={onComplete} readClipboard={async () => ""} />);
    fireEvent.change(input(), { target: { value: "123" } });
    await waitFor(() => expect(input().value).toBe("123"));
    expect(onComplete).not.toHaveBeenCalled();
  });

  test("Arabic-Indic digits pasted are normalised before submission", async () => {
    const onComplete = vi.fn(async () => "success" as OtpOutcome);
    render(<Harness onComplete={onComplete} readClipboard={async () => "١٢٣ ٤٥٦"} />);
    fireEvent.click(paste());
    await waitFor(() => expect(onComplete).toHaveBeenCalledWith("123456"));
  });

  test("a partial paste fills cells without auto-submitting", async () => {
    const onComplete = vi.fn(async () => "success" as OtpOutcome);
    render(<Harness onComplete={onComplete} readClipboard={async () => "123"} />);
    fireEvent.click(paste());
    await waitFor(() => expect(input().value).toBe("123"));
    expect(onComplete).not.toHaveBeenCalled();
  });

  test("clipboard denial and invalid clipboard text keep typed digits and do not submit", async () => {
    const onComplete = vi.fn(async () => "success" as OtpOutcome);
    const denied = render(<Harness onComplete={onComplete} readClipboard={async () => Promise.reject(new Error("denied"))} />);
    fireEvent.change(input(), { target: { value: "12" } });
    fireEvent.click(paste());
    await waitFor(() =>
      expect(screen.getByTestId("otp-status").textContent).toContain("Clipboard access is blocked"),
    );
    expect(input().value).toBe("12");
    expect(onComplete).not.toHaveBeenCalled();
    denied.unmount();

    render(<Harness onComplete={onComplete} readClipboard={async () => "call me on 1234567"} />);
    fireEvent.click(paste());
    await waitFor(() =>
      expect(screen.getByTestId("otp-status").textContent).toContain("not a six-digit code"),
    );
    expect(onComplete).not.toHaveBeenCalled();
  });

  test("an invalid code clears the cells and reports the error", async () => {
    const onComplete = vi.fn(async () => "invalid" as OtpOutcome);
    render(<Harness onComplete={onComplete} readClipboard={async () => "123456"} />);
    fireEvent.click(paste());
    await waitFor(() =>
      expect(screen.getByTestId("otp-status").textContent).toContain("invalid or has expired"),
    );
    expect(input().value).toBe("");
  });

  test("a second paste while verification is in flight does not issue a second request", async () => {
    const box: { resolve?: (outcome: OtpOutcome) => void } = {};
    const onComplete = vi.fn(
      () =>
        new Promise<OtpOutcome>((res) => {
          box.resolve = res;
        }),
    );
    render(<Harness onComplete={onComplete} readClipboard={async () => "123456"} />);
    fireEvent.click(paste());
    await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1));
    fireEvent.click(paste());
    expect(onComplete).toHaveBeenCalledTimes(1);
    box.resolve?.("success");
    await waitFor(() => expect(screen.getByTestId("otp-status").textContent).toBe("Verified."));
  });

  test("network outcome keeps the code and does not claim the code was wrong", async () => {
    const onComplete = vi.fn(async () => "network" as OtpOutcome);
    render(<Harness onComplete={onComplete} readClipboard={async () => "123456"} />);
    fireEvent.click(paste());
    await waitFor(() =>
      expect(screen.getByTestId("otp-status").textContent).toContain("Your code is kept"),
    );
    expect(input().value).toBe("123456");
  });
});
