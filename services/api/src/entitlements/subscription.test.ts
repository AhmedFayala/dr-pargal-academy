import { describe, expect, test } from "vitest";
import {
  quoteSubscription,
  remainingWholeDays,
  SubscriptionRuleError,
  type CurrentSubscription,
  type SubscriptionPlan,
} from "./subscription.js";

/**
 * Pure subscription arithmetic (owner ruling, Part 1). Every rule in the ruling
 * has one test here; the DB-backed API tests prove the transaction, ledger and
 * audit around the same function.
 */

const NOW = new Date("2026-12-18T12:00:00.000Z");
const DAY = 86_400_000;
const at = (days: number) => new Date(NOW.getTime() + days * DAY);

const monthly: SubscriptionPlan = { id: "plan-monthly", pricePiastres: 49_900, durationDays: 30 };
const term: SubscriptionPlan = { id: "plan-term", pricePiastres: 129_900, durationDays: 120 };
const lifetime: SubscriptionPlan = { id: "plan-lifetime", pricePiastres: 199_900, durationDays: null };

const activeMonthly = (overrides: Partial<CurrentSubscription> = {}): CurrentSubscription => ({
  planId: monthly.id,
  durationDays: monthly.durationDays,
  amountPaidPiastres: monthly.pricePiastres,
  deductedPiastres: 0,
  expiresAt: at(20),
  ...overrides,
});

function ruleError(fn: () => unknown): SubscriptionRuleError {
  try {
    fn();
  } catch (error) {
    if (error instanceof SubscriptionRuleError) return error;
    throw error;
  }
  throw new Error("expected SubscriptionRuleError");
}

describe("subscription quote", () => {
  test("a first subscription pays the full plan price with a new expiry from now", () => {
    const quote = quoteSubscription({ now: NOW, plan: monthly, current: null });
    expect(quote).toMatchObject({
      action: "new",
      planBeforeId: null,
      planAfterId: monthly.id,
      durationDays: 30,
      amountDuePiastres: 49_900,
      deductedPiastres: 0,
      remainingDays: 0,
    });
    expect(quote.newExpiry?.toISOString()).toBe(at(30).toISOString());
  });

  test("a first lifetime subscription is open-ended", () => {
    const quote = quoteSubscription({ now: NOW, plan: lifetime, current: null });
    expect(quote.action).toBe("new");
    expect(quote.newExpiry).toBeNull();
    expect(quote.amountDuePiastres).toBe(199_900);
  });

  test("the owner's worked case: 30-day plan after 10 days upgraded to a 120-day term", () => {
    // Purchased at NOW - 10 days for 30 days: expiry is NOW + 20 days.
    const current = activeMonthly({ expiresAt: at(20) });
    const quote = quoteSubscription({ now: NOW, plan: term, current });
    // 49,900 / 30 * 20 = 33,266.666… → 33,267 piastres in the student's favour.
    // 129,900 − 33,267 = 96,633 piastres due.
    expect(quote).toMatchObject({
      action: "upgrade",
      planBeforeId: monthly.id,
      planAfterId: term.id,
      durationDays: 120,
      remainingDays: 20,
      deductedPiastres: 33_267,
      amountDuePiastres: 96_633,
    });
    expect(quote.newExpiry?.toISOString()).toBe(at(120).toISOString());
  });

  test("the deduction uses what the student actually paid, not a later plan price", () => {
    // Student paid 39,900 for the 30-day plan; the catalog now shows 59,900.
    const current = activeMonthly({ amountPaidPiastres: 39_900, expiresAt: at(20) });
    const quote = quoteSubscription({ now: NOW, plan: term, current });
    // 39,900 / 30 * 20 = 26,600 exactly.
    expect(quote.deductedPiastres).toBe(26_600);
    expect(quote.amountDuePiastres).toBe(103_300);
  });

  test("value carried from a previous upgrade counts as paid for the current plan", () => {
    // Term acquired for 96,633 cash + 33,267 carried value = 129,900 consideration.
    const current: CurrentSubscription = {
      planId: term.id,
      durationDays: 120,
      amountPaidPiastres: 96_633,
      deductedPiastres: 33_267,
      expiresAt: at(30),
    };
    const yearly: SubscriptionPlan = { id: "plan-yearly", pricePiastres: 399_900, durationDays: 365 };
    const quote = quoteSubscription({ now: NOW, plan: yearly, current });
    // 129,900 / 120 * 30 = 32,475 (not 96,633 / 120 * 30 = 24,158.25).
    expect(quote.deductedPiastres).toBe(32_475);
    expect(quote.amountDuePiastres).toBe(367_425);
  });

  test("renewing the same plan extends from the current expiry date", () => {
    const quote = quoteSubscription({ now: NOW, plan: monthly, current: activeMonthly() });
    expect(quote.action).toBe("renewal");
    expect(quote.deductedPiastres).toBe(0);
    expect(quote.amountDuePiastres).toBe(49_900);
    expect(quote.newExpiry?.toISOString()).toBe(at(50).toISOString());
  });

  test("a shorter plan is refused during an active subscription", () => {
    const current = activeMonthly({ planId: term.id, durationDays: 120, expiresAt: at(60) });
    const err = ruleError(() => quoteSubscription({ now: NOW, plan: monthly, current }));
    expect(err.code).toBe("PLAN_CHANGE_NOT_ALLOWED");
  });

  test("a different plan of equal duration is refused during an active subscription", () => {
    const otherMonthly: SubscriptionPlan = { id: "plan-other-monthly", pricePiastres: 39_900, durationDays: 30 };
    const err = ruleError(() => quoteSubscription({ now: NOW, plan: otherMonthly, current: activeMonthly() }));
    expect(err.code).toBe("PLAN_CHANGE_NOT_ALLOWED");
  });

  test("an expired subscription has no remaining value and the next purchase is new", () => {
    const expired = activeMonthly({ expiresAt: NOW });
    const quote = quoteSubscription({ now: NOW, plan: monthly, current: expired });
    expect(quote.action).toBe("new");
    expect(quote.deductedPiastres).toBe(0);
    expect(quote.remainingDays).toBe(0);
    expect(quote.amountDuePiastres).toBe(49_900);
    expect(quote.newExpiry?.toISOString()).toBe(at(30).toISOString());
  });

  test("upgrading to lifetime deducts the full remaining value and is open-ended", () => {
    const current = activeMonthly({ expiresAt: at(20) });
    const quote = quoteSubscription({ now: NOW, plan: lifetime, current });
    expect(quote.action).toBe("upgrade");
    expect(quote.remainingDays).toBe(20);
    expect(quote.deductedPiastres).toBe(33_267);
    expect(quote.amountDuePiastres).toBe(166_633);
    expect(quote.newExpiry).toBeNull();
  });

  test("there is no upgrade from a lifetime subscription", () => {
    const lifetimeCurrent: CurrentSubscription = {
      planId: lifetime.id,
      durationDays: null,
      amountPaidPiastres: 199_900,
      deductedPiastres: 0,
      expiresAt: null,
    };
    const err = ruleError(() => quoteSubscription({ now: NOW, plan: term, current: lifetimeCurrent }));
    expect(err.code).toBe("PLAN_CHANGE_NOT_ALLOWED");
    const renew = ruleError(() => quoteSubscription({ now: NOW, plan: lifetime, current: lifetimeCurrent }));
    expect(renew.code).toBe("PLAN_CHANGE_NOT_ALLOWED");
  });

  test("the amount due is never below zero", () => {
    const cheapLong: SubscriptionPlan = { id: "plan-cheap", pricePiastres: 1_000, durationDays: 60 };
    const current = activeMonthly({ expiresAt: at(20) });
    const quote = quoteSubscription({ now: NOW, plan: cheapLong, current });
    expect(quote.deductedPiastres).toBe(33_267);
    expect(quote.amountDuePiastres).toBe(0);
  });

  test("remaining days and piastre rounding both favour the student", () => {
    // 19.2 days left counts as 20 whole remaining days and the value rounds up.
    const current: CurrentSubscription = {
      planId: monthly.id,
      durationDays: 30,
      amountPaidPiastres: 10_001,
      deductedPiastres: 0,
      expiresAt: new Date(NOW.getTime() + 19.2 * DAY),
    };
    expect(remainingWholeDays(NOW, current.expiresAt!)).toBe(20);
    const quote = quoteSubscription({ now: NOW, plan: term, current });
    // 10,001 * 20 / 30 = 6,667.333… → 6,668.
    expect(quote.remainingDays).toBe(20);
    expect(quote.deductedPiastres).toBe(6_668);
  });
});
