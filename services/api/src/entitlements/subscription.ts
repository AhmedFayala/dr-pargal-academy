/**
 * Subscription pricing and transition rules (owner ruling 2026-12-18, ADR-0027).
 *
 * Pure integer arithmetic: no clock, no database, no I/O, so the exact piastre
 * amounts are unit-tested directly and the API uses the same function for quotes
 * and mutations.
 *
 * Rounding is in the student's favour twice:
 * - whole remaining days are rounded up (a started day counts as a whole day);
 * - the deducted remaining value is rounded up to the whole piastre.
 */

const DAY_MS = 86_400_000;

export type SubscriptionPlan = {
  id: string;
  pricePiastres: number;
  /** Days of access; `null` is a lifetime (open-ended) plan. */
  durationDays: number | null;
};

export type CurrentSubscription = {
  planId: string;
  durationDays: number | null;
  /** Cash actually received for this subscription operation. */
  amountPaidPiastres: number;
  /** Remaining value carried from the previous plan at an upgrade. */
  deductedPiastres: number;
  expiresAt: Date | null;
};

export type SubscriptionAction = "new" | "renewal" | "upgrade";

export type SubscriptionQuote = {
  action: SubscriptionAction;
  planBeforeId: string | null;
  planAfterId: string;
  durationDays: number | null;
  amountDuePiastres: number;
  deductedPiastres: number;
  remainingDays: number;
  newExpiry: Date | null;
};

export type SubscriptionRuleCode = "PLAN_CHANGE_NOT_ALLOWED";

/** A business-rule refusal; the API maps it to 409 PLAN_CHANGE_NOT_ALLOWED. */
export class SubscriptionRuleError extends Error {
  constructor(readonly code: SubscriptionRuleCode) {
    super(code);
    this.name = "SubscriptionRuleError";
  }
}

function addDays(from: Date, days: number): Date {
  return new Date(from.getTime() + days * DAY_MS);
}

/** Whole remaining days, rounded up in the student's favour; 0 at or past expiry. */
export function remainingWholeDays(now: Date, expiresAt: Date): number {
  const remaining = expiresAt.getTime() - now.getTime();
  if (remaining <= 0) return 0;
  return Math.ceil(remaining / DAY_MS);
}

/** ceil(numerator / denominator) over exact integers, both positive. */
function ceilDivide(numerator: bigint, denominator: bigint): bigint {
  return (numerator + denominator - 1n) / denominator;
}

export function quoteSubscription(input: {
  now: Date;
  plan: SubscriptionPlan;
  /** The latest grant for the plan's course when it is a grant, else null. */
  current: CurrentSubscription | null;
}): SubscriptionQuote {
  const { now, plan } = input;
  const current = input.current;
  const active =
    current !== null && (current.expiresAt === null || current.expiresAt.getTime() > now.getTime());

  if (!active) {
    return {
      action: "new",
      planBeforeId: null,
      planAfterId: plan.id,
      durationDays: plan.durationDays,
      amountDuePiastres: plan.pricePiastres,
      deductedPiastres: 0,
      remainingDays: 0,
      newExpiry: plan.durationDays === null ? null : addDays(now, plan.durationDays),
    };
  }

  // From here `current` is an active subscription.
  if (current.durationDays === null) {
    // A lifetime plan already grants permanent access: nothing can upgrade or renew it.
    throw new SubscriptionRuleError("PLAN_CHANGE_NOT_ALLOWED");
  }
  if (current.expiresAt === null) {
    // Invariant guard: a finite plan always has an expiry in this model.
    throw new SubscriptionRuleError("PLAN_CHANGE_NOT_ALLOWED");
  }

  const remainingDays = remainingWholeDays(now, current.expiresAt);

  if (current.planId === plan.id) {
    if (plan.durationDays === null) throw new SubscriptionRuleError("PLAN_CHANGE_NOT_ALLOWED");
    return {
      action: "renewal",
      planBeforeId: current.planId,
      planAfterId: plan.id,
      durationDays: plan.durationDays,
      amountDuePiastres: plan.pricePiastres,
      deductedPiastres: 0,
      remainingDays,
      newExpiry: addDays(current.expiresAt, plan.durationDays),
    };
  }

  // A shorter plan, or another plan of the same duration, waits for expiry.
  if (plan.durationDays !== null && plan.durationDays <= current.durationDays) {
    throw new SubscriptionRuleError("PLAN_CHANGE_NOT_ALLOWED");
  }

  // Upgrade (longer plan, or any finite plan to lifetime): value the remaining
  // whole days of what the student actually paid for the current plan.
  const paidValue = BigInt(current.amountPaidPiastres) + BigInt(current.deductedPiastres);
  const deducted =
    remainingDays === 0
      ? 0n
      : ceilDivide(paidValue * BigInt(remainingDays), BigInt(current.durationDays));
  const deductedPiastres = Number(deducted);
  const amountDuePiastres = Math.max(0, plan.pricePiastres - deductedPiastres);

  return {
    action: "upgrade",
    planBeforeId: current.planId,
    planAfterId: plan.id,
    durationDays: plan.durationDays,
    amountDuePiastres,
    deductedPiastres,
    remainingDays,
    newExpiry: plan.durationDays === null ? null : addDays(now, plan.durationDays),
  };
}
