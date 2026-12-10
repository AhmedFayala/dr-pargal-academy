import { describe, expect, test } from "vitest";
import { deriveEntitlement, type EntitlementEventLike } from "./entitlement.js";

const TYPES = ["grant", "revoke", "refund", "chargeback"] as const;

/** Every sequence of length 0..4 over the four ledger types, each with a total seq order. */
function allSequences(): EntitlementEventLike[][] {
  const out: EntitlementEventLike[][] = [[]];
  for (let length = 1; length <= 4; length += 1) {
    const build = (prefix: string[]): void => {
      if (prefix.length === length) {
        out.push(prefix.map((eventType, index) => ({ seq: index + 1, eventType })));
        return;
      }
      for (const type of TYPES) build([...prefix, type]);
    };
    build([]);
  }
  return out;
}

/** Every ordering of the input array; the derivation may not depend on arrival order. */
function permutations<T>(items: readonly T[]): T[][] {
  if (items.length <= 1) return [[...items]];
  const result: T[][] = [];
  items.forEach((item, index) => {
    const rest = [...items.slice(0, index), ...items.slice(index + 1)];
    for (const tail of permutations(rest)) result.push([item, ...tail]);
  });
  return result;
}

describe("entitlement derivation (reference semantics)", () => {
  test("empty ledger denies access and names no deciding event", () => {
    expect(deriveEntitlement([])).toEqual({ hasAccess: false, decidedBySeq: null });
  });

  test("the event with the greatest seq decides, for every sequence and every arrival order", () => {
    let cases = 0;
    for (const sequence of allSequences()) {
      const expected = sequence.length
        ? sequence[sequence.length - 1]!
        : null;
      for (const arrival of permutations(sequence)) {
        const derived = deriveEntitlement(arrival);
        expect(derived.decidedBySeq, JSON.stringify(arrival)).toBe(
          expected ? expected.seq : null,
        );
        expect(derived.hasAccess, JSON.stringify(arrival)).toBe(
          expected ? expected.eventType === "grant" : false,
        );
        cases += 1;
      }
    }
    // 1 + 4 + 32 + 384 + 6,144 = 6,565 (sequence × arrival-order) cases.
    expect(cases).toBe(6565);
  });

  test("only a grant grants access: revoke, refund, and chargeback deny", () => {
    for (const type of ["revoke", "refund", "chargeback"] as const) {
      expect(deriveEntitlement([{ seq: 1, eventType: "grant" }, { seq: 2, eventType: type }]))
        .toEqual({ hasAccess: false, decidedBySeq: 2 });
    }
    expect(
      deriveEntitlement([
        { seq: 1, eventType: "revoke" },
        { seq: 2, eventType: "grant" },
      ]),
    ).toEqual({ hasAccess: true, decidedBySeq: 2 });
  });

  test("a later-committing but lower-seq event cannot change the derived state", () => {
    const decided = deriveEntitlement([
      { seq: 10, eventType: "grant" },
      { seq: 11, eventType: "revoke" },
    ]);
    // Event 10 arrives after 11 (reordered input) — the answer must not move.
    const replayed = deriveEntitlement([
      { seq: 11, eventType: "revoke" },
      { seq: 10, eventType: "grant" },
    ]);
    expect(replayed).toEqual(decided);
  });

  test("bigint sequence values compare without precision loss", () => {
    const high = 9_007_199_254_740_993n; // 2^53 + 1, beyond Number.MAX_SAFE_INTEGER
    expect(
      deriveEntitlement([
        { seq: high, eventType: "grant" },
        { seq: high - 1n, eventType: "revoke" },
      ]),
    ).toEqual({ hasAccess: true, decidedBySeq: high });
  });
});
