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

export const EntitlementListResponseSchema = strictObject({
  items: z.array(EntitlementSummarySchema),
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
