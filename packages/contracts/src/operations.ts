import { z } from "zod";
import {
  AdminConfirmRequestSchema,
  AdminLoginRequestSchema,
  AdminLoginResponseSchema,
  AdminMeResponseSchema,
  AdminSessionResponseSchema,
  AdminStepUpRequestSchema,
  AdminStepUpResponseSchema,
} from "./admin-auth.js";
import {
  AppConfigQuerySchema,
  AppConfigResponseSchema,
} from "./app-config.js";
import {
  AcceptedResponseSchema,
  AuthSessionResponseSchema,
  EmailResendRequestSchema,
  EmailVerificationRequestSchema,
  LoginRequestSchema,
  LogoutRequestSchema,
  MeResponseSchema,
  PasswordResetConfirmRequestSchema,
  PasswordResetRequestSchema,
  RefreshRequestSchema,
  RegisterRequestSchema,
} from "./auth.js";
import {
  ConsentAcceptRequestSchema,
  ConsentAcceptResponseSchema,
  ConsentRequirementsResponseSchema,
} from "./consent.js";
import {
  AdminEntitlementAppendRequestSchema,
  EntitlementEventSchema,
  EntitlementListQuerySchema,
  EntitlementListResponseSchema,
  EntitlementParamsSchema,
  EntitlementReadResponseSchema,
} from "./entitlements.js";
import { ErrorResponseSchema, type ErrorCode } from "./errors.js";
import { HealthReadyResponseSchema, HealthResponseSchema } from "./health.js";

export type OperationTag =
  | "system"
  | "auth"
  | "consent"
  | "app"
  | "entitlements"
  | "admin";

export type OperationSecurity = "none" | "bearer" | "admin";

export type ResponseDefinition = {
  description: string;
  schema?: z.ZodType;
  /**
   * Documented error code(s) for this status, emitted as x-error-code (the first)
   * and x-error-codes (all). A status can have more than one cause: a 403 on an
   * admin route is the gate, a missing CSRF token, or a non-admin caller.
   */
  errorCode?: ErrorCode | readonly ErrorCode[];
};

export type OperationDefinition = {
  method: "get" | "post" | "put" | "patch" | "delete";
  path: string;
  operationId: string;
  summary: string;
  tags: OperationTag[];
  security: OperationSecurity;
  request?: {
    body?: z.ZodType;
    query?: z.ZodObject;
    params?: z.ZodObject;
  };
  /** Optional Idempotency-Key header; replay semantics are part of the contract. */
  idempotencyKey?: boolean;
  /**
   * Why this POST carries no Idempotency-Key. Required whenever idempotencyKey is
   * absent, so the omission is a recorded decision and not an oversight.
   */
  noIdempotencyKeyReason?: string;
  /** Maximum accepted request body size in bytes; emitted as x-max-body-bytes. */
  maxBodyBytes?: number;
  /** Admin state-changing operations require the X-CSRF-Token header. */
  requiresCsrf?: boolean;
  responses: Record<number, ResponseDefinition>;
};

const KiB = 1024;
const BODY_SMALL = 4 * KiB;
const BODY_MEDIUM = 8 * KiB;
const BODY_LARGE = 16 * KiB;

function error(code: ErrorCode, description: string): ResponseDefinition {
  return { description, schema: ErrorResponseSchema, errorCode: code };
}

const INTERNAL = error("INTERNAL_ERROR", "Unexpected server error.");
const VALIDATION = error("VALIDATION_ERROR", "Request failed schema validation.");
const IDEMPOTENCY = error(
  "IDEMPOTENCY_CONFLICT",
  "The same Idempotency-Key was reused with a different request body.",
);
const RATE_LIMITED = error(
  "RATE_LIMITED",
  "Too many attempts; retry after the indicated delay.",
);
const UNAUTHORIZED = error(
  "UNAUTHORIZED",
  "Access token missing, invalid, or expired.",
);
/**
 * One status can have several documented causes; the first code is the primary
 * x-error-code, and the body always carries the code that actually fired.
 */
function errors(
  codes: readonly ErrorCode[],
  description: string,
): ResponseDefinition {
  return { description, schema: ErrorResponseSchema, errorCode: codes };
}
const GATE = error(
  "GATE_REQUIRED",
  "The Cloudflare Access assertion is missing, invalid or expired; the gate refuses the request before authentication (ADR-0024 R-03).",
);
const GATE_OR_FORBIDDEN = errors(
  ["GATE_REQUIRED", "FORBIDDEN"],
  "The Access gate refused the request, the caller is not an active admin, or the X-CSRF-Token header is missing or invalid.",
);

export const OPERATIONS: OperationDefinition[] = [
  {
    method: "get",
    path: "/health/live",
    operationId: "getHealthLive",
    summary: "Process liveness; never depends on a downstream service.",
    tags: ["system"],
    security: "none",
    responses: {
      200: { description: "Process is alive.", schema: HealthResponseSchema },
      500: INTERNAL,
    },
  },
  {
    method: "get",
    path: "/health/ready",
    operationId: "getHealthReady",
    summary: "Readiness; fails when a required dependency is unavailable.",
    tags: ["system"],
    security: "none",
    responses: {
      200: { description: "Ready to serve authenticated traffic.", schema: HealthReadyResponseSchema },
      503: {
        description: "Not ready; the database dependency is unavailable or not configured.",
        schema: HealthReadyResponseSchema,
      },
      500: INTERNAL,
    },
  },
  {
    method: "post",
    path: "/v1/auth/register",
    operationId: "register",
    summary: "Request account creation; always 202 with a generic body.",
    tags: ["auth"],
    security: "none",
    request: { body: RegisterRequestSchema },
    idempotencyKey: true,
    maxBodyBytes: BODY_LARGE,
    responses: {
      202: {
        description:
          "Accepted. The identical body is returned whether the email is new or already registered; a verification email is sent only when appropriate.",
        schema: AcceptedResponseSchema,
      },
      400: VALIDATION,
      409: IDEMPOTENCY,
      422: error(
        "PASSWORD_BREACHED",
        "The password appears in a public breach corpus and cannot be used.",
      ),
      429: RATE_LIMITED,
      500: INTERNAL,
    },
  },
  {
    method: "post",
    path: "/v1/auth/login",
    operationId: "login",
    summary: "Exchange email, password, and device metadata for a session.",
    tags: ["auth"],
    security: "none",
    request: { body: LoginRequestSchema },
    idempotencyKey: true,
    maxBodyBytes: BODY_MEDIUM,
    responses: {
      200: { description: "Authenticated session.", schema: AuthSessionResponseSchema },
      400: VALIDATION,
      401: error("INVALID_CREDENTIALS", "Email or password is incorrect."),
      403: error(
        "EMAIL_NOT_VERIFIED",
        "Returned only after the password is verified; it never reveals account existence to a caller without the correct password.",
      ),
      409: IDEMPOTENCY,
      429: RATE_LIMITED,
      500: INTERNAL,
    },
  },
  {
    method: "post",
    path: "/v1/auth/refresh",
    operationId: "refreshSession",
    summary: "Rotate a refresh token and issue a new access token.",
    tags: ["auth"],
    security: "none",
    request: { body: RefreshRequestSchema },
    idempotencyKey: true,
    maxBodyBytes: BODY_SMALL,
    responses: {
      200: { description: "Rotated session.", schema: AuthSessionResponseSchema },
      400: VALIDATION,
      401: error("INVALID_REFRESH_TOKEN", "Refresh token is invalid or already used."),
      409: IDEMPOTENCY,
      500: INTERNAL,
    },
  },
  {
    method: "post",
    path: "/v1/auth/logout",
    operationId: "logout",
    summary: "Revoke the presented refresh token. Idempotent.",
    tags: ["auth"],
    security: "none",
    request: { body: LogoutRequestSchema },
    idempotencyKey: true,
    maxBodyBytes: BODY_SMALL,
    responses: {
      204: { description: "Session revoked or already absent." },
      400: VALIDATION,
      409: IDEMPOTENCY,
      500: INTERNAL,
    },
  },
  {
    method: "get",
    path: "/v1/auth/me",
    operationId: "getMe",
    summary: "Read the authenticated student profile.",
    tags: ["auth"],
    security: "bearer",
    responses: {
      200: { description: "Current profile.", schema: MeResponseSchema },
      401: UNAUTHORIZED,
      500: INTERNAL,
    },
  },
  {
    method: "post",
    path: "/v1/auth/email/verify",
    operationId: "verifyEmail",
    summary: "Verify an email with the 6-digit code and issue a session.",
    tags: ["auth"],
    security: "none",
    request: { body: EmailVerificationRequestSchema },
    idempotencyKey: true,
    maxBodyBytes: BODY_SMALL,
    responses: {
      200: { description: "Email verified; session issued.", schema: AuthSessionResponseSchema },
      400: VALIDATION,
      422: error(
        "INVALID_VERIFICATION_CODE",
        "The verification code is invalid, expired, or has exhausted its attempts.",
      ),
      409: IDEMPOTENCY,
      429: RATE_LIMITED,
      500: INTERNAL,
    },
  },
  {
    method: "post",
    path: "/v1/auth/email/resend",
    operationId: "resendEmailCode",
    summary: "Request another verification code; always 202 with a generic body.",
    tags: ["auth"],
    security: "none",
    request: { body: EmailResendRequestSchema },
    idempotencyKey: true,
    maxBodyBytes: BODY_SMALL,
    responses: {
      202: {
        description:
          "Accepted. The identical body is returned whether or not the email belongs to an account.",
        schema: AcceptedResponseSchema,
      },
      400: VALIDATION,
      409: IDEMPOTENCY,
      429: RATE_LIMITED,
      500: INTERNAL,
    },
  },
  {
    method: "post",
    path: "/v1/auth/password-reset/request",
    operationId: "requestPasswordReset",
    summary: "Request a reset token; always 202 with a generic body.",
    tags: ["auth"],
    security: "none",
    request: { body: PasswordResetRequestSchema },
    idempotencyKey: true,
    maxBodyBytes: BODY_SMALL,
    responses: {
      202: {
        description:
          "Accepted. The identical body is returned whether or not the email belongs to an account.",
        schema: AcceptedResponseSchema,
      },
      400: VALIDATION,
      409: IDEMPOTENCY,
      429: RATE_LIMITED,
      500: INTERNAL,
    },
  },
  {
    method: "post",
    path: "/v1/auth/password-reset/confirm",
    operationId: "confirmPasswordReset",
    summary: "Set a new password with a long single-use reset token.",
    tags: ["auth"],
    security: "none",
    request: { body: PasswordResetConfirmRequestSchema },
    idempotencyKey: true,
    maxBodyBytes: BODY_MEDIUM,
    responses: {
      204: { description: "Password changed; all sessions revoked." },
      400: VALIDATION,
      409: IDEMPOTENCY,
      422: error(
        "INVALID_RESET_TOKEN",
        "The reset token is invalid, expired, or already used. A rejected new password (PASSWORD_BREACHED) also answers 422.",
      ),
      429: RATE_LIMITED,
      500: INTERNAL,
    },
  },
  {
    method: "get",
    path: "/v1/consent/requirements",
    operationId: "getConsentRequirements",
    summary: "Current consent text versions and hashes (bounded set, max 10).",
    tags: ["consent"],
    security: "none",
    responses: {
      200: {
        description: "Consent requirements.",
        schema: ConsentRequirementsResponseSchema,
      },
      500: INTERNAL,
    },
  },
  {
    method: "post",
    path: "/v1/consent/accept",
    operationId: "acceptConsent",
    summary: "Record consent acceptance for the authenticated student.",
    tags: ["consent"],
    security: "bearer",
    request: { body: ConsentAcceptRequestSchema },
    idempotencyKey: true,
    maxBodyBytes: BODY_MEDIUM,
    responses: {
      201: {
        description: "Consent recorded.",
        schema: ConsentAcceptResponseSchema,
      },
      400: VALIDATION,
      401: UNAUTHORIZED,
      409: IDEMPOTENCY,
      500: INTERNAL,
    },
  },
  {
    method: "get",
    path: "/v1/app/config",
    operationId: "getAppConfig",
    summary: "Version gate, update decision, and feature flags for the installed build.",
    tags: ["app"],
    security: "none",
    request: { query: AppConfigQuerySchema },
    responses: {
      200: { description: "App configuration.", schema: AppConfigResponseSchema },
      400: VALIDATION,
      500: INTERNAL,
    },
  },
  {
    method: "get",
    path: "/v1/entitlements",
    operationId: "listEntitlements",
    summary: "List the authenticated student's active entitlements, paginated.",
    tags: ["entitlements"],
    security: "bearer",
    request: { query: EntitlementListQuerySchema },
    responses: {
      200: {
        description: "One bounded page of active entitlements.",
        schema: EntitlementListResponseSchema,
      },
      400: VALIDATION,
      401: UNAUTHORIZED,
      429: RATE_LIMITED,
      500: INTERNAL,
    },
  },
  {
    method: "get",
    path: "/v1/entitlements/{courseId}",
    operationId: "readEntitlement",
    summary: "Read the authenticated student's entitlement for one course.",
    tags: ["entitlements"],
    security: "bearer",
    request: { params: EntitlementParamsSchema },
    responses: {
      200: {
        description: "Derived access for the course.",
        schema: EntitlementReadResponseSchema,
      },
      401: UNAUTHORIZED,
      404: error("NOT_FOUND", "Course not found."),
      429: RATE_LIMITED,
      500: INTERNAL,
    },
  },
  {
    method: "post",
    path: "/v1/admin/entitlements",
    operationId: "appendEntitlement",
    summary:
      "Grant or revoke a student's entitlement; the append-only ledger decides, and the Idempotency-Key decides duplicates.",
    tags: ["admin", "entitlements"],
    security: "admin",
    request: { body: AdminEntitlementAppendRequestSchema },
    idempotencyKey: true,
    maxBodyBytes: BODY_SMALL,
    requiresCsrf: true,
    responses: {
      201: {
        description: "The event was created; one event and one audit row exist for this key.",
        schema: EntitlementEventSchema,
      },
      200: {
        description:
          "The Idempotency-Key already produced this event; the original event is returned and nothing is written.",
        schema: EntitlementEventSchema,
      },
      400: VALIDATION,
      401: UNAUTHORIZED,
      403: GATE_OR_FORBIDDEN,
      404: error("NOT_FOUND", "The user or the course does not exist."),
      409: IDEMPOTENCY,
      429: RATE_LIMITED,
      500: INTERNAL,
    },
  },
  {
    method: "post",
    path: "/v1/admin/auth/login",
    operationId: "adminLogin",
    summary: "Step 1: verify email and password and return a five-minute mobile-confirmation challenge.",
    tags: ["admin"],
    security: "none",
    request: { body: AdminLoginRequestSchema },
    maxBodyBytes: BODY_SMALL,
    noIdempotencyKeyReason:
      "The response carries a single-use five-minute challenge; storing it to replay would put a credential at rest, which ADR-0024 forbids.",
    responses: {
      200: {
        description: "Challenge issued; no session exists yet.",
        schema: AdminLoginResponseSchema,
      },
      400: VALIDATION,
      401: error("INVALID_CREDENTIALS", "Email or password is incorrect."),
      403: GATE,
      429: RATE_LIMITED,
      500: INTERNAL,
    },
  },
  {
    method: "post",
    path: "/v1/admin/auth/confirm",
    operationId: "adminConfirm",
    summary: "Step 2: confirm the six-digit code, create the session and set the __Host cookie.",
    tags: ["admin"],
    security: "none",
    request: { body: AdminConfirmRequestSchema },
    maxBodyBytes: BODY_SMALL,
    noIdempotencyKeyReason:
      "The TOTP code is single-use per time step, so a replay is refused by 422 without storing a session or a token.",
    responses: {
      200: {
        description: "Admin session established; cookie set; access and CSRF tokens returned.",
        schema: AdminSessionResponseSchema,
      },
      400: VALIDATION,
      401: error("INVALID_CREDENTIALS", "The owner account is no longer eligible."),
      403: GATE,
      422: error("INVALID_MFA_CODE", "The code is invalid, expired, replayed or the challenge is spent."),
      429: RATE_LIMITED,
      500: INTERNAL,
    },
  },
  {
    method: "post",
    path: "/v1/admin/auth/refresh",
    operationId: "adminRefresh",
    summary: "Rotate the __Host cookie token and return a new in-memory access token.",
    tags: ["admin"],
    security: "none",
    maxBodyBytes: BODY_SMALL,
    noIdempotencyKeyReason:
      "Rotation is compare-and-swap: a replayed token is treated as reuse and revokes the family by design (KI-49), so a stored replay would be less safe than the refusal.",
    responses: {
      200: {
        description: "Session rotated; a new cookie and access token are returned.",
        schema: AdminSessionResponseSchema,
      },
      401: error("SESSION_EXPIRED", "The session is idle, revoked or past its absolute cap."),
      403: GATE,
      429: RATE_LIMITED,
      500: INTERNAL,
    },
  },
  {
    method: "post",
    path: "/v1/admin/auth/step-up",
    operationId: "adminStepUp",
    summary: "Confirm a sensitive action with the mobile code; returns a one-use action-bound token.",
    tags: ["admin"],
    security: "admin",
    request: { body: AdminStepUpRequestSchema },
    maxBodyBytes: BODY_SMALL,
    requiresCsrf: true,
    noIdempotencyKeyReason:
      "The step-up token is single-use and action-bound, so a replay is refused by the token itself; storing it would put a credential at rest.",
    responses: {
      200: {
        description: "Step-up confirmed; the action may proceed once within five minutes.",
        schema: AdminStepUpResponseSchema,
      },
      400: VALIDATION,
      401: UNAUTHORIZED,
      403: GATE_OR_FORBIDDEN,
      422: error("INVALID_MFA_CODE", "The code is invalid, expired or replayed."),
      429: RATE_LIMITED,
      500: INTERNAL,
    },
  },
  {
    method: "post",
    path: "/v1/admin/auth/logout",
    operationId: "adminLogout",
    summary: "End the admin session and clear the cookie.",
    tags: ["admin"],
    security: "admin",
    requiresCsrf: true,
    noIdempotencyKeyReason:
      "Revoking an already revoked session returns 204, so a plain retry is already safe.",
    responses: {
      204: { description: "Admin session ended." },
      401: UNAUTHORIZED,
      403: GATE_OR_FORBIDDEN,
      500: INTERNAL,
    },
  },
  {
    method: "get",
    path: "/v1/admin/auth/me",
    operationId: "adminMe",
    summary: "Read the current admin session and CSRF token.",
    tags: ["admin"],
    security: "admin",
    responses: {
      200: { description: "Current admin identity and CSRF token.", schema: AdminMeResponseSchema },
      401: UNAUTHORIZED,
      403: GATE,
      500: INTERNAL,
    },
  },
];
