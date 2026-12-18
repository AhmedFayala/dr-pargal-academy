import type { AdminSubscriptionRecord, EntitlementEvent } from "@dr-pargal/contracts";
import type { AppendedEventRow } from "./store.js";
import type { SubscriptionAction, SubscriptionQuote } from "./subscription.js";

/** Derived from the stored plan-before / plan-after pair; no extra column is needed. */
export function subscriptionAction(
  previousPlanId: string | null,
  planAfterId: string,
): SubscriptionAction {
  if (previousPlanId === null) return "new";
  return previousPlanId === planAfterId ? "renewal" : "upgrade";
}

export function toEntitlementEvent(row: AppendedEventRow): EntitlementEvent {
  return {
    eventId: row.id,
    userId: row.user_id,
    courseId: row.course_id,
    eventType: row.event_type as EntitlementEvent["eventType"],
    occurredAt: row.occurred_at.toISOString(),
  };
}

export function toSubscriptionRecord(row: AppendedEventRow): AdminSubscriptionRecord {
  if (row.plan_id === null) throw new Error("entitlement_event_without_plan");
  return {
    action: subscriptionAction(row.previous_plan_id, row.plan_id),
    planBeforeId: row.previous_plan_id,
    planAfterId: row.plan_id,
    durationDays: row.plan_duration_days,
    amountPaidPiastres: Number(row.amount_paid_piastres),
    deductedPiastres: Number(row.deducted_piastres),
    remainingDays: row.remaining_days,
    newExpiry: row.expires_at === null ? null : row.expires_at.toISOString(),
  };
}

export function quoteRecord(
  quote: SubscriptionQuote,
  amountPaidPiastres: number,
): AdminSubscriptionRecord {
  return {
    action: quote.action,
    planBeforeId: quote.planBeforeId,
    planAfterId: quote.planAfterId,
    durationDays: quote.durationDays,
    amountPaidPiastres,
    deductedPiastres: quote.deductedPiastres,
    remainingDays: quote.remainingDays,
    newExpiry: quote.newExpiry === null ? null : quote.newExpiry.toISOString(),
  };
}
