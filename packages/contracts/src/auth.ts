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

export const RegisterRequestSchema = strictObject({
  email: EmailSchema,
  password: PasswordSchema,
  name: z.string().min(1).max(80).optional(),
  locale: LocaleSchema,
  device: DeviceInfoSchema,
  consent: ConsentAcceptanceSchema,
}).meta({ id: "RegisterRequest" });

export type RegisterRequest = z.infer<typeof RegisterRequestSchema>;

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
