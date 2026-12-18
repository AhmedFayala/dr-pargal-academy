/**
 * Pure logic for the integrated confirmation-code component.
 *
 * - `parseOtpText` is the strict clipboard/autofill grammar: after trimming and
 *   digit normalisation, exactly six digits, optionally grouped 3+3 with one space
 *   or hyphen. A partial paste (1–5 digits, one optional separator) is returned as
 *   `partial` so the caller can fill manually without ever auto-submitting. Anything
 *   else — including a longer string that merely contains six digits — is invalid.
 * - The phase reducer is the explicit state model the component renders:
 *   idle, reading clipboard, filled, verifying, success, invalid code, clipboard
 *   denied, clipboard invalid, rate limited and network/internal failure.
 */

export type OtpPhase =
  | "idle"
  | "reading"
  | "filled"
  | "verifying"
  | "success"
  | "invalid_code"
  | "clipboard_denied"
  | "clipboard_invalid"
  | "rate_limited"
  | "network";

export type ParsedOtpText =
  | { kind: "full"; digits: string }
  | { kind: "partial"; digits: string }
  | { kind: "invalid" };

export type OtpAction =
  | { type: "edit"; complete: boolean }
  | { type: "read_start" }
  | { type: "clipboard_denied" }
  | { type: "clipboard_invalid" }
  | { type: "fill"; complete: boolean }
  | { type: "verify_start" }
  | { type: "verify_success" }
  | { type: "verify_invalid" }
  | { type: "verify_rate_limited" }
  | { type: "verify_network" }
  | { type: "verify_rejected"; complete: boolean }
  | { type: "blocked" }
  | { type: "reset" };

/** Normalise Arabic-Indic (U+0660–0669) and Eastern Arabic/Persian (U+06F0–06F9) digits. */
export function normalizeDigits(text: string): string {
  let out = "";
  for (const char of text) {
    const code = char.codePointAt(0);
    if (code === undefined) continue;
    if (code >= 0x0660 && code <= 0x0669) out += String(code - 0x0660);
    else if (code >= 0x06f0 && code <= 0x06f9) out += String(code - 0x06f0);
    else out += char;
  }
  return out;
}

export function parseOtpText(text: string, length = 6): ParsedOtpText {
  const normalized = normalizeDigits(typeof text === "string" ? text : "").trim();
  if (normalized === "") return { kind: "invalid" };

  const plain = new RegExp(`^\\d{${length}}$`);
  const half = Math.floor(length / 2);
  const grouped =
    length % 2 === 0 ? new RegExp(`^\\d{${half}}[ -]\\d{${length - half}}$`) : null;
  if (plain.test(normalized) || (grouped !== null && grouped.test(normalized))) {
    return { kind: "full", digits: normalized.replace(/[ -]/g, "") };
  }

  if (/^\d+(?:[ -]\d+)?$/.test(normalized)) {
    const digits = normalized.replace(/[ -]/g, "");
    if (digits.length >= 1 && digits.length < length) return { kind: "partial", digits };
  }
  return { kind: "invalid" };
}

export function otpReducer(phase: OtpPhase, action: OtpAction): OtpPhase {
  if (phase === "verifying" || phase === "success") {
    // Once verification is in flight or succeeded, only terminal/recovery actions apply.
    if (action.type === "verify_success") return "success";
    if (action.type === "verify_invalid") return "invalid_code";
    if (action.type === "verify_rate_limited") return "rate_limited";
    if (action.type === "verify_network") return "network";
    if (action.type === "verify_rejected") return action.complete ? "filled" : "idle";
    if (action.type === "reset") return "idle";
    return phase;
  }

  switch (action.type) {
    case "edit":
      return action.complete ? "filled" : "idle";
    case "read_start":
      return "reading";
    case "clipboard_denied":
      return "clipboard_denied";
    case "clipboard_invalid":
      return "clipboard_invalid";
    case "fill":
    case "blocked":
      return action.type === "fill" && !action.complete ? "idle" : "filled";
    case "verify_start":
      return "verifying";
    case "verify_success":
      return "success";
    case "verify_invalid":
      return "invalid_code";
    case "verify_rate_limited":
      return "rate_limited";
    case "verify_network":
      return "network";
    case "verify_rejected":
      return action.complete ? "filled" : "idle";
    case "reset":
      return "idle";
    default:
      return phase;
  }
}

export function isVerificationLocked(phase: OtpPhase): boolean {
  return phase === "verifying" || phase === "success";
}

export function isAssertivePhase(phase: OtpPhase): boolean {
  return phase === "invalid_code" || phase === "clipboard_denied" || phase === "clipboard_invalid";
}
