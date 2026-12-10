import { z } from "zod";
import {
  IsoDateTimeSchema,
  SlugSchema,
  strictObject,
  UuidSchema,
} from "./primitives.js";

export const EntitlementSummarySchema = strictObject({
  courseId: UuidSchema,
  courseSlug: SlugSchema,
  grantedAt: IsoDateTimeSchema,
  expiresAt: IsoDateTimeSchema.nullable(),
}).meta({ id: "EntitlementSummary" });

export type EntitlementSummary = z.infer<typeof EntitlementSummarySchema>;

/** Bounded pagination: page size is capped at 100 and the cursor is opaque. */
export const EntitlementListQuerySchema = strictObject({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().min(1).max(256).optional(),
});

export type EntitlementListQuery = z.infer<typeof EntitlementListQuerySchema>;

export const EntitlementListResponseSchema = strictObject({
  items: z.array(EntitlementSummarySchema),
  nextCursor: z.string().min(1).max(256).nullable(),
}).meta({ id: "EntitlementListResponse" });

export type EntitlementListResponse = z.infer<
  typeof EntitlementListResponseSchema
>;

export const EntitlementReadResponseSchema = strictObject({
  courseId: UuidSchema,
  active: z.boolean(),
  grantedAt: IsoDateTimeSchema.nullable(),
  expiresAt: IsoDateTimeSchema.nullable(),
}).meta({ id: "EntitlementReadResponse" });

export type EntitlementReadResponse = z.infer<
  typeof EntitlementReadResponseSchema
>;

export const EntitlementParamsSchema = strictObject({
  courseId: UuidSchema,
});
