import type postgres from "postgres";
import {
  EntitlementHistoryResponseSchema,
  EntitlementListResponseSchema,
  EntitlementReadResponseSchema,
  StudentSubscriptionQuoteSchema,
  type AdminSubscriptionRecord,
  type EntitlementEvent,
  type EntitlementEventType,
  type EntitlementHistoryQuery,
  type EntitlementHistoryResponse,
  type EntitlementListQuery,
  type EntitlementListResponse,
  type EntitlementReadResponse,
  type StudentPlan,
  type StudentPlanRef,
  type StudentSubscriptionQuote,
} from "@dr-pargal/contracts";
import { AuthFailure } from "../auth/service.js";
import { findUserById, withSubject } from "../auth/store.js";
import * as store from "./store.js";
import { computeSubscriptionQuoteInTx } from "./quote.js";
import { remainingWholeDays } from "./subscription.js";
import { toEntitlementEvent, toSubscriptionRecord } from "./records.js";

const CURSOR_PREFIX = "v1:";
const HISTORY_CURSOR_PREFIX = "h1:";
const MAX_SEQ = 9223372036854775807n;

function invalidCursor(): never {
  throw new AuthFailure(400, "VALIDATION_ERROR", {
    details: [{ path: "cursor", code: "invalid_format" }],
  });
}

/** Opaque, bounded, and strict: the client may only echo it back. */
export function encodeCursor(seq: string): string {
  return Buffer.from(`${CURSOR_PREFIX}${seq}`, "utf8").toString("base64url");
}

export function decodeCursor(cursor: string): string {
  const decoded = Buffer.from(cursor, "base64url").toString("utf8");
  const match = /^v1:([0-9]{1,19})$/.exec(decoded);
  if (!match) invalidCursor();
  const value = BigInt(match[1]!);
  if (value <= 0n || value > MAX_SEQ) invalidCursor();
  return match[1]!;
}

export function encodeHistoryCursor(seq: string, rank: number): string {
  return Buffer.from(`${HISTORY_CURSOR_PREFIX}${seq}:${rank}`, "utf8").toString("base64url");
}

export function decodeHistoryCursor(cursor: string): { seq: string; rank: number } {
  const decoded = Buffer.from(cursor, "base64url").toString("utf8");
  const match = /^h1:([0-9]{1,19}):([01])$/.exec(decoded);
  if (!match) invalidCursor();
  const value = BigInt(match[1]!);
  if (value <= 0n || value > MAX_SEQ) invalidCursor();
  return { seq: match[1]!, rank: Number(match[2]) };
}

export type AppendAdminInput = {
  actorId: string;
  userId: string;
  courseId: string;
  /**
   * The domain accepts all four ledger types; the HTTP route narrows to grant and revoke
   * (ADR-0018 item 7). Refund and chargeback are driven by the payment phase.
   */
  eventType: EntitlementEventType;
  reason: string;
  externalRef: string | null;
  idempotencyKey: string;
  requestId: string;
  ip: string | null;
  userAgent: string | null;
  /** Required for a grant (ADR-0027); ignored for a revoke. */
  planId?: string | null;
};

export type AppendAdminResult = {
  status: 200 | 201;
  event: EntitlementEvent;
  /** Present on a grant: the complete subscription operation record. */
  subscription?: AdminSubscriptionRecord;
};

function isPostgresError(error: unknown): error is { code: string } {
  return typeof error === "object" && error !== null && "code" in error;
}

function invalidPlan(): never {
  throw new AuthFailure(400, "VALIDATION_ERROR", {
    details: [{ path: "planId", code: "invalid_value" }],
  });
}

/** Server-side bilingual plan name with the same fallback rule as catalog titles. */
export function planName(
  ar: string | null | undefined,
  en: string | null | undefined,
  slug: string,
): { ar: string; en: string } {
  const arabic = (ar ?? "").trim();
  const english = (en ?? "").trim();
  return {
    ar: arabic || english || slug,
    en: english || arabic || slug,
  };
}

export function planFromRow(row: store.PlanSnapshotFields): StudentPlan | null {
  if (row.plan_id === null || row.plan_slug === null) return null;
  return {
    id: row.plan_id,
    slug: row.plan_slug,
    name: planName(row.plan_name_ar, row.plan_name_en, row.plan_slug),
    durationDays: row.plan_duration_days,
  };
}

export function planRefFromParts(
  id: string | null,
  slug: string | null,
  ar: string | null,
  en: string | null,
): StudentPlanRef | null {
  if (id === null || slug === null) return null;
  return { id, slug, name: planName(ar, en, slug) };
}

function studentPlanRefFromRecord(row: store.PlanRecord): StudentPlanRef {
  return { id: row.id, slug: row.slug, name: planName(row.name_ar, row.name_en, row.slug) };
}

/** 0 when no access remains; null only when active access is open-ended; else ceil(ms/day). */
export function daysRemainingFor(
  active: boolean,
  expiresAt: Date | null,
  now: Date,
): number | null {
  if (!active) return 0;
  if (expiresAt === null) return null;
  return remainingWholeDays(now, expiresAt);
}

export class EntitlementService {
  constructor(private readonly rt: { sql: postgres.Sql }) {}

  async list(userId: string, query: EntitlementListQuery): Promise<EntitlementListResponse> {
    const beforeSeq = query.cursor ? decodeCursor(query.cursor) : null;
    const result = await store.listActiveEntitlements(this.rt.sql, {
      userId,
      limit: query.limit + 1,
      beforeSeq,
    });
    if (!result.accountActive) {
      throw new AuthFailure(401, "UNAUTHORIZED", { reason: "token_invalid" });
    }
    const page = result.rows.slice(0, query.limit);
    const last = page[page.length - 1];
    return EntitlementListResponseSchema.parse({
      items: page.map((row) => ({
        courseId: row.course_id,
        courseSlug: row.course_slug,
        plan: planFromRow(row),
        grantedAt: row.occurred_at.toISOString(),
        expiresAt: row.expires_at === null ? null : row.expires_at.toISOString(),
        daysRemaining: daysRemainingFor(true, row.expires_at, row.db_now),
      })),
      nextCursor:
        result.rows.length > query.limit && last !== undefined ? encodeCursor(last.seq) : null,
    });
  }

  async read(userId: string, courseId: string): Promise<EntitlementReadResponse> {
    const result = await store.readAccessState(this.rt.sql, { userId, courseId });
    if (!result.accountActive) {
      throw new AuthFailure(401, "UNAUTHORIZED", { reason: "token_invalid" });
    }
    if (!result.courseExists) {
      throw new AuthFailure(404, "NOT_FOUND");
    }
    const row = result.row;
    if (row === null || row.event_type !== "grant") {
      return EntitlementReadResponseSchema.parse({
        courseId,
        active: false,
        plan: null,
        grantedAt: null,
        expiresAt: null,
        daysRemaining: 0,
      });
    }
    const active = row.has_access;
    return EntitlementReadResponseSchema.parse({
      courseId,
      active,
      plan: planFromRow(row),
      grantedAt: row.occurred_at.toISOString(),
      expiresAt: row.expires_at === null ? null : row.expires_at.toISOString(),
      daysRemaining: daysRemainingFor(active, row.expires_at, result.now),
    });
  }

  async history(
    userId: string,
    query: EntitlementHistoryQuery,
  ): Promise<EntitlementHistoryResponse> {
    const cursor = query.cursor ? decodeHistoryCursor(query.cursor) : null;
    const result = await store.listEntitlementHistory(this.rt.sql, {
      userId,
      limit: query.limit + 1,
      beforeSeq: cursor?.seq ?? null,
      beforeRank: cursor?.rank ?? null,
    });
    if (!result.accountActive) {
      throw new AuthFailure(401, "UNAUTHORIZED", { reason: "token_invalid" });
    }
    const page = result.rows.slice(0, query.limit);
    const last = page[page.length - 1];
    return EntitlementHistoryResponseSchema.parse({
      items: page.map((row) => ({
        kind: row.kind,
        occurredAt: row.occurred_at.toISOString(),
        courseId: row.course_id,
        courseSlug: row.course_slug,
        planBefore: planRefFromParts(
          row.plan_before_id,
          row.plan_before_slug,
          row.plan_before_name_ar,
          row.plan_before_name_en,
        ),
        planAfter: planRefFromParts(
          row.plan_after_id,
          row.plan_after_slug,
          row.plan_after_name_ar,
          row.plan_after_name_en,
        ),
        durationDays: row.duration_days,
        amountPaidPiastres:
          row.amount_paid_piastres === null ? null : Number(row.amount_paid_piastres),
        deductedPiastres:
          row.deducted_piastres === null ? null : Number(row.deducted_piastres),
        remainingDays: row.remaining_days,
        newExpiry: row.new_expiry === null ? null : row.new_expiry.toISOString(),
      })),
      nextCursor:
        result.rows.length > query.limit && last !== undefined
          ? encodeHistoryCursor(last.seq, last.entry_rank)
          : null,
    });
  }

  /**
   * Student quote for a course the caller actively holds. The arithmetic comes
   * from `computeSubscriptionQuoteInTx` — the same helper the admin quote and
   * grant paths use — so the two surfaces cannot diverge. The route only exposes
   * active plans on a held course; a blind 404 hides both course and plan
   * existence from students who hold nothing.
   */
  async subscriptionQuote(
    userId: string,
    courseId: string,
    planId: string,
  ): Promise<StudentSubscriptionQuote> {
    return withSubject(this.rt.sql, userId, async (tx) => {
      const statusRows = await tx<{ status: string }[]>`
        select status from users where id = ${userId}
      `;
      if (statusRows[0]?.status !== "active") {
        throw new AuthFailure(401, "UNAUTHORIZED", { reason: "token_invalid" });
      }
      if (!(await store.hasActiveAccessInTx(tx, { userId, courseId }))) {
        throw new AuthFailure(404, "NOT_FOUND");
      }
      const plan = await store.readPlanInTx(tx, planId);
      if (plan === null || plan.status !== "active" || plan.course_id !== courseId) {
        throw new AuthFailure(404, "NOT_FOUND");
      }
      const { quote, planBeforeRow, planAfterRow } = await computeSubscriptionQuoteInTx(tx, {
        userId,
        courseId,
        plan,
      });
      return StudentSubscriptionQuoteSchema.parse({
        action: quote.action,
        planBeforeId: quote.planBeforeId,
        planAfterId: quote.planAfterId,
        planBefore: planBeforeRow === null ? null : studentPlanRefFromRecord(planBeforeRow),
        planAfter: studentPlanRefFromRecord(planAfterRow),
        durationDays: quote.durationDays,
        remainingDays: quote.remainingDays,
        fullPricePiastres: Number(planAfterRow.price_piastres),
        deductedPiastres: quote.deductedPiastres,
        amountDuePiastres: quote.amountDuePiastres,
        newExpiry: quote.newExpiry === null ? null : quote.newExpiry.toISOString(),
      });
    });
  }

  /**
   * The role is read from the database on this request (ADR-0014), and the database checks it
   * again inside the inserting statement. Neither check can be satisfied by a forged token.
   *
   * A grant is a subscription operation under ADR-0027: the current plan is read and the
   * upgrade/renewal rule is applied inside one transaction, behind a per-(student, course)
   * advisory lock, and the ledger's own idempotency key is checked before any quote so a
   * replay can never deduct or renew twice.
   */
  async appendAdmin(input: AppendAdminInput): Promise<AppendAdminResult> {
    const actor = await findUserById(this.rt.sql, input.actorId);
    if (!actor || actor.status !== "active") {
      throw new AuthFailure(401, "UNAUTHORIZED", { reason: "token_invalid" });
    }
    if (actor.role !== "admin") {
      throw new AuthFailure(403, "FORBIDDEN");
    }

    if (input.eventType === "grant") {
      return this.appendGrant(input);
    }

    let row: store.AppendedEventRow | null;
    try {
      row = await store.appendEntitlement(this.rt.sql, {
        actorId: input.actorId,
        userId: input.userId,
        courseId: input.courseId,
        eventType: input.eventType,
        reason: input.reason,
        source: "manual",
        externalRef: input.externalRef,
        idempotencyKey: input.idempotencyKey,
        requestId: input.requestId,
        ip: input.ip,
        userAgent: input.userAgent,
      });
    } catch (error) {
      if (isPostgresError(error) && error.code === "23503") {
        throw new AuthFailure(404, "NOT_FOUND");
      }
      if (isPostgresError(error) && error.code === "23514") {
        throw new AuthFailure(400, "VALIDATION_ERROR", {
          details: [{ path: "", code: "invalid_format" }],
        });
      }
      throw error;
    }

    // No row means the function's admin gate refused (a role change between the two checks).
    if (row === null) throw new AuthFailure(403, "FORBIDDEN");

    if (!row.inserted) {
      const sameRequest =
        row.user_id === input.userId &&
        row.course_id === input.courseId &&
        row.event_type === input.eventType &&
        row.reason === input.reason &&
        row.source === "manual" &&
        (row.external_ref ?? null) === input.externalRef;
      if (!sameRequest) throw new AuthFailure(409, "IDEMPOTENCY_CONFLICT");
    }

    return { status: row.inserted ? 201 : 200, event: toEntitlementEvent(row) };
  }

  private async appendGrant(input: AppendAdminInput): Promise<AppendAdminResult> {
    try {
      return await withSubject(this.rt.sql, input.actorId, async (tx) => {
        const existing = await store.readEventByKeyInTx(tx, input.idempotencyKey);
        if (existing !== null) {
          const sameRequest =
            existing.user_id === input.userId &&
            existing.course_id === input.courseId &&
            existing.event_type === "grant" &&
            existing.reason === input.reason &&
            existing.source === "manual" &&
            (existing.external_ref ?? null) === input.externalRef &&
            (existing.plan_id ?? null) === (input.planId ?? null);
          if (!sameRequest) throw new AuthFailure(409, "IDEMPOTENCY_CONFLICT");
          if (existing.plan_id === null) throw new Error("entitlement_event_without_plan");
          return {
            status: 200,
            event: toEntitlementEvent(existing),
            subscription: toSubscriptionRecord(existing),
          };
        }

        if (input.planId === undefined || input.planId === null) invalidPlan();
        const plan = await store.readPlanInTx(tx, input.planId);
        if (plan === null) throw new AuthFailure(404, "NOT_FOUND");
        if (plan.course_id !== input.courseId || plan.status !== "active") invalidPlan();

        await store.lockSubscriptionInTx(tx, {
          userId: input.userId,
          courseId: input.courseId,
        });
        const { quote } = await computeSubscriptionQuoteInTx(tx, {
          userId: input.userId,
          courseId: input.courseId,
          plan,
        });

        const row = await store.appendEntitlementInTx(tx, {
          actorId: input.actorId,
          userId: input.userId,
          courseId: input.courseId,
          eventType: "grant",
          reason: input.reason,
          source: "manual",
          externalRef: input.externalRef,
          idempotencyKey: input.idempotencyKey,
          requestId: input.requestId,
          ip: input.ip,
          userAgent: input.userAgent,
          planId: plan.id,
          planDurationDays: plan.duration_days,
          amountPaidPiastres: 0,
          deductedPiastres: quote.deductedPiastres,
          remainingDays: quote.remainingDays,
          previousPlanId: quote.planBeforeId,
          expiresAt: quote.newExpiry,
        });
        if (row === null) throw new AuthFailure(403, "FORBIDDEN");
        if (!row.inserted) {
          const sameRequest =
            row.user_id === input.userId &&
            row.course_id === input.courseId &&
            row.event_type === "grant" &&
            row.reason === input.reason &&
            row.source === "manual" &&
            (row.external_ref ?? null) === input.externalRef &&
            (row.plan_id ?? null) === plan.id;
          if (!sameRequest) throw new AuthFailure(409, "IDEMPOTENCY_CONFLICT");
        }
        if (row.plan_id === null) throw new Error("entitlement_event_without_plan");
        return {
          status: row.inserted ? 201 : 200,
          event: toEntitlementEvent(row),
          subscription: toSubscriptionRecord(row),
        };
      });
    } catch (error) {
      if (isPostgresError(error) && error.code === "23503") {
        throw new AuthFailure(404, "NOT_FOUND");
      }
      if (isPostgresError(error) && error.code === "23514") {
        throw new AuthFailure(400, "VALIDATION_ERROR", {
          details: [{ path: "planId", code: "invalid_value" }],
        });
      }
      throw error;
    }
  }
}
