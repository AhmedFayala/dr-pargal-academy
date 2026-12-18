import { AuthFailure } from "../../auth/service.js";

/**
 * Opaque keyset cursors for the admin section lists (spec 0006 §4: every list is
 * bounded, `limit` ≤ 100, default 25, cursor). The cursor is the ordering key of
 * the last row on the page — a v7 uuid for the id-ordered lists, the audit
 * sequence for the audit log — base64url encoded so a client treats it as opaque
 * and cannot be talked into an offset scan.
 */

const PREFIX = "v1:";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const INT = /^[0-9]{1,19}$/;
const ISO_TS = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/;

function invalidCursor(): never {
  throw new AuthFailure(400, "VALIDATION_ERROR", {
    details: [{ path: "cursor", code: "invalid_format" }],
  });
}

export function encodeCursor(value: string): string {
  return Buffer.from(`${PREFIX}${value}`, "utf8").toString("base64url");
}

/**
 * Decodes a cursor back to its ordering key. A cursor that is not exactly what this
 * surface issued is a validation error, never a silent first page.
 */
export function decodeCursor(
  cursor: string | undefined,
  kind: "uuid" | "int",
): string | null {
  if (cursor === undefined) return null;
  const decoded = Buffer.from(cursor, "base64url").toString("utf8");
  const match = /^v1:(.+)$/.exec(decoded);
  const value = match?.[1];
  if (!value) invalidCursor();
  if (kind === "uuid" && !UUID.test(value)) invalidCursor();
  if (kind === "int" && !INT.test(value)) invalidCursor();
  return value;
}

export type PaymentCursor = { createdAt: string; id: string };

/**
 * The payments list orders by (created_at, id): timestamps can tie, so the cursor is
 * the whole ordering key, `v1:<iso-timestamp>|<uuid>`, encoded like every other
 * cursor and validated strictly on the way back in.
 */
export function decodePaymentCursor(cursor: string | undefined): PaymentCursor | null {
  if (cursor === undefined) return null;
  const decoded = Buffer.from(cursor, "base64url").toString("utf8");
  const match = /^v1:([^|]+)\|([0-9a-f-]{36})$/.exec(decoded);
  const createdAt = match?.[1];
  const id = match?.[2];
  if (!createdAt || !id || !ISO_TS.test(createdAt) || Number.isNaN(Date.parse(createdAt)) || !UUID.test(id)) {
    invalidCursor();
  }
  return { createdAt, id };
}

/** The rows are read with `limit + 1`; the extra row is only a has-more probe. */
export function paginate<T>(
  rows: T[],
  limit: number,
  keyOf: (row: T) => string,
): { items: T[]; nextCursor: string | null } {
  const items = rows.slice(0, limit);
  const last = items[items.length - 1];
  return {
    items,
    nextCursor: rows.length > limit && last !== undefined ? encodeCursor(keyOf(last)) : null,
  };
}

export function pageLimit(limit: number): number {
  return Math.min(Math.max(limit, 1), 100);
}
