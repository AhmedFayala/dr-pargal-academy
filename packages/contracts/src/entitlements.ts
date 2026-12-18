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

/** Every event type the append-only ledger can carry (ADR-0005, ADR-0018). */
export const EntitlementEventTypeSchema = z
  .enum(["grant", "revoke", "refund", "chargeback"])
  .meta({ id: "EntitlementEventType" });

export type EntitlementEventType = z.infer<typeof EntitlementEventTypeSchema>;

/**
 * The admin HTTP surface is deliberately narrower than the ledger: grant and revoke only.
 * Refund and chargeback belong to the payment phase and its system actor (ADR-0018 item 7).
 */
export const AdminEntitlementEventTypeSchema = z
  .enum(["grant", "revoke"])
  .meta({ id: "AdminEntitlementEventType" });

export const AdminEntitlementAppendRequestSchema = strictObject({
  userId: UuidSchema,
  courseId: UuidSchema,
  eventType: AdminEntitlementEventTypeSchema,
  reason: z.string().trim().min(1).max(500),
  externalRef: z.string().trim().min(1).max(200).optional(),
  /** Required for a grant (ADR-0027); ignored for a revoke. */
  planId: UuidSchema.optional(),
}).meta({ id: "AdminEntitlementAppendRequest" });

export type AdminEntitlementAppendRequest = z.infer<
  typeof AdminEntitlementAppendRequestSchema
>;

/** The ledger event as returned by the append endpoint; `seq` stays internal (ADR-0018). */
export const EntitlementEventSchema = strictObject({
  eventId: UuidSchema,
  userId: UuidSchema,
  courseId: UuidSchema,
  eventType: EntitlementEventTypeSchema,
  occurredAt: IsoDateTimeSchema,
}).meta({ id: "EntitlementEvent" });

export type EntitlementEvent = z.infer<typeof EntitlementEventSchema>;
