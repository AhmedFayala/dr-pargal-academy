import { describe, expect, test } from "vitest";
import { isAssertivePhase, isVerificationLocked, normalizeDigits, otpReducer, parseOtpText } from "./otp";

describe("OTP grammar (mirrors the admin confirmation component rules)", () => {
  test("normalises Arabic-Indic and Eastern Arabic digits", () => {
    expect(normalizeDigits("١٢٣٤٥٦")).toBe("123456");
    expect(normalizeDigits("۱۲۳۴۵۶")).toBe("123456");
  });

  test("accepts exactly six digits, optionally grouped 3+3 with one space or hyphen", () => {
    expect(parseOtpText("123456")).toEqual({ kind: "full", digits: "123456" });
    expect(parseOtpText(" 123 456 ")).toEqual({ kind: "full", digits: "123456" });
    expect(parseOtpText("123-456")).toEqual({ kind: "full", digits: "123456" });
    expect(parseOtpText("١٢٣ ٤٥٦")).toEqual({ kind: "full", digits: "123456" });
    expect(parseOtpText("۱۲۳-۴۵۶")).toEqual({ kind: "full", digits: "123456" });
  });

  test("rejects longer strings that merely contain six digits", () => {
    expect(parseOtpText("1234567")).toEqual({ kind: "invalid" });
    expect(parseOtpText("123456789")).toEqual({ kind: "invalid" });
    expect(parseOtpText("123 456 7")).toEqual({ kind: "invalid" });
    expect(parseOtpText("12345")).toEqual({ kind: "partial", digits: "12345" });
  });

  test("partial pastes fill cells but never auto-submit", () => {
    expect(parseOtpText("12 3")).toEqual({ kind: "partial", digits: "123" });
    expect(parseOtpText("1234-")).toEqual({ kind: "invalid" });
    expect(parseOtpText("abc123")).toEqual({ kind: "invalid" });
    expect(parseOtpText("")).toEqual({ kind: "invalid" });
  });

  test("phase model locks during verify and success and maps refusals", () => {
    expect(otpReducer("filled", { type: "verify_start" })).toBe("verifying");
    expect(isVerificationLocked("verifying")).toBe(true);
    expect(isVerificationLocked("success")).toBe(true);
    expect(otpReducer("verifying", { type: "verify_success" })).toBe("success");
    expect(otpReducer("verifying", { type: "verify_invalid" })).toBe("invalid_code");
    expect(otpReducer("verifying", { type: "verify_rate_limited" })).toBe("rate_limited");
    expect(otpReducer("verifying", { type: "verify_network" })).toBe("network");
    expect(otpReducer("verifying", { type: "verify_rejected", complete: true })).toBe("filled");
    expect(otpReducer("verifying", { type: "verify_rejected", complete: false })).toBe("idle");
    expect(otpReducer("success", { type: "edit", complete: false })).toBe("success");
    expect(otpReducer("idle", { type: "edit", complete: true })).toBe("filled");
    expect(otpReducer("idle", { type: "clipboard_denied" })).toBe("clipboard_denied");
    expect(otpReducer("idle", { type: "clipboard_invalid" })).toBe("clipboard_invalid");
    expect(otpReducer("invalid_code", { type: "reset" })).toBe("idle");
    expect(isAssertivePhase("invalid_code")).toBe(true);
    expect(isAssertivePhase("clipboard_denied")).toBe(true);
    expect(isAssertivePhase("network")).toBe(false);
  });
});
