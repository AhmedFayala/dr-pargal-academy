/**
 * Reference derivation of entitlement state from the append-only ledger (ADR-0018).
 *
 * The production implementation is the `entitlement_access` view; this function is the
 * independent oracle the tests compare it against. It must stay column-agnostic so the
 * pure `core` package keeps its boundary (no db imports).
 */

export type EntitlementEventLike = {
  /** The database-assigned, unique total order. Accepts the driver's number or bigint. */
  seq: number | bigint;
  eventType: string;
};

export type DerivedEntitlement = {
  hasAccess: boolean;
  decidedBySeq: number | bigint | null;
};

function greaterThan(a: number | bigint, b: number | bigint): boolean {
  return typeof a === "bigint" || typeof b === "bigint"
    ? BigInt(a) > BigInt(b)
    : a > b;
}

/**
 * Access is the `grant` of the event with the greatest seq for a subject. An empty ledger,
 * an unknown event type, or a greatest event that is not a grant denies access.
 */
export function deriveEntitlement(
  events: ReadonlyArray<EntitlementEventLike>,
): DerivedEntitlement {
  let decided: EntitlementEventLike | null = null;
  for (const event of events) {
    if (decided === null || greaterThan(event.seq, decided.seq)) decided = event;
  }
  if (decided === null) return { hasAccess: false, decidedBySeq: null };
  return { hasAccess: decided.eventType === "grant", decidedBySeq: decided.seq };
}
