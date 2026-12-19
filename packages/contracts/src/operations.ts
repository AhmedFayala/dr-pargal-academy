import { z } from "zod";
import {
  AdminConfirmRequestSchema,
  AdminEnrolmentBeginRequestSchema,
  AdminEnrolmentBeginResponseSchema,
  AdminEnrolmentCompleteRequestSchema,
  AdminEnrolmentCompleteResponseSchema,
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
  CatalogCourseDetailSchema,
  CatalogCourseListResponseSchema,
  CatalogCourseParamsSchema,
  CatalogListQuerySchema,
} from "./catalog.js";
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
  UpdateMeRequestSchema,
} from "./auth.js";
import {
  ConsentAcceptRequestSchema,
  ConsentAcceptResponseSchema,
  ConsentRecordsResponseSchema,
  ConsentRequirementsResponseSchema,
} from "./consent.js";
import {
  DeviceListResponseSchema,
  DeviceManagementSessionResponseSchema,
  DeviceManagementVerifyRequestSchema,
  DeviceParamsSchema,
} from "./devices.js";
import {
  AdminEntitlementAppendRequestSchema,
  EntitlementEventSchema,
  EntitlementHistoryQuerySchema,
  EntitlementHistoryResponseSchema,
  EntitlementListQuerySchema,
  EntitlementListResponseSchema,
  EntitlementParamsSchema,
  EntitlementQuoteQuerySchema,
  EntitlementReadResponseSchema,
  StudentSubscriptionQuoteSchema,
} from "./entitlements.js";
import { ErrorResponseSchema, type ErrorCode } from "./errors.js";
import {
  AdminAuditListQuerySchema,
  AdminAuditListResponseSchema,
  AdminCourseDetailSchema,
  AdminCoursesListQuerySchema,
  AdminCourseListResponseSchema,
  AdminCourseMutationResponseSchema,
  AdminCourseParamsSchema,
  AdminCourseStatusRequestSchema,
  AdminCreateCourseRequestSchema,
  AdminCreateLessonRequestSchema,
  AdminCreatePlanRequestSchema,
  AdminEntitlementGrantRequestSchema,
  AdminEntitlementGrantResponseSchema,
  AdminEntitlementRevokeRequestSchema,
  AdminLessonMutationResponseSchema,
  AdminLessonParamsSchema,
  AdminLessonStatusRequestSchema,
  AdminOverviewResponseSchema,
  AdminOwnerParamsSchema,
  AdminOwnerSessionRevokeRequestSchema,
  AdminOwnerSessionRevokeResponseSchema,
  AdminPaymentDetailSchema,
  AdminPaymentListResponseSchema,
  AdminPaymentMutationResponseSchema,
  AdminPaymentParamsSchema,
  AdminPaymentsListQuerySchema,
  AdminPlanListResponseSchema,
  AdminPlanMutationResponseSchema,
  AdminPlanParamsSchema,
  AdminPlansListQuerySchema,
  AdminRecordPaymentRequestSchema,
  AdminRecordPaymentResponseSchema,
  AdminRefundRequestSchema,
  AdminReportsQuerySchema,
  AdminReportsResponseSchema,
  AdminSettingsResponseSchema,
  AdminStudentDetailResponseSchema,
  AdminStudentListResponseSchema,
  AdminStudentParamsSchema,
  AdminStudentStatusRequestSchema,
  AdminStudentStatusResponseSchema,
  AdminStudentsListQuerySchema,
  AdminSubscriptionQuoteQuerySchema,
  AdminSubscriptionQuoteSchema,
  AdminUpdatePlanRequestSchema,
} from "./admin-sections.js";
import { HealthReadyResponseSchema, HealthResponseSchema } from "./health.js";

export type OperationTag =
  | "system"
  | "auth"
  | "consent"
  | "app"
  | "catalog"
  | "entitlements"
  | "devices"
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

/**
 * A sensitive operation (spec 0006 §2.3). A per-action action needs a fresh
 * confirmation token bound to one action, single use and five minutes long; a
 * routine action may also proceed inside the session-bound ten-minute elevation
 * window opened by one confirmation (ADR-0026). The 403 body names the action in
 * `details.action`, and the error shape is identical for both classes.
 */
const GATE_OR_FORBIDDEN_OR_STEP_UP = errors(
  ["GATE_REQUIRED", "FORBIDDEN", "STEP_UP_REQUIRED"],
  "The gate refused the request, the caller is not an active owner, the X-CSRF-Token header is missing or invalid, the step-up token is missing, expired, already consumed or bound to a different action, or a routine action has no open elevation window for this session.",
);

/** Every admin read authenticates the session; an idle or revoked one fails closed. */
const ADMIN_SESSION_UNAUTHORIZED = errors(
  ["UNAUTHORIZED", "SESSION_EXPIRED"],
  "The access token is missing or invalid, or the admin session is idle past 15 minutes, revoked, or past its 8-hour cap.",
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
      403: errors(
        ["EMAIL_NOT_VERIFIED", "DEVICE_LIMIT_REACHED"],
        "Returned only after the password is verified. EMAIL_NOT_VERIFIED means the address is unconfirmed; DEVICE_LIMIT_REACHED means the account already has the maximum active devices and an emailed device-management code was queued so the student can list and revoke devices.",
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
    method: "patch",
    path: "/v1/auth/me",
    operationId: "updateMe",
    summary:
      "Update the authenticated student's display name and locale. Email, password, role and status are not editable.",
    tags: ["auth"],
    security: "bearer",
    request: { body: UpdateMeRequestSchema },
    maxBodyBytes: BODY_SMALL,
    responses: {
      200: { description: "Updated profile.", schema: MeResponseSchema },
      400: VALIDATION,
      401: UNAUTHORIZED,
      429: RATE_LIMITED,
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
      403: error(
        "DEVICE_LIMIT_REACHED",
        "The account is already at the active-device cap; the email is verified and an emailed device-management code was queued instead of a session.",
      ),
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
    path: "/v1/consent/records",
    operationId: "listConsentRecords",
    summary:
      "Read back the authenticated student's stored consent records, one item per accepted policy (newest first).",
    tags: ["consent"],
    security: "bearer",
    responses: {
      200: {
        description:
          "Stored consent records for the caller only, ordered by acceptedAt descending with policyKind ascending tie-break.",
        schema: ConsentRecordsResponseSchema,
      },
      401: UNAUTHORIZED,
      429: RATE_LIMITED,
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
      404: error("NOT_FOUND", "No active release is published for this platform."),
      429: RATE_LIMITED,
      500: INTERNAL,
    },
  },
  // --------------------------------------------------- student catalog (B3, ADR-0032)

  {
    method: "get",
    path: "/v1/courses",
    operationId: "listCourses",
    summary:
      "List published courses, owned first, one card per course with truthful access state; paginated.",
    tags: ["catalog"],
    security: "bearer",
    request: { query: CatalogListQuerySchema },
    responses: {
      200: {
        description:
          "One bounded page of published courses ordered hasAccess DESC, slug ASC; draft and archived courses are absent; expiresAt is null unless active access has a finite end.",
        schema: CatalogCourseListResponseSchema,
      },
      400: VALIDATION,
      401: UNAUTHORIZED,
      429: RATE_LIMITED,
      500: INTERNAL,
    },
  },
  {
    method: "get",
    path: "/v1/courses/{id}",
    operationId: "readCourse",
    summary:
      "Read one published course with its published lectures in position order, duration, publication time, and per-student access state.",
    tags: ["catalog"],
    security: "bearer",
    request: { params: CatalogCourseParamsSchema },
    responses: {
      200: {
        description:
          "The published course and its published lessons (draft lessons omitted); unknown, draft, and archived ids answer the same 404. durationSeconds 0 means unknown.",
        schema: CatalogCourseDetailSchema,
      },
      400: VALIDATION,
      401: UNAUTHORIZED,
      404: error("NOT_FOUND", "No published course with this id."),
      429: RATE_LIMITED,
      500: INTERNAL,
    },
  },

  {
    method: "get",
    path: "/v1/entitlements",
    operationId: "listEntitlements",
    summary:
      "List the authenticated student's active entitlements with plan snapshot, start, expiry, and server-computed days remaining, paginated.",
    tags: ["entitlements"],
    security: "bearer",
    request: { query: EntitlementListQuerySchema },
    responses: {
      200: {
        description:
          "One bounded page of active entitlements; each carries the plan snapshot (duration from the grant), grantedAt, expiresAt, and daysRemaining (null only for lifetime).",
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
    path: "/v1/entitlements/history",
    operationId: "listEntitlementHistory",
    summary:
      "List the authenticated student's entitlement history newest-first: grants, upgrades, renewals, revocations, refunds, chargebacks, and derived expiries.",
    tags: ["entitlements"],
    security: "bearer",
    request: { query: EntitlementHistoryQuerySchema },
    responses: {
      200: {
        description:
          "One bounded page ordered by ledger sequence descending (a derived expiry follows its grant); amounts and plan refs are present only on grant entries; internal ledger fields (reason, actor, source, external reference, idempotency key, sequence) are never included.",
        schema: EntitlementHistoryResponseSchema,
      },
      400: VALIDATION,
      401: UNAUTHORIZED,
      429: RATE_LIMITED,
      500: INTERNAL,
    },
  },
  {
    method: "get",
    path: "/v1/entitlements/{courseId}/subscription-quote",
    operationId: "studentSubscriptionQuote",
    summary:
      "Quote a renewal or upgrade for a chosen plan on a course the student actively holds, using the same pure rule as the admin quote.",
    tags: ["entitlements"],
    security: "bearer",
    request: { params: EntitlementParamsSchema, query: EntitlementQuoteQuerySchema },
    responses: {
      200: {
        description:
          "The plan transition plus remaining days, deducted value (from the amount actually paid for the current plan), the chosen plan's full price, amount due (never below zero), and new expiry.",
        schema: StudentSubscriptionQuoteSchema,
      },
      400: VALIDATION,
      401: UNAUTHORIZED,
      404: error(
        "NOT_FOUND",
        "No actively held course, or no active plan for this course (identical envelope; no probing oracle).",
      ),
      409: error(
        "PLAN_CHANGE_NOT_ALLOWED",
        "A shorter plan, an equal-duration different plan, or any change from a lifetime plan is refused while the subscription is active.",
      ),
      429: RATE_LIMITED,
      500: INTERNAL,
    },
  },
  {
    method: "get",
    path: "/v1/entitlements/{courseId}",
    operationId: "readEntitlement",
    summary:
      "Read the authenticated student's entitlement for one course with plan snapshot, start, expiry, and server-computed days remaining.",
    tags: ["entitlements"],
    security: "bearer",
    request: { params: EntitlementParamsSchema },
    responses: {
      200: {
        description:
          "Derived access for the course: active grants (and expired grants) carry the plan snapshot, grantedAt, expiresAt, and daysRemaining; a revoked or absent grant has null plan and daysRemaining 0; lifetime active access has expiresAt null and daysRemaining null.",
        schema: EntitlementReadResponseSchema,
      },
      400: VALIDATION,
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
      404: error("NOT_FOUND", "The user, course or plan does not exist."),
      409: {
        ...IDEMPOTENCY,
        description:
          "Idempotency-Key reused with a different body (IDEMPOTENCY_CONFLICT), or the plan change is not allowed while the subscription is active (PLAN_CHANGE_NOT_ALLOWED).",
      },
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
    summary:
      "Confirm a sensitive action with the mobile code; opens a ten-minute routine window or returns a one-use action-bound token.",
    tags: ["admin"],
    security: "admin",
    request: { body: AdminStepUpRequestSchema },
    maxBodyBytes: BODY_SMALL,
    requiresCsrf: true,
    noIdempotencyKeyReason:
      "The step-up token is single-use and action-bound, so a replay is refused by the token itself; storing it would put a credential at rest.",
    responses: {
      200: {
        description:
          "Step-up confirmed; routine actions may proceed in this session for ten minutes, or the per-action token may proceed once within five minutes.",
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

  {
    method: "post",
    path: "/v1/admin/enrolment/begin",
    operationId: "adminEnrolmentBegin",
    summary:
      "First enrolment step: validate the gate-bound single-use token and return the TOTP URI once.",
    tags: ["admin"],
    security: "none",
    request: { body: AdminEnrolmentBeginRequestSchema },
    maxBodyBytes: BODY_SMALL,
    noIdempotencyKeyReason:
      "Each begin call issues a fresh pending TOTP secret, so repeating it is intentional and a stored replay would put a secret at rest.",
    responses: {
      200: {
        description: "Enrolment token accepted; the TOTP URI is shown once over the gated channel.",
        schema: AdminEnrolmentBeginResponseSchema,
      },
      400: VALIDATION,
      403: GATE_OR_FORBIDDEN,
      429: RATE_LIMITED,
      500: INTERNAL,
    },
  },
  {
    method: "post",
    path: "/v1/admin/enrolment/complete",
    operationId: "adminEnrolmentComplete",
    summary:
      "First enrolment final step: set the owner's own password and confirm the TOTP secret; consumes the token once.",
    tags: ["admin"],
    security: "none",
    request: { body: AdminEnrolmentCompleteRequestSchema },
    maxBodyBytes: BODY_SMALL,
    noIdempotencyKeyReason:
      "The enrolment token is single-use and consumed atomically; a replay is refused by the token itself.",
    responses: {
      200: {
        description: "Owner enrolment completed; the token is consumed and a session is not created.",
        schema: AdminEnrolmentCompleteResponseSchema,
      },
      400: VALIDATION,
      403: GATE_OR_FORBIDDEN,
      422: errors(
        ["INVALID_MFA_CODE", "PASSWORD_BREACHED"],
        "The six-digit code is invalid, or the chosen password is known-compromised.",
      ),
      429: RATE_LIMITED,
      500: INTERNAL,
    },
  },

  // ------------------------------------------------ 1. overview (spec 0006 §2.3)

  {
    method: "get",
    path: "/v1/admin/overview",
    operationId: "adminOverview",
    summary:
      "Four KPI cards, twelve weeks of revenue (current against the previous twelve), and the latest payments.",
    tags: ["admin"],
    security: "admin",
    responses: {
      200: {
        description:
          "KPI window is the last 28 days; the chart carries twelve weeks ending with the current week, oldest first.",
        schema: AdminOverviewResponseSchema,
      },
      401: ADMIN_SESSION_UNAUTHORIZED,
      403: GATE_OR_FORBIDDEN,
      429: RATE_LIMITED,
      500: INTERNAL,
    },
  },

  // ------------------------------------------------------- 2. students

  {
    method: "get",
    path: "/v1/admin/students",
    operationId: "adminListStudents",
    summary: "Searchable, status-filtered student list, paginated.",
    tags: ["admin"],
    security: "admin",
    request: { query: AdminStudentsListQuerySchema },
    responses: {
      200: {
        description: "One bounded page of students, newest first.",
        schema: AdminStudentListResponseSchema,
      },
      400: VALIDATION,
      401: ADMIN_SESSION_UNAUTHORIZED,
      403: GATE_OR_FORBIDDEN,
      429: RATE_LIMITED,
      500: INTERNAL,
    },
  },
  {
    method: "get",
    path: "/v1/admin/students/{id}",
    operationId: "adminReadStudent",
    summary: "Student detail: profile, derived entitlements, and recent payments.",
    tags: ["admin"],
    security: "admin",
    request: { params: AdminStudentParamsSchema },
    responses: {
      200: {
        description:
          "Entitlements come from the derived ledger view; payments are the newest 25 orders.",
        schema: AdminStudentDetailResponseSchema,
      },
      400: VALIDATION,
      401: ADMIN_SESSION_UNAUTHORIZED,
      403: GATE_OR_FORBIDDEN,
      404: error("NOT_FOUND", "No such student."),
      429: RATE_LIMITED,
      500: INTERNAL,
    },
  },
  {
    method: "get",
    path: "/v1/admin/students/{id}/subscription-quote",
    operationId: "adminSubscriptionQuote",
    summary:
      "Quote a subscription or upgrade for one student and plan using the same rule the mutation applies.",
    tags: ["admin"],
    security: "admin",
    request: { params: AdminStudentParamsSchema, query: AdminSubscriptionQuoteQuerySchema },
    responses: {
      200: {
        description:
          "The plan transition and exact piastre amounts; a refused transition is 409 PLAN_CHANGE_NOT_ALLOWED.",
        schema: AdminSubscriptionQuoteSchema,
      },
      400: VALIDATION,
      401: ADMIN_SESSION_UNAUTHORIZED,
      403: GATE_OR_FORBIDDEN,
      404: error("NOT_FOUND", "No such student or plan."),
      409: error(
        "PLAN_CHANGE_NOT_ALLOWED",
        "A downgrade, equal-duration plan change, or any change from a lifetime plan is refused while the subscription is active.",
      ),
      429: RATE_LIMITED,
      500: INTERNAL,
    },
  },
  {
    method: "post",
    path: "/v1/admin/students/{id}/entitlements",
    operationId: "adminGrantEntitlement",
    summary:
      "Grant a plan subscription; a sensitive action that needs an entitlement.grant step-up. Upgrades, renewals and deductions follow ADR-0027.",
    tags: ["admin"],
    security: "admin",
    request: { body: AdminEntitlementGrantRequestSchema, params: AdminStudentParamsSchema },
    idempotencyKey: true,
    maxBodyBytes: BODY_SMALL,
    requiresCsrf: true,
    responses: {
      201: {
        description: "The grant was appended to the ledger together with its audit row.",
        schema: AdminEntitlementGrantResponseSchema,
      },
      200: {
        description:
          "The Idempotency-Key already produced this event; the original event is returned and nothing is written.",
        schema: AdminEntitlementGrantResponseSchema,
      },
      400: VALIDATION,
      401: ADMIN_SESSION_UNAUTHORIZED,
      403: GATE_OR_FORBIDDEN_OR_STEP_UP,
      404: error("NOT_FOUND", "The student, course or plan does not exist."),
      409: {
        ...IDEMPOTENCY,
        description:
          "Idempotency-Key reused with a different body (IDEMPOTENCY_CONFLICT), or the plan change is not allowed while the subscription is active (PLAN_CHANGE_NOT_ALLOWED).",
      },
      429: RATE_LIMITED,
      500: INTERNAL,
    },
  },
  {
    method: "post",
    path: "/v1/admin/students/{id}/entitlements/revoke",
    operationId: "adminRevokeEntitlement",
    summary:
      "Revoke a course entitlement; a sensitive action that needs an entitlement.revoke step-up.",
    tags: ["admin"],
    security: "admin",
    request: { body: AdminEntitlementRevokeRequestSchema, params: AdminStudentParamsSchema },
    idempotencyKey: true,
    maxBodyBytes: BODY_SMALL,
    requiresCsrf: true,
    responses: {
      201: {
        description: "The revoke was appended to the ledger together with its audit row.",
        schema: EntitlementEventSchema,
      },
      200: {
        description:
          "The Idempotency-Key already produced this event; the original event is returned and nothing is written.",
        schema: EntitlementEventSchema,
      },
      400: VALIDATION,
      401: ADMIN_SESSION_UNAUTHORIZED,
      403: GATE_OR_FORBIDDEN_OR_STEP_UP,
      404: error("NOT_FOUND", "The student or the course does not exist."),
      409: IDEMPOTENCY,
      429: RATE_LIMITED,
      500: INTERNAL,
    },
  },
  {
    method: "post",
    path: "/v1/admin/students/{id}/status",
    operationId: "adminSetStudentStatus",
    summary:
      "Disable or re-enable a student account; the step-up action is student.disable or student.enable.",
    tags: ["admin"],
    security: "admin",
    request: { body: AdminStudentStatusRequestSchema, params: AdminStudentParamsSchema },
    idempotencyKey: true,
    maxBodyBytes: BODY_SMALL,
    requiresCsrf: true,
    responses: {
      200: {
        description: "The student row was written with the requested status, in one transaction with its audit row.",
        schema: AdminStudentStatusResponseSchema,
      },
      400: VALIDATION,
      401: ADMIN_SESSION_UNAUTHORIZED,
      403: GATE_OR_FORBIDDEN_OR_STEP_UP,
      404: error("NOT_FOUND", "No such student."),
      409: IDEMPOTENCY,
      429: RATE_LIMITED,
      500: INTERNAL,
    },
  },

  // ------------------------------------------------------- 3. payments

  {
    method: "get",
    path: "/v1/admin/payments",
    operationId: "adminListPayments",
    summary: "Orders list with a status filter, paginated.",
    tags: ["admin"],
    security: "admin",
    request: { query: AdminPaymentsListQuerySchema },
    responses: {
      200: {
        description: "One bounded page of orders, newest first.",
        schema: AdminPaymentListResponseSchema,
      },
      400: VALIDATION,
      401: ADMIN_SESSION_UNAUTHORIZED,
      403: GATE_OR_FORBIDDEN,
      429: RATE_LIMITED,
      500: INTERNAL,
    },
  },
  {
    method: "get",
    path: "/v1/admin/payments/{id}",
    operationId: "adminReadPayment",
    summary: "One order with its student and the student's entitlements.",
    tags: ["admin"],
    security: "admin",
    request: { params: AdminPaymentParamsSchema },
    responses: {
      200: { description: "The order, its student and the derived entitlements.", schema: AdminPaymentDetailSchema },
      400: VALIDATION,
      401: ADMIN_SESSION_UNAUTHORIZED,
      403: GATE_OR_FORBIDDEN,
      404: error("NOT_FOUND", "No such order."),
      429: RATE_LIMITED,
      500: INTERNAL,
    },
  },
  {
    method: "post",
    path: "/v1/admin/payments",
    operationId: "adminRecordPayment",
    summary:
      "Record a manually verified transfer and subscribe the student to a plan; needs a payment.verify step-up. The server computes the upgrade deduction.",
    tags: ["admin"],
    security: "admin",
    request: { body: AdminRecordPaymentRequestSchema },
    idempotencyKey: true,
    maxBodyBytes: BODY_SMALL,
    requiresCsrf: true,
    responses: {
      201: {
        description:
          "The paid order, the subscribed entitlement, the subscription record and the audit row were written in one transaction.",
        schema: AdminRecordPaymentResponseSchema,
      },
      200: {
        description: "The Idempotency-Key already produced this payment; nothing was written.",
        schema: AdminRecordPaymentResponseSchema,
      },
      400: VALIDATION,
      401: ADMIN_SESSION_UNAUTHORIZED,
      403: GATE_OR_FORBIDDEN_OR_STEP_UP,
      404: error("NOT_FOUND", "The student, course or plan does not exist."),
      409: {
        ...IDEMPOTENCY,
        description:
          "Idempotency-Key reused with a different body (IDEMPOTENCY_CONFLICT), or the plan change is not allowed while the subscription is active (PLAN_CHANGE_NOT_ALLOWED).",
      },
      429: RATE_LIMITED,
      500: INTERNAL,
    },
  },
  {
    method: "post",
    path: "/v1/admin/payments/{id}/refund",
    operationId: "adminRefundPayment",
    summary:
      "Refund a captured order in full, revoke the entitlement, and audit it; needs a payment.refund step-up.",
    tags: ["admin"],
    security: "admin",
    request: { body: AdminRefundRequestSchema, params: AdminPaymentParamsSchema },
    idempotencyKey: true,
    maxBodyBytes: BODY_SMALL,
    requiresCsrf: true,
    responses: {
      201: {
        description: "The order is refunded and the ledger carries the refund event with its audit row.",
        schema: AdminPaymentMutationResponseSchema,
      },
      200: {
        description: "The Idempotency-Key already produced this refund; nothing was written.",
        schema: AdminPaymentMutationResponseSchema,
      },
      400: VALIDATION,
      401: ADMIN_SESSION_UNAUTHORIZED,
      403: GATE_OR_FORBIDDEN_OR_STEP_UP,
      404: error("NOT_FOUND", "No such order."),
      409: IDEMPOTENCY,
      429: RATE_LIMITED,
      500: INTERNAL,
    },
  },

  // ------------------------------------------------------- 4. courses and lectures

  {
    method: "get",
    path: "/v1/admin/courses",
    operationId: "adminListCourses",
    summary: "Courses list with a status filter, the publish queue, paginated.",
    tags: ["admin"],
    security: "admin",
    request: { query: AdminCoursesListQuerySchema },
    responses: {
      200: {
        description:
          "One bounded page of courses, newest first, plus the first unpublished lecture of each course (upcoming).",
        schema: AdminCourseListResponseSchema,
      },
      400: VALIDATION,
      401: ADMIN_SESSION_UNAUTHORIZED,
      403: GATE_OR_FORBIDDEN,
      429: RATE_LIMITED,
      500: INTERNAL,
    },
  },
  {
    method: "post",
    path: "/v1/admin/courses",
    operationId: "adminCreateCourse",
    summary: "Create a course in draft; a sensitive action that needs a course.create step-up.",
    tags: ["admin"],
    security: "admin",
    request: { body: AdminCreateCourseRequestSchema },
    idempotencyKey: true,
    maxBodyBytes: BODY_SMALL,
    requiresCsrf: true,
    responses: {
      201: {
        description: "The course was created as a draft, in one transaction with its audit row.",
        schema: AdminCourseMutationResponseSchema,
      },
      200: {
        description: "The Idempotency-Key already produced this course; nothing was written.",
        schema: AdminCourseMutationResponseSchema,
      },
      400: VALIDATION,
      401: ADMIN_SESSION_UNAUTHORIZED,
      403: GATE_OR_FORBIDDEN_OR_STEP_UP,
      409: IDEMPOTENCY,
      429: RATE_LIMITED,
      500: INTERNAL,
    },
  },
  {
    method: "post",
    path: "/v1/admin/courses/{id}/status",
    operationId: "adminSetCourseStatus",
    summary: "Publish or archive a course; a sensitive action that needs a course.publish step-up.",
    tags: ["admin"],
    security: "admin",
    request: { body: AdminCourseStatusRequestSchema, params: AdminCourseParamsSchema },
    idempotencyKey: true,
    maxBodyBytes: BODY_SMALL,
    requiresCsrf: true,
    responses: {
      200: {
        description: "The course carries the requested status, written with its audit row in one transaction.",
        schema: AdminCourseMutationResponseSchema,
      },
      400: VALIDATION,
      401: ADMIN_SESSION_UNAUTHORIZED,
      403: GATE_OR_FORBIDDEN_OR_STEP_UP,
      404: error("NOT_FOUND", "No such course."),
      409: IDEMPOTENCY,
      429: RATE_LIMITED,
      500: INTERNAL,
    },
  },
  {
    method: "get",
    path: "/v1/admin/courses/{id}",
    operationId: "adminReadCourse",
    summary: "One course with its lectures ordered by position.",
    tags: ["admin"],
    security: "admin",
    request: { params: AdminCourseParamsSchema },
    responses: {
      200: { description: "The course and its lectures.", schema: AdminCourseDetailSchema },
      400: VALIDATION,
      401: ADMIN_SESSION_UNAUTHORIZED,
      403: GATE_OR_FORBIDDEN,
      404: error("NOT_FOUND", "No such course."),
      429: RATE_LIMITED,
      500: INTERNAL,
    },
  },
  {
    method: "post",
    path: "/v1/admin/courses/{id}/lessons",
    operationId: "adminCreateLesson",
    summary: "Add a lecture to a course; a sensitive action that needs a lesson.create step-up.",
    tags: ["admin"],
    security: "admin",
    request: { body: AdminCreateLessonRequestSchema, params: AdminCourseParamsSchema },
    idempotencyKey: true,
    maxBodyBytes: BODY_SMALL,
    requiresCsrf: true,
    responses: {
      201: {
        description: "The lecture was created as a draft, in one transaction with its audit row.",
        schema: AdminLessonMutationResponseSchema,
      },
      200: {
        description: "The Idempotency-Key already produced this lecture; nothing was written.",
        schema: AdminLessonMutationResponseSchema,
      },
      400: VALIDATION,
      401: ADMIN_SESSION_UNAUTHORIZED,
      403: GATE_OR_FORBIDDEN_OR_STEP_UP,
      404: error("NOT_FOUND", "No such course."),
      409: IDEMPOTENCY,
      429: RATE_LIMITED,
      500: INTERNAL,
    },
  },
  {
    method: "post",
    path: "/v1/admin/lessons/{id}/status",
    operationId: "adminSetLessonStatus",
    summary: "Publish or unpublish a lecture; a sensitive action that needs a lesson.publish step-up.",
    tags: ["admin"],
    security: "admin",
    request: { body: AdminLessonStatusRequestSchema, params: AdminLessonParamsSchema },
    idempotencyKey: true,
    maxBodyBytes: BODY_SMALL,
    requiresCsrf: true,
    responses: {
      200: {
        description: "The lecture carries the requested status, written with its audit row in one transaction.",
        schema: AdminLessonMutationResponseSchema,
      },
      400: VALIDATION,
      401: ADMIN_SESSION_UNAUTHORIZED,
      403: GATE_OR_FORBIDDEN_OR_STEP_UP,
      404: error("NOT_FOUND", "No such lecture."),
      409: IDEMPOTENCY,
      429: RATE_LIMITED,
      500: INTERNAL,
    },
  },

  // ------------------------------------------------------- 5. subscriptions and plans

  {
    method: "get",
    path: "/v1/admin/plans",
    operationId: "adminListPlans",
    summary: "Plan catalog with a status filter and ledger-derived access counts, paginated.",
    tags: ["admin"],
    security: "admin",
    request: { query: AdminPlansListQuerySchema },
    responses: {
      200: {
        description:
          "One bounded page of plans, newest first, plus the access totals derived from the entitlement ledger.",
        schema: AdminPlanListResponseSchema,
      },
      400: VALIDATION,
      401: ADMIN_SESSION_UNAUTHORIZED,
      403: GATE_OR_FORBIDDEN,
      429: RATE_LIMITED,
      500: INTERNAL,
    },
  },
  {
    method: "post",
    path: "/v1/admin/plans",
    operationId: "adminCreatePlan",
    summary: "Add a plan to the catalog; a sensitive action that needs a plan.create step-up.",
    tags: ["admin"],
    security: "admin",
    request: { body: AdminCreatePlanRequestSchema },
    idempotencyKey: true,
    maxBodyBytes: BODY_SMALL,
    requiresCsrf: true,
    responses: {
      201: {
        description: "The plan was created, in one transaction with its audit row.",
        schema: AdminPlanMutationResponseSchema,
      },
      200: {
        description: "The Idempotency-Key already produced this plan; nothing was written.",
        schema: AdminPlanMutationResponseSchema,
      },
      400: VALIDATION,
      401: ADMIN_SESSION_UNAUTHORIZED,
      403: GATE_OR_FORBIDDEN_OR_STEP_UP,
      404: error("NOT_FOUND", "No such course."),
      409: IDEMPOTENCY,
      429: RATE_LIMITED,
      500: INTERNAL,
    },
  },
  {
    method: "patch",
    path: "/v1/admin/plans/{id}",
    operationId: "adminUpdatePlan",
    summary: "Edit or archive a plan; a sensitive action that needs a plan.change step-up.",
    tags: ["admin"],
    security: "admin",
    request: { body: AdminUpdatePlanRequestSchema, params: AdminPlanParamsSchema },
    maxBodyBytes: BODY_SMALL,
    requiresCsrf: true,
    // A PATCH carries absolute values, so repeating it is a no-op: the resource is
    // left in the same state and no second effect exists to de-duplicate.
    noIdempotencyKeyReason:
      "A plan patch writes absolute field values, so replaying the same body is a no-op by construction and no replay record is needed.",
    responses: {
      200: { description: "The plan carries the patched fields.", schema: AdminPlanMutationResponseSchema },
      400: VALIDATION,
      401: ADMIN_SESSION_UNAUTHORIZED,
      403: GATE_OR_FORBIDDEN_OR_STEP_UP,
      404: error("NOT_FOUND", "No such plan."),
      429: RATE_LIMITED,
      500: INTERNAL,
    },
  },

  // ------------------------------------------------------- 6. reports

  {
    method: "get",
    path: "/v1/admin/reports",
    operationId: "adminReports",
    summary: "Revenue, refunds, enrolments and active students for a bounded date range.",
    tags: ["admin"],
    security: "admin",
    request: { query: AdminReportsQuerySchema },
    responses: {
      200: {
        description:
          "The range defaults to the last 30 days and is capped at 92 days, with one bucket per day.",
        schema: AdminReportsResponseSchema,
      },
      400: VALIDATION,
      401: ADMIN_SESSION_UNAUTHORIZED,
      403: GATE_OR_FORBIDDEN,
      429: RATE_LIMITED,
      500: INTERNAL,
    },
  },
  {
    method: "get",
    path: "/v1/admin/reports/export.csv",
    operationId: "adminExportReportsCsv",
    summary: "CSV of the daily report buckets; a sensitive read that needs a report.export step-up.",
    tags: ["admin"],
    security: "admin",
    request: { query: AdminReportsQuerySchema },
    requiresCsrf: true,
    responses: {
      200: { description: "text/csv attachment with one row per day in the range." },
      400: VALIDATION,
      401: ADMIN_SESSION_UNAUTHORIZED,
      403: GATE_OR_FORBIDDEN_OR_STEP_UP,
      429: RATE_LIMITED,
      500: INTERNAL,
    },
  },

  // ------------------------------------------------------- 7. settings and audit

  {
    method: "get",
    path: "/v1/admin/settings",
    operationId: "adminSettings",
    summary: "Owners, session policy, and the requesting owner's session list.",
    tags: ["admin"],
    security: "admin",
    responses: {
      200: {
        description: "The two owners, the session policy, and the current owner's sessions.",
        schema: AdminSettingsResponseSchema,
      },
      401: ADMIN_SESSION_UNAUTHORIZED,
      403: GATE_OR_FORBIDDEN,
      429: RATE_LIMITED,
      500: INTERNAL,
    },
  },
  {
    method: "post",
    path: "/v1/admin/settings/owners/{id}/sessions/revoke",
    operationId: "adminRevokeOwnerSessions",
    summary:
      "Revoke every active session of one owner; a sensitive action that needs an owner.session.revoke step-up.",
    tags: ["admin"],
    security: "admin",
    request: { body: AdminOwnerSessionRevokeRequestSchema, params: AdminOwnerParamsSchema },
    idempotencyKey: true,
    maxBodyBytes: BODY_SMALL,
    requiresCsrf: true,
    responses: {
      200: {
        description: "The owner's sessions are revoked and the row is audited; revoking none answers 200 with zero.",
        schema: AdminOwnerSessionRevokeResponseSchema,
      },
      400: VALIDATION,
      401: ADMIN_SESSION_UNAUTHORIZED,
      403: GATE_OR_FORBIDDEN_OR_STEP_UP,
      404: error("NOT_FOUND", "No such owner."),
      409: IDEMPOTENCY,
      429: RATE_LIMITED,
      500: INTERNAL,
    },
  },
  {
    method: "get",
    path: "/v1/admin/audit",
    operationId: "adminAudit",
    summary: "The append-only audit log, newest first, paginated.",
    tags: ["admin"],
    security: "admin",
    request: { query: AdminAuditListQuerySchema },
    responses: {
      200: {
        description:
          "One bounded page of audit rows with the actor name resolved; reads are gated by the acting owner.",
        schema: AdminAuditListResponseSchema,
      },
      400: VALIDATION,
      401: ADMIN_SESSION_UNAUTHORIZED,
      403: GATE_OR_FORBIDDEN,
      429: RATE_LIMITED,
      500: INTERNAL,
    },
  },

  // ------------------------------------------------- student device registry (ADR-0030)

  {
    method: "post",
    path: "/v1/auth/device-management/verify",
    operationId: "verifyDeviceManagementCode",
    summary:
      "Exchange the emailed device-management code for a short-lived, device-management-only access token.",
    tags: ["auth"],
    security: "none",
    request: { body: DeviceManagementVerifyRequestSchema },
    maxBodyBytes: BODY_SMALL,
    noIdempotencyKeyReason:
      "The six-digit code is single-use and consumed atomically, and the response carries a short-lived scoped access token; storing a replay would put a credential at rest.",
    responses: {
      200: {
        description:
          "Device-management token issued: app audience, scope device_management, ten minutes, no refresh token.",
        schema: DeviceManagementSessionResponseSchema,
      },
      400: VALIDATION,
      422: error(
        "INVALID_VERIFICATION_CODE",
        "The device-management code is invalid, expired, exhausted, was issued for another device, or the account is not eligible.",
      ),
      429: RATE_LIMITED,
      500: INTERNAL,
    },
  },
  {
    method: "get",
    path: "/v1/devices",
    operationId: "listDevices",
    summary:
      "List the authenticated student's active devices (distinct device ids with an active session), the cap, and any recorded notice. Accepts a full student token or a device_management token.",
    tags: ["devices"],
    security: "bearer",
    responses: {
      200: {
        description:
          "Active devices ordered by most recent activity, the account device cap, and recorded notices.",
        schema: DeviceListResponseSchema,
      },
      401: UNAUTHORIZED,
      429: RATE_LIMITED,
      500: INTERNAL,
    },
  },
  {
    method: "delete",
    path: "/v1/devices/{deviceId}",
    operationId: "revokeDevice",
    summary:
      "Revoke every active session on one device of the authenticated student, freeing its slot. Accepts a full student token or a device_management token.",
    tags: ["devices"],
    security: "bearer",
    request: { params: DeviceParamsSchema },
    responses: {
      204: {
        description:
          "Device revoked: every active session on it is revoked and the slot is freed immediately.",
      },
      400: VALIDATION,
      401: UNAUTHORIZED,
      404: error(
        "NOT_FOUND",
        "No active device with this id belongs to the authenticated student.",
      ),
      429: RATE_LIMITED,
      500: INTERNAL,
    },
  },
];
