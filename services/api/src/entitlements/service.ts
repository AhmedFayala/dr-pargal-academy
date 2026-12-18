import type postgres from "postgres";
import {
  EntitlementListResponseSchema,
  type AdminSubscriptionRecord,
  type EntitlementEvent,
  type EntitlementEventType,
  type EntitlementListQuery,
  type EntitlementListResponse,
  type EntitlementReadResponse,
} from "@dr-pargal/contracts";
import { AuthFailure } from "../auth/service.js";
import { findUserById, withSubject } from "../auth/store.js";
import * as store from "./store.js";
import {
  quoteSubscription,
  SubscriptionRuleError,
  type CurrentSubscription,
} from "./subscription.js";
import { toEntitlementEvent, toSubscriptionRecord } from "./records.js";

const CURSOR_PREFIX = "v1:";
const MAX_SEQ = 9223372036854775807n;

/** Opaque, bounded, and strict: the client may only echo it back. */
export function encodeCursor(seq: string): string {
  return Buffer.from(`${CURSOR_PREFIX}${seq}`, "utf8").toString("base64url");
}

export function decodeCursor(cursor: string): string {
  const decoded = Buffer.from(cursor, "base64url").toString("utf8");
  const match = /^v1:([0-9]{1,19})$/.exec(decoded);
  if (!match) {
    throw new AuthFailure(400, "VALIDATION_ERROR", {
      details: [{ path: "cursor", code: "invalid_format" }],
    });
  }
  const value = BigInt(match[1]!);
  if (value <= 0n || value > MAX_SEQ) {
    throw new AuthFailure(400, "VALIDATION_ERROR", {
      details: [{ path: "cursor", code: "invalid_format" }],
    });
  }
  return match[1]!;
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

function currentFromLatest(row: store.LatestEventRow | null): CurrentSubscription | null {
  if (!row || row.event_type !== "grant" || row.plan_id === null) return null;
  return {
    planId: row.plan_id,
    durationDays: row.plan_duration_days,
    amountPaidPiastres: Number(row.amount_paid_piastres),
    deductedPiastres: Number(row.deducted_piastres),
    expiresAt: row.expires_at,
  };
}

function invalidPlan(): never {
  throw new AuthFailure(400, "VALIDATION_ERROR", {
    details: [{ path: "planId", code: "invalid_value" }],
  });
}

function mapRuleError(error: unknown): never {
  if (error instanceof SubscriptionRuleError) {
    throw new AuthFailure(409, "PLAN_CHANGE_NOT_ALLOWED");
  }
  throw error;
}

export class EntitlementService {
  constructor(private readonly rt: { sql: postgres.Sql }) {}

  async list(userId: string, query: EntitlementListQuery): Promise<EntitlementListResponse> {
    const beforeSeq = query.cursor ? decodeCursor(query.cursor) : null;
    const rows = await store.listActiveEntitlements(this.rt.sql, {
      userId,
      limit: query.limit + 1,
      beforeSeq,
    });
    const page = rows.slice(0, query.limit);
    const last = page[page.length - 1];
    return EntitlementListResponseSchema.parse({
      items: page.map((row) => ({
        courseId: row.course_id,
        courseSlug: row.course_slug,
        grantedAt: row.occurred_at.toISOString(),
        expiresAt: row.expires_at === null ? null : row.expires_at.toISOString(),
      })),
      nextCursor:
        rows.length > query.limit && last !== undefined ? encodeCursor(last.seq) : null,
    });
  }

  async read(userId: string, courseId: string): Promise<EntitlementReadResponse> {
    if (!(await store.courseExists(this.rt.sql, courseId))) {
      throw new AuthFailure(404, "NOT_FOUND");
    }
    const row = await store.readAccess(this.rt.sql, { userId, courseId });
    const active = row?.has_access === true;
    return {
      courseId,
      active,
      grantedAt: active && row ? row.occurred_at.toISOString() : null,
      expiresAt: row?.expires_at == null ? null : row.expires_at.toISOString(),
    };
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
        const latest = await store.readLatestEventInTx(tx, {
          userId: input.userId,
          courseId: input.courseId,
        });
        const now = await store.databaseNowInTx(tx);
        let quote;
        try {
          quote = quoteSubscription({
            now,
            plan: {
              id: plan.id,
              pricePiastres: Number(plan.price_piastres),
              durationDays: plan.duration_days,
            },
            current: currentFromLatest(latest),
          });
        } catch (error) {
          mapRuleError(error);
        }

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
