import { z } from "zod";
import { AdminLoginRequestSchema, AdminSessionResponseSchema } from "./admin-auth.js";
import {
  AppConfigQuerySchema,
  AppConfigResponseSchema,
} from "./app-config.js";
import {
  AuthSessionResponseSchema,
  LoginRequestSchema,
  LogoutRequestSchema,
  MeResponseSchema,
  RefreshRequestSchema,
  RegisterRequestSchema,
} from "./auth.js";
import {
  ConsentAcceptRequestSchema,
  ConsentAcceptResponseSchema,
  ConsentRequirementsResponseSchema,
} from "./consent.js";
import {
  EntitlementListResponseSchema,
  EntitlementParamsSchema,
  EntitlementReadResponseSchema,
} from "./entitlements.js";
import { ErrorResponseSchema, type ErrorCode } from "./errors.js";
import { HealthResponseSchema } from "./health.js";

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
  /** Documented error code for this status; emitted as x-error-code. */
  errorCode?: ErrorCode;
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
  /** Admin state-changing operations require the X-CSRF-Token header. */
  requiresCsrf?: boolean;
  responses: Record<number, ResponseDefinition>;
};

function error(code: ErrorCode, description: string): ResponseDefinition {
  return { description, schema: ErrorResponseSchema, errorCode: code };
}

const INTERNAL = error("INTERNAL_ERROR", "Unexpected server error.");
const VALIDATION = error("VALIDATION_ERROR", "Request failed schema validation.");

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
    method: "post",
    path: "/v1/auth/register",
    operationId: "register",
    summary: "Create a student account and record registration consent.",
    tags: ["auth"],
    security: "none",
    request: { body: RegisterRequestSchema },
    responses: {
      201: {
        description: "Account created; session issued; consent recorded.",
        schema: AuthSessionResponseSchema,
      },
      400: VALIDATION,
      409: error("EMAIL_TAKEN", "The email address is already registered."),
      429: error("RATE_LIMITED", "Too many attempts; retry after the indicated delay."),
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
    responses: {
      200: { description: "Authenticated session.", schema: AuthSessionResponseSchema },
      400: VALIDATION,
      401: error("INVALID_CREDENTIALS", "Email or password is incorrect."),
      403: error("EMAIL_NOT_VERIFIED", "The email address is not verified."),
      429: error("RATE_LIMITED", "Too many attempts; retry after the indicated delay."),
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
    responses: {
      200: { description: "Rotated session.", schema: AuthSessionResponseSchema },
      400: VALIDATION,
      401: error("INVALID_REFRESH_TOKEN", "Refresh token is invalid or already used."),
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
    responses: {
      204: { description: "Session revoked or already absent." },
      400: VALIDATION,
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
      401: error("UNAUTHORIZED", "Access token missing, invalid, or expired."),
      500: INTERNAL,
    },
  },
  {
    method: "get",
    path: "/v1/consent/requirements",
    operationId: "getConsentRequirements",
    summary: "Current consent text versions and hashes.",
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
    responses: {
      201: {
        description: "Consent recorded.",
        schema: ConsentAcceptResponseSchema,
      },
      400: VALIDATION,
      401: error("UNAUTHORIZED", "Access token missing, invalid, or expired."),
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
    summary: "List the authenticated student's active entitlements.",
    tags: ["entitlements"],
    security: "bearer",
    responses: {
      200: {
        description: "Active entitlements.",
        schema: EntitlementListResponseSchema,
      },
      401: error("UNAUTHORIZED", "Access token missing, invalid, or expired."),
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
      401: error("UNAUTHORIZED", "Access token missing, invalid, or expired."),
      404: error("NOT_FOUND", "Course not found."),
      500: INTERNAL,
    },
  },
  {
    method: "post",
    path: "/v1/admin/auth/login",
    operationId: "adminLogin",
    summary: "Admin login with password and TOTP; sets the __Host session cookie.",
    tags: ["admin"],
    security: "none",
    request: { body: AdminLoginRequestSchema },
    responses: {
      200: {
        description: "Admin session established; cookie set; CSRF token returned.",
        schema: AdminSessionResponseSchema,
      },
      400: VALIDATION,
      401: error("INVALID_CREDENTIALS", "Email, password, or TOTP is incorrect."),
      429: error("RATE_LIMITED", "Too many attempts; retry after the indicated delay."),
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
    responses: {
      204: { description: "Admin session ended." },
      401: error("UNAUTHORIZED", "Admin session missing or expired."),
      403: error("FORBIDDEN", "CSRF token missing or invalid."),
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
      200: { description: "Current admin session.", schema: AdminSessionResponseSchema },
      401: error("UNAUTHORIZED", "Admin session missing or expired."),
      500: INTERNAL,
    },
  },
];
