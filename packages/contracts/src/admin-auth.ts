import { z } from "zod";
import { EmailSchema, strictObject, UuidSchema } from "./primitives.js";

export const AdminProfileSchema = strictObject({
  id: UuidSchema,
  email: EmailSchema,
}).meta({ id: "AdminProfile" });

export type AdminProfile = z.infer<typeof AdminProfileSchema>;

export const AdminLoginRequestSchema = strictObject({
  email: EmailSchema,
  password: z.string().min(1).max(128),
  totpCode: z.string().regex(/^\d{6}$/),
}).meta({ id: "AdminLoginRequest" });

export type AdminLoginRequest = z.infer<typeof AdminLoginRequestSchema>;

/**
 * The admin session token travels only in the `__Host-dpa_admin` cookie;
 * `csrfToken` is echoed in the double-submit `X-CSRF-Token` header.
 */
export const AdminSessionResponseSchema = strictObject({
  admin: AdminProfileSchema,
  csrfToken: z.string().min(32).max(256),
}).meta({ id: "AdminSessionResponse" });

export type AdminSessionResponse = z.infer<typeof AdminSessionResponseSchema>;
