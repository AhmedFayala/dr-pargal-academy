import type postgres from "postgres";
import {
  EntitlementListResponseSchema,
  type EntitlementEvent,
  type EntitlementEventType,
  type EntitlementListQuery,
  type EntitlementListResponse,
  type EntitlementReadResponse,
} from "@dr-pargal/contracts";
import { AuthFailure } from "../auth/service.js";
import { findUserById } from "../auth/store.js";
import * as store from "./store.js";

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
};

export type AppendAdminResult = { status: 200 | 201; event: EntitlementEvent };

function isPostgresError(error: unknown): error is { code: string } {
  return typeof error === "object" && error !== null && "code" in error;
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
        expiresAt: null,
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
      expiresAt: null,
    };
  }

  /**
   * The role is read from the database on this request (ADR-0014), and the database checks it
   * again inside the inserting statement. Neither check can be satisfied by a forged token.
   */
  async appendAdmin(input: AppendAdminInput): Promise<AppendAdminResult> {
    const actor = await findUserById(this.rt.sql, input.actorId);
    if (!actor || actor.status !== "active") {
      throw new AuthFailure(401, "UNAUTHORIZED", { reason: "token_invalid" });
    }
    if (actor.role !== "admin") {
      throw new AuthFailure(403, "FORBIDDEN");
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

    return {
      status: row.inserted ? 201 : 200,
      event: {
        eventId: row.id,
        userId: row.user_id,
        courseId: row.course_id,
        eventType: row.event_type as EntitlementEvent["eventType"],
        occurredAt: row.occurred_at.toISOString(),
      },
    };
  }
}
