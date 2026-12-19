import { z } from "zod";
import { ConsentAcceptanceSchema, ConsentRecordSchema } from "./consent.js";
import {
  AppPlatformSchema,
  EmailSchema,
  IsoDateTimeSchema,
  LocaleSchema,
  PasswordSchema,
  SemverSchema,
  strictObject,
  UuidSchema,
} from "./primitives.js";

export const DeviceInfoSchema = strictObject({
  deviceId: UuidSchema,
  platform: AppPlatformSchema,
  appVersion: SemverSchema,
  osVersion: z.string().min(1).max(32).optional(),
  locale: LocaleSchema,
}).meta({ id: "DeviceInfo" });

export type DeviceInfo = z.infer<typeof DeviceInfoSchema>;

/**
 * Display-name rule (hardening L2): 1–80 characters after trim; no C0/C1
 * controls or DEL and no bidi / zero-width / format characters (Cf set:
 * soft hyphen, Arabic letter mark, Mongolian separator, ZWSP/ZWNJ/ZWJ,
 * LRM/RLM, bidi embeddings/isolates, word joiner, BOM, interlinear markers).
 * Applied to both registration and profile update.
 */
const DISPLAY_NAME_PATTERN =
  /^[^\u0000-\u001F\u007F-\u009F\u00AD\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF\uFFF9-\uFFFB]+$/;

export const DisplayNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(DISPLAY_NAME_PATTERN);

export const RegisterRequestSchema = strictObject({
  email: EmailSchema,
  password: PasswordSchema,
  name: DisplayNameSchema.optional(),
  locale: LocaleSchema,
  device: DeviceInfoSchema,
  consent: ConsentAcceptanceSchema,
}).meta({ id: "RegisterRequest" });

export type RegisterRequest = z.infer<typeof RegisterRequestSchema>;

/**
 * Registration is non-enumerating: new and existing accounts receive the same
 * 202 body. A session is issued only after email verification.
 */
export const AcceptedResponseSchema = strictObject({
  status: z.literal("accepted"),
}).meta({ id: "AcceptedResponse" });

export type AcceptedResponse = z.infer<typeof AcceptedResponseSchema>;

/** Email verification uses a short numeric code; it is never a reset token. */
export const EmailVerificationCodeSchema = z.string().regex(/^\d{6}$/);

export const EmailVerificationRequestSchema = strictObject({
  email: EmailSchema,
  code: EmailVerificationCodeSchema,
}).meta({ id: "EmailVerificationRequest" });

export type EmailVerificationRequest = z.infer<
  typeof EmailVerificationRequestSchema
>;

export const EmailResendRequestSchema = strictObject({
  email: EmailSchema,
}).meta({ id: "EmailResendRequest" });

export type EmailResendRequest = z.infer<typeof EmailResendRequestSchema>;

export const PasswordResetRequestSchema = strictObject({
  email: EmailSchema,
}).meta({ id: "PasswordResetRequest" });

export type PasswordResetRequest = z.infer<typeof PasswordResetRequestSchema>;

/**
 * Password reset uses a long single-use token (32 random bytes, base64url),
 * stored hashed. It is deliberately incompatible with the 6-digit email code.
 */
export const PasswordResetTokenSchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]{43,128}$/);

export const PasswordResetConfirmRequestSchema = strictObject({
  token: PasswordResetTokenSchema,
  newPassword: PasswordSchema,
}).meta({ id: "PasswordResetConfirmRequest" });

export type PasswordResetConfirmRequest = z.infer<
  typeof PasswordResetConfirmRequestSchema
>;

export const LoginRequestSchema = strictObject({
  email: EmailSchema,
  // Login accepts any presented secret and answers INVALID_CREDENTIALS; the
  // creation-time policy is enforced on register, not on every attempt.
  password: z.string().min(1).max(128),
  device: DeviceInfoSchema,
}).meta({ id: "LoginRequest" });

export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const RefreshRequestSchema = strictObject({
  refreshToken: z.string().min(32).max(512),
}).meta({ id: "RefreshRequest" });

export type RefreshRequest = z.infer<typeof RefreshRequestSchema>;

export const LogoutRequestSchema = strictObject({
  refreshToken: z.string().min(32).max(512),
}).meta({ id: "LogoutRequest" });

export type LogoutRequest = z.infer<typeof LogoutRequestSchema>;

export const AuthTokensSchema = strictObject({
  accessToken: z.string().min(20).max(4096),
  refreshToken: z.string().min(32).max(512),
  tokenType: z.literal("Bearer"),
  expiresIn: z.number().int().positive().max(86_400),
  refreshExpiresIn: z.number().int().positive().max(31_536_000),
}).meta({ id: "AuthTokens" });

export type AuthTokens = z.infer<typeof AuthTokensSchema>;

export const UserProfileSchema = strictObject({
  id: UuidSchema,
  email: EmailSchema,
  name: z.string().min(1).max(80).optional(),
  locale: LocaleSchema,
  emailVerified: z.boolean(),
  createdAt: IsoDateTimeSchema,
}).meta({ id: "UserProfile" });

export type UserProfile = z.infer<typeof UserProfileSchema>;

export const AuthSessionResponseSchema = strictObject({
  user: UserProfileSchema,
  tokens: AuthTokensSchema,
  consent: ConsentRecordSchema.optional(),
}).meta({ id: "AuthSessionResponse" });

export type AuthSessionResponse = z.infer<typeof AuthSessionResponseSchema>;

export const MeResponseSchema = strictObject({
  user: UserProfileSchema,
}).meta({ id: "MeResponse" });

export type MeResponse = z.infer<typeof MeResponseSchema>;

/**
 * Student profile edit (B2b): display name and locale only. Email is account
 * identity and is not editable in v1; a strict object rejects every other key
 * (`email`, `password`, `role`, …) at the boundary.
 */
export const UpdateMeRequestSchema = strictObject({
  name: DisplayNameSchema.nullable().optional(),
  locale: LocaleSchema.optional(),
})
  .refine((value) => value.name !== undefined || value.locale !== undefined, {
    message: "at least one field is required",
    path: [],
  })
  .meta({ id: "UpdateMeRequest" });

export type UpdateMeRequest = z.infer<typeof UpdateMeRequestSchema>;
