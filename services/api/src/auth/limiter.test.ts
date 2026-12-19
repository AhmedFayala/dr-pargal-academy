import { createHash } from "node:crypto";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { createLimiter } from "./limiter.js";
import { createHarness, uuid, type Harness } from "./test-support.js";

function subjectHash(label: string): string {
  return createHash("sha256").update(label).digest("hex");
}

/**
 * GCRA debt regression (hardening increment): a denied request must not advance
 * the bucket. Pre-fix, every denied call added one emission interval, so a
 * shared carrier-NAT address could be locked out without bound.
 */
const adminUrl = process.env.DPA_TEST_ADMIN_URL;
const policy = { scope: "test:gcra-debt", limit: 10, windowSeconds: 2, burst: 1 };

describe.skipIf(!adminUrl)("GCRA limiter debt", () => {
  let h: Harness;

  beforeAll(async () => {
    h = await createHarness(adminUrl!);
  }, 120_000);

  afterAll(async () => {
    await h?.close();
  });

  async function flood(limiter: ReturnType<typeof createLimiter>, subject: string): Promise<void> {
    expect((await limiter.consume(policy, subject)).allowed).toBe(true);
    for (let attempt = 0; attempt < 50; attempt += 1) {
      expect((await limiter.consume(policy, subject)).allowed).toBe(false);
    }
  }

  test("denied requests leave the stored debt bounded", async () => {
    const limiter = createLimiter(h.runtime.sql);
    const subject = subjectHash(`gcra-debt-${uuid()}`);
    await flood(limiter, subject);
    const rows = await h.ownerSql<Array<{ debt: number }>>`
      select extract(epoch from (tat - clock_timestamp()))::double precision as debt
        from rate_limit_buckets
       where scope = ${policy.scope} and subject_hash = ${subject}
    `;
    expect(rows).toHaveLength(1);
    // One emission interval (0.2 s) plus tolerance is the honest bound; pre-fix
    // 50 denied calls pushed this past 10 s.
    expect(rows[0]!.debt).toBeLessThan(0.6);
  });

  test("the limiter admits again after one emission interval following a denied flood", async () => {
    const limiter = createLimiter(h.runtime.sql);
    const subject = subjectHash(`gcra-recover-${uuid()}`);
    await flood(limiter, subject);
    await new Promise((resolve) => setTimeout(resolve, 350));
    expect((await limiter.consume(policy, subject)).allowed).toBe(true);
  });
});
