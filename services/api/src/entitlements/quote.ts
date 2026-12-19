import type postgres from "postgres";
import { AuthFailure } from "../auth/service.js";
import * as store from "./store.js";
import {
  quoteSubscription,
  SubscriptionRuleError,
  type CurrentSubscription,
  type SubscriptionQuote,
} from "./subscription.js";

/**
 * One server-side quote pipeline for every caller (admin quote, admin payment
 * verification, admin entitlement grant, student quote). Reads the latest
 * ledger row, the database clock, applies the pure rule and loads the
 * plan-before row inside the caller's transaction, so the paths cannot diverge.
 */

export function currentFromLatest(row: store.LatestEventRow | null): CurrentSubscription | null {
  if (!row || row.event_type !== "grant" || row.plan_id === null) return null;
  return {
    planId: row.plan_id,
    durationDays: row.plan_duration_days,
    amountPaidPiastres: Number(row.amount_paid_piastres),
    deductedPiastres: Number(row.deducted_piastres),
    expiresAt: row.expires_at,
  };
}

export function mapSubscriptionError(error: unknown): never {
  if (error instanceof SubscriptionRuleError) {
    throw new AuthFailure(409, "PLAN_CHANGE_NOT_ALLOWED");
  }
  throw error;
}

export type SubscriptionQuoteContext = {
  quote: SubscriptionQuote;
  planBeforeRow: store.PlanRecord | null;
  planAfterRow: store.PlanRecord;
};

export async function computeSubscriptionQuoteInTx(
  tx: postgres.TransactionSql,
  input: { userId: string; courseId: string; plan: store.PlanRecord },
): Promise<SubscriptionQuoteContext> {
  const latest = await store.readLatestEventInTx(tx, {
    userId: input.userId,
    courseId: input.courseId,
  });
  const now = await store.databaseNowInTx(tx);
  let quote: SubscriptionQuote;
  try {
    quote = quoteSubscription({
      now,
      plan: {
        id: input.plan.id,
        pricePiastres: Number(input.plan.price_piastres),
        durationDays: input.plan.duration_days,
      },
      current: currentFromLatest(latest),
    });
  } catch (error) {
    mapSubscriptionError(error);
  }
  const planBeforeRow =
    quote.planBeforeId === null ? null : await store.readPlanInTx(tx, quote.planBeforeId);
  return { quote, planBeforeRow, planAfterRow: input.plan };
}
