import { describe, expect, test } from "vitest";
import {
  isAssertivePhase,
  isVerificationLocked,
  normalizeDigits,
  otpReducer,
  parseOtpText,
  type OtpPhase,
} from "./otp-core";

describe("parseOtpText strict clipboard grammar", () => {
  test("accepts plain and 3+3 grouped six-digit codes", () => {
    expect(parseOtpText("123456")).toEqual({ kind: "full", digits: "123456" });
    expect(parseOtpText(" 123456 ")).toEqual({ kind: "full", digits: "123456" });
    expect(parseOtpText("123 456")).toEqual({ kind: "full", digits: "123456" });
    expect(parseOtpText("123-456")).toEqual({ kind: "full", digits: "123456" });
  });

  test("normalises Arabic-Indic and Eastern Arabic digits", () => {
    expect(normalizeDigits("١٢٣٤٥٦")).toBe("123456");
    expect(normalizeDigits("۱۲۳۴۵۶")).toBe("123456");
    expect(parseOtpText("١٢٣ ٤٥٦")).toEqual({ kind: "full", digits: "123456" });
    expect(parseOtpText("۱۲۳-۴۵۶")).toEqual({ kind: "full", digits: "123456" });
  });

  test("accepts partial digit strings for manual fill only", () => {
    expect(parseOtpText("123")).toEqual({ kind: "partial", digits: "123" });
    expect(parseOtpText("12 34")).toEqual({ kind: "partial", digits: "1234" });
    expect(parseOtpText("١٢")).toEqual({ kind: "partial", digits: "12" });
  });

  test("rejects empty, extra digits, unrelated six digits and malformed input", () => {
    expect(parseOtpText("")).toEqual({ kind: "invalid" });
    expect(parseOtpText("   ")).toEqual({ kind: "invalid" });
    expect(parseOtpText("1234567")).toEqual({ kind: "invalid" });
    expect(parseOtpText("abc 123456")).toEqual({ kind: "invalid" });
    expect(parseOtpText("https://x.test/123456")).toEqual({ kind: "invalid" });
    expect(parseOtpText("123  456")).toEqual({ kind: "invalid" });
    expect(parseOtpText("12-34-56")).toEqual({ kind: "invalid" });
    expect(parseOtpText("abc-123")).toEqual({ kind: "invalid" });
  });
});

describe("explicit phase machine", () => {
  test("idle -> reading -> clipboard states", () => {
    expect(otpReducer("idle", { type: "read_start" })).toBe("reading");
    expect(otpReducer("reading", { type: "clipboard_denied" })).toBe("clipboard_denied");
    expect(otpReducer("reading", { type: "clipboard_invalid" })).toBe("clipboard_invalid");
    expect(otpReducer("reading", { type: "fill", complete: true })).toBe("filled");
  });

  test("filled -> verifying -> terminal outcomes", () => {
    expect(otpReducer("filled", { type: "verify_start" })).toBe("verifying");
    expect(otpReducer("verifying", { type: "verify_success" })).toBe("success");
    expect(otpReducer("verifying", { type: "verify_invalid" })).toBe("invalid_code");
    expect(otpReducer("verifying", { type: "verify_rate_limited" })).toBe("rate_limited");
    expect(otpReducer("verifying", { type: "verify_network" })).toBe("network");
    expect(otpReducer("verifying", { type: "verify_rejected", complete: true })).toBe("filled");
  });

  test("verifying and success ignore edits and duplicate starts", () => {
    for (const phase of ["verifying", "success"] as const) {
      expect(otpReducer(phase, { type: "edit", complete: false })).toBe(phase);
      expect(otpReducer(phase, { type: "verify_start" })).toBe(phase);
      expect(otpReducer(phase, { type: "read_start" })).toBe(phase);
      expect(otpReducer(phase, { type: "fill", complete: true })).toBe(phase);
    }
  });

  test("invalid and clipboard errors clear to edit; blocked keeps a complete code filled", () => {
    expect(otpReducer("invalid_code", { type: "edit", complete: false })).toBe("idle");
    expect(otpReducer("rate_limited", { type: "edit", complete: true })).toBe("filled");
    expect(otpReducer("network", { type: "verify_start" })).toBe("verifying");
    expect(otpReducer("filled", { type: "blocked" })).toBe("filled");
    expect(otpReducer("invalid_code", { type: "verify_start" })).toBe("verifying");
  });

  test("lock and assertive helpers match the model", () => {
    const locked: OtpPhase[] = ["verifying", "success"];
    const assertive: OtpPhase[] = ["invalid_code", "clipboard_denied", "clipboard_invalid"];
    for (const phase of [
      "idle",
      "reading",
      "filled",
      "verifying",
      "success",
      "invalid_code",
      "clipboard_denied",
      "clipboard_invalid",
      "rate_limited",
      "network",
    ] as OtpPhase[]) {
      expect(isVerificationLocked(phase)).toBe(locked.includes(phase));
      expect(isAssertivePhase(phase)).toBe(assertive.includes(phase));
    }
  });
});
