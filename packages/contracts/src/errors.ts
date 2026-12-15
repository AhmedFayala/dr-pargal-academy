import { z } from "zod";
import { strictObject } from "./primitives.js";

/**
 * Every error the v1 API may return. Clients resolve `messageKey` (or
 * `error.<CODE>`) through the @dr-pargal/i18n catalogs in Arabic and English;
 * no server-side human-readable message is part of the contract.
 */
export const ERROR_CODES = [
  "VALIDATION_ERROR",
  "UNAUTHORIZED",
  "INVALID_CREDENTIALS",
  "INVALID_REFRESH_TOKEN",
  "EMAIL_NOT_VERIFIED",
  "FORBIDDEN",
  "NOT_FOUND",
  "INVALID_VERIFICATION_CODE",
  "INVALID_RESET_TOKEN",
  "IDEMPOTENCY_CONFLICT",
  "RATE_LIMITED",
  "PASSWORD_BREACHED",
  "GATE_REQUIRED",
  "INVALID_MFA_CODE",
  "SESSION_EXPIRED",
  "STEP_UP_REQUIRED",
  "INTERNAL_ERROR",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export const ErrorCodeSchema = z.enum(ERROR_CODES);

/** Field-level validation codes. Each has a `validation.<code>` i18n entry. */
export const VALIDATION_ISSUE_CODES = [
  "invalid_type",
  "invalid_value",
  "too_small",
  "too_big",
  "invalid_format",
  "unrecognized_keys",
  "unknown",
] as const;

export type ValidationIssueCode = (typeof VALIDATION_ISSUE_CODES)[number];

export function isValidationIssueCode(value: string): value is ValidationIssueCode {
  return (VALIDATION_ISSUE_CODES as readonly string[]).includes(value);
}

export const ValidationIssueSchema = strictObject({
  path: z.string().max(256),
  code: z.enum(VALIDATION_ISSUE_CODES),
}).meta({ id: "ValidationIssue" });

export type ValidationIssue = z.infer<typeof ValidationIssueSchema>;

export const ErrorResponseSchema = strictObject({
  error: ErrorCodeSchema,
  messageKey: z.string().min(1).max(80).regex(/^error\.[A-Z_]+$/),
  details: z.array(ValidationIssueSchema).max(50).optional(),
  requestId: z.string().min(1).max(64).optional(),
}).meta({ id: "ErrorResponse" });

export type ErrorResponse = z.infer<typeof ErrorResponseSchema>;

export function errorMessageKey(code: ErrorCode): `error.${ErrorCode}` {
  return `error.${code}`;
}

/** Build the one error envelope the API returns. The message is never inlined. */
export function errorResponse(
  code: ErrorCode,
  options?: { details?: ValidationIssue[]; requestId?: string },
): ErrorResponse {
  return {
    error: code,
    messageKey: errorMessageKey(code),
    ...(options?.details ? { details: options.details } : {}),
    ...(options?.requestId ? { requestId: options.requestId } : {}),
  };
}

/** Map a Zod error to stable, translatable issue codes (never Zod's message text). */
export function toValidationIssues(error: z.ZodError): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  for (const issue of error.issues) {
    // An unknown key is reported per key so the client can name the offending field
    // instead of receiving one anonymous "unknown key" error (ADR-0011).
    if (issue.code === "unrecognized_keys") {
      for (const key of issue.keys) {
        issues.push({ path: String(key).slice(0, 256), code: "unrecognized_keys" });
      }
      continue;
    }
    issues.push({
      path: issue.path.map(String).join("."),
      code: isValidationIssueCode(issue.code) ? issue.code : "unknown",
    });
  }
  return issues.slice(0, 50);
}
