import { z } from "zod";
import { LocalizedTextSchema } from "./catalog.js";
import {
  IsoDateTimeSchema,
  SlugSchema,
  strictObject,
  UuidSchema,
} from "./primitives.js";

/** Stable plan identity and bilingual authored name (LocalizedText). */
export const StudentPlanRefSchema = strictObject({
  id: UuidSchema,
  slug: SlugSchema,
  name: LocalizedTextSchema,
}).meta({ id: "StudentPlanRef" });

export type StudentPlanRef = z.infer<typeof StudentPlanRefSchema>;

/**
 * The plan snapshot attached to the current grant: identity/name from `plans`,
 * `durationDays` from the ledger row's `plan_duration_days` (what was purchased;
 * null is a lifetime plan). The admin can edit the plan later, so the ledger
 * snapshot — not the plan's current duration — is the truth for this grant.
 */
export const StudentPlanSchema = strictObject({
  id: UuidSchema,
  slug: SlugSchema,
  name: LocalizedTextSchema,
  durationDays: z.number().int().min(1).max(36_500).nullable(),
}).meta({ id: "StudentPlan" });

export type StudentPlan = z.infer<typeof StudentPlanSchema>;

/** Admin dashboard entitlement line (unchanged shape; used by student/payment details). */
export const EntitlementSummarySchema = strictObject({
  courseId: UuidSchema,
  courseSlug: SlugSchema,
  grantedAt: IsoDateTimeSchema,
  expiresAt: IsoDateTimeSchema.nullable(),
}).meta({ id: "EntitlementSummary" });

export type EntitlementSummary = z.infer<typeof EntitlementSummarySchema>;

/** Student-facing active entitlement card with plan snapshot and days remaining. */
export const StudentEntitlementSummarySchema = strictObject({
  courseId: UuidSchema,
  courseSlug: SlugSchema,
  plan: StudentPlanSchema,
  grantedAt: IsoDateTimeSchema,
  expiresAt: IsoDateTimeSchema.nullable(),
  /** Whole remaining days rounded up server-side; null only for active lifetime access. */
  daysRemaining: z.number().int().min(0).nullable(),
}).meta({ id: "StudentEntitlementSummary" });

export type StudentEntitlementSummary = z.infer<typeof StudentEntitlementSummarySchema>;

/** Bounded pagination: page size is capped at 100 and the cursor is opaque. */
export const EntitlementListQuerySchema = strictObject({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().min(1).max(256).optional(),
});

export type EntitlementListQuery = z.infer<typeof EntitlementListQuerySchema>;

export const EntitlementListResponseSchema = strictObject({
  items: z.array(StudentEntitlementSummarySchema).max(100),
  nextCursor: z.string().min(1).max(256).nullable(),
}).meta({ id: "EntitlementListResponse" });

export type EntitlementListResponse = z.infer<
  typeof EntitlementListResponseSchema
>;

export const EntitlementReadResponseSchema = strictObject({
  courseId: UuidSchema,
  active: z.boolean(),
  /** Present for a grant (active or expired); null when the latest event revoked access or none exists. */
  plan: StudentPlanSchema.nullable(),
  grantedAt: IsoDateTimeSchema.nullable(),
  expiresAt: IsoDateTimeSchema.nullable(),
  /** 0 when no access remains, null only when active access is lifetime. */
  daysRemaining: z.number().int().min(0).nullable(),
}).meta({ id: "EntitlementReadResponse" });

export type EntitlementReadResponse = z.infer<
  typeof EntitlementReadResponseSchema
>;

export const EntitlementParamsSchema = strictObject({
  courseId: UuidSchema,
});

export type EntitlementParams = z.infer<typeof EntitlementParamsSchema>;

/** Student-facing history entry kinds; derived from the ledger and expiry truth. */
export const ENTITLEMENT_HISTORY_KINDS = [
  "grant",
  "upgrade",
  "renewal",
  "revoke",
  "refund",
  "chargeback",
  "expired",
] as const;

export const EntitlementHistoryKindSchema = z
  .enum(ENTITLEMENT_HISTORY_KINDS)
  .meta({ id: "EntitlementHistoryKind" });

export type EntitlementHistoryKind = z.infer<typeof EntitlementHistoryKindSchema>;

/**
 * Safe projection of one ledger event (or a derived expiry). Internal ledger
 * fields — reason, actor, source, external_ref, idempotency_key, seq — are
 * deliberately absent and must never be added to a student contract.
 */
export const EntitlementHistoryItemSchema = strictObject({
  kind: EntitlementHistoryKindSchema,
  occurredAt: IsoDateTimeSchema,
  courseId: UuidSchema,
  courseSlug: SlugSchema,
  planBefore: StudentPlanRefSchema.nullable(),
  planAfter: StudentPlanRefSchema.nullable(),
  durationDays: z.number().int().min(1).max(36_500).nullable(),
  amountPaidPiastres: z.number().int().min(0).max(100_000_000).nullable(),
  deductedPiastres: z.number().int().min(0).max(100_000_000).nullable(),
  remainingDays: z.number().int().min(0).nullable(),
  newExpiry: IsoDateTimeSchema.nullable(),
}).meta({ id: "EntitlementHistoryItem" });

export type EntitlementHistoryItem = z.infer<typeof EntitlementHistoryItemSchema>;

export const EntitlementHistoryQuerySchema = strictObject({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().min(1).max(256).optional(),
}).meta({ id: "EntitlementHistoryQuery" });

export type EntitlementHistoryQuery = z.infer<typeof EntitlementHistoryQuerySchema>;

export const EntitlementHistoryResponseSchema = strictObject({
  items: z.array(EntitlementHistoryItemSchema).max(100),
  nextCursor: z.string().min(1).max(256).nullable(),
}).meta({ id: "EntitlementHistoryResponse" });

export type EntitlementHistoryResponse = z.infer<typeof EntitlementHistoryResponseSchema>;

export const STUDENT_SUBSCRIPTION_ACTIONS = ["new", "renewal", "upgrade"] as const;

export const StudentSubscriptionActionSchema = z
  .enum(STUDENT_SUBSCRIPTION_ACTIONS)
  .meta({ id: "StudentSubscriptionAction" });

export type StudentSubscriptionAction = z.infer<typeof StudentSubscriptionActionSchema>;

export const EntitlementQuoteQuerySchema = strictObject({
  planId: UuidSchema,
}).meta({ id: "EntitlementQuoteQuery" });

export type EntitlementQuoteQuery = z.infer<typeof EntitlementQuoteQuerySchema>;

/**
 * Student quote from the same pure rule the admin quote and grant paths use.
 * `fullPricePiastres` is the chosen plan's current price; `deductedPiastres`
 * values the remaining whole days of what the student actually paid for the
 * current plan; `amountDuePiastres` is never below zero.
 */
export const StudentSubscriptionQuoteSchema = strictObject({
  action: StudentSubscriptionActionSchema,
  planBeforeId: UuidSchema.nullable(),
  planAfterId: UuidSchema,
  planBefore: StudentPlanRefSchema.nullable(),
  planAfter: StudentPlanRefSchema,
  durationDays: z.number().int().min(1).max(36_500).nullable(),
  remainingDays: z.number().int().min(0),
  fullPricePiastres: z.number().int().min(0).max(100_000_000),
  deductedPiastres: z.number().int().min(0).max(100_000_000),
  amountDuePiastres: z.number().int().min(0).max(100_000_000),
  newExpiry: IsoDateTimeSchema.nullable(),
}).meta({ id: "StudentSubscriptionQuote" });

export type StudentSubscriptionQuote = z.infer<typeof StudentSubscriptionQuoteSchema>;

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
