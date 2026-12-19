import { z } from "zod";

/**
 * Strict objects everywhere: an unknown field is a validation error, not a
 * silently dropped key. That is what makes a hidden age field impossible to
 * smuggle into a request contract.
 */
export const strictObject = z.strictObject;

export const LOCALES = ["ar", "en"] as const;
export const LocaleSchema = z.enum(LOCALES);

export const UuidSchema = z.uuid();
export const IsoDateTimeSchema = z.iso.datetime();
export const EmailSchema = z.email().max(254);
export const PasswordSchema = z.string().min(12).max(128);
export const SemverSchema = z.string().regex(/^\d+\.\d+\.\d+$/);
export const Sha256HexSchema = z.string().regex(/^[a-f0-9]{64}$/);
/**
 * Slug identity for courses and plans. 160 characters is the end-to-end bound
 * (DB checks `courses_slug_len_ck` / `plans_slug_len_ck`): the catalog keyset
 * cursor over `v1:<rank>:<slug>` stays within its 256-char cap (max 220).
 */
export const SlugSchema = z
  .string()
  .max(160)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export const ConsentTextVersionSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}-v\d+$/);

export const AppPlatformSchema = z.enum(["android"]);
