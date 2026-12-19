import type { MessageKey } from "@dr-pargal/i18n";
import { ApiError, type ApiErrorCode } from "./client";

const ERROR_KEYS: Partial<Record<ApiErrorCode, MessageKey>> = {
  VALIDATION_ERROR: "error.VALIDATION_ERROR",
  UNAUTHORIZED: "error.UNAUTHORIZED",
  INVALID_CREDENTIALS: "error.INVALID_CREDENTIALS",
  INVALID_REFRESH_TOKEN: "error.INVALID_REFRESH_TOKEN",
  EMAIL_NOT_VERIFIED: "error.EMAIL_NOT_VERIFIED",
  FORBIDDEN: "error.FORBIDDEN",
  NOT_FOUND: "error.NOT_FOUND",
  INVALID_VERIFICATION_CODE: "error.INVALID_VERIFICATION_CODE",
  INVALID_RESET_TOKEN: "error.INVALID_RESET_TOKEN",
  IDEMPOTENCY_CONFLICT: "error.IDEMPOTENCY_CONFLICT",
  RATE_LIMITED: "error.RATE_LIMITED",
  PASSWORD_BREACHED: "error.PASSWORD_BREACHED",
  GATE_REQUIRED: "error.GATE_REQUIRED",
  INVALID_MFA_CODE: "error.INVALID_MFA_CODE",
  SESSION_EXPIRED: "error.SESSION_EXPIRED",
  STEP_UP_REQUIRED: "error.STEP_UP_REQUIRED",
  PLAN_CHANGE_NOT_ALLOWED: "error.PLAN_CHANGE_NOT_ALLOWED",
  DEVICE_LIMIT_REACHED: "error.DEVICE_LIMIT_REACHED",
  INTERNAL_ERROR: "error.INTERNAL_ERROR",
  NETWORK: "app.offline.body",
  TIMEOUT: "app.offline.body",
  INVALID_RESPONSE: "app.error.body",
  HTTP_ERROR: "app.error.body",
};

/** Maps an API failure to the shared typed dictionary; nothing is inlined. */
export function errorMessageKey(error: unknown): MessageKey {
  if (error instanceof ApiError) {
    return ERROR_KEYS[error.code] ?? "app.error.body";
  }
  return "app.error.body";
}

export function isOfflineError(error: unknown): boolean {
  return error instanceof ApiError && (error.code === "NETWORK" || error.code === "TIMEOUT");
}
