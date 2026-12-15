import { z } from "zod";
import { EmailSchema, PasswordSchema, strictObject, UuidSchema } from "./primitives.js";

/**
 * Admin surface contracts (ADR-0024). Sign-in is two steps: password, then the
 * six-digit mobile confirmation. The refresh token travels only in the
 * `__Host-dpa_admin` cookie; the access token is returned in the body and kept in
 * memory by the dashboard.
 */

export const ADMIN_PER_ACTION_ACTIONS = [
  "payment.refund",
  "student.disable",
  "student.enable",
  "report.export",
  "owner.session.revoke",
  "settings.security.update",
] as const;

export const ADMIN_ROUTINE_ACTIONS = [
  "entitlement.grant",
  "entitlement.revoke",
  "payment.verify",
  "course.create",
  "course.publish",
  "lesson.create",
  "lesson.publish",
  "plan.create",
  "plan.change",
] as const;

export const ADMIN_SENSITIVE_ACTIONS = [
  "entitlement.grant",
  "entitlement.revoke",
  "student.disable",
  "student.enable",
  "payment.verify",
  "payment.refund",
  "course.create",
  "course.publish",
  "lesson.create",
  "lesson.publish",
  "plan.create",
  "plan.change",
  "report.export",
  "owner.session.revoke",
  "settings.security.update",
] as const;

export type AdminSensitiveAction = (typeof ADMIN_SENSITIVE_ACTIONS)[number];
export type AdminPerActionAction = (typeof ADMIN_PER_ACTION_ACTIONS)[number];
export type AdminRoutineAction = (typeof ADMIN_ROUTINE_ACTIONS)[number];

export function isPerActionSensitiveAction(
  action: AdminSensitiveAction,
): action is AdminPerActionAction {
  return (ADMIN_PER_ACTION_ACTIONS as readonly string[]).includes(action);
}

export const AdminSensitiveActionSchema = z.enum(ADMIN_SENSITIVE_ACTIONS);

export const AdminProfileSchema = strictObject({
  id: UuidSchema,
  email: EmailSchema,
  name: z.string().min(1).max(80).optional(),
}).meta({ id: "AdminProfile" });

export type AdminProfile = z.infer<typeof AdminProfileSchema>;

export const AdminLoginRequestSchema = strictObject({
  email: EmailSchema,
  password: z.string().min(1).max(128),
}).meta({ id: "AdminLoginRequest" });

export type AdminLoginRequest = z.infer<typeof AdminLoginRequestSchema>;

export const AdminLoginResponseSchema = strictObject({
  challenge: z.string().min(32).max(512),
  expiresIn: z.number().int().positive().max(900),
}).meta({ id: "AdminLoginResponse" });

export type AdminLoginResponse = z.infer<typeof AdminLoginResponseSchema>;

export const AdminConfirmRequestSchema = strictObject({
  challenge: z.string().min(32).max(512),
  code: z.string().regex(/^\d{6}$/),
}).meta({ id: "AdminConfirmRequest" });

export type AdminConfirmRequest = z.infer<typeof AdminConfirmRequestSchema>;

export const AdminSessionResponseSchema = strictObject({
  admin: AdminProfileSchema,
  accessToken: z.string().min(20).max(4096),
  csrfToken: z.string().min(32).max(256),
  expiresIn: z.number().int().positive().max(3600),
}).meta({ id: "AdminSessionResponse" });

export type AdminSessionResponse = z.infer<typeof AdminSessionResponseSchema>;

export const AdminMeResponseSchema = strictObject({
  admin: AdminProfileSchema,
  csrfToken: z.string().min(32).max(256),
}).meta({ id: "AdminMeResponse" });

export type AdminMeResponse = z.infer<typeof AdminMeResponseSchema>;

export const AdminStepUpRequestSchema = strictObject({
  code: z.string().regex(/^\d{6}$/),
  action: AdminSensitiveActionSchema,
}).meta({ id: "AdminStepUpRequest" });

export type AdminStepUpRequest = z.infer<typeof AdminStepUpRequestSchema>;

export const AdminStepUpResponseSchema = strictObject({
  stepUpToken: z.string().min(32).max(512),
  expiresIn: z.number().int().positive().max(900),
  action: AdminSensitiveActionSchema,
}).meta({ id: "AdminStepUpResponse" });

export type AdminStepUpResponse = z.infer<typeof AdminStepUpResponseSchema>;

/**
 * First enrolment (ADR-0025). The one-time token lives in the URL fragment and is
 * only ever sent in a request body; the gate must admit the owner before either
 * endpoint answers. The TOTP URI is returned once over the gated channel and is
 * never logged, stored, or echoed by any other response.
 */
export const AdminEnrolmentTokenSchema = z
  .string()
  .min(32)
  .max(128)
  .regex(/^[A-Za-z0-9_-]+$/);

export const AdminEnrolmentBeginRequestSchema = strictObject({
  token: AdminEnrolmentTokenSchema,
}).meta({ id: "AdminEnrolmentBeginRequest" });

export type AdminEnrolmentBeginRequest = z.infer<typeof AdminEnrolmentBeginRequestSchema>;

export const AdminEnrolmentBeginResponseSchema = strictObject({
  totpUri: z.string().min(20).max(512).startsWith("otpauth://totp/"),
}).meta({ id: "AdminEnrolmentBeginResponse" });

export type AdminEnrolmentBeginResponse = z.infer<typeof AdminEnrolmentBeginResponseSchema>;

export const AdminEnrolmentCompleteRequestSchema = strictObject({
  token: AdminEnrolmentTokenSchema,
  password: PasswordSchema,
  code: z.string().regex(/^\d{6}$/),
}).meta({ id: "AdminEnrolmentCompleteRequest" });

export type AdminEnrolmentCompleteRequest = z.infer<typeof AdminEnrolmentCompleteRequestSchema>;

export const AdminEnrolmentCompleteResponseSchema = strictObject({
  status: z.literal("enrolled"),
}).meta({ id: "AdminEnrolmentCompleteResponse" });

export type AdminEnrolmentCompleteResponse = z.infer<typeof AdminEnrolmentCompleteResponseSchema>;
