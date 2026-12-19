import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { ConsentRequirementsResponseSchema } from "@dr-pargal/contracts";
import { createApp } from "../app.js";
import { TokenBucket } from "./limiter.js";
import { createHarness, uuid, type Harness } from "./test-support.js";

/**
 * GET /v1/consent/requirements owns the published contract (ADR-0038): an
 * unpublished staging database answers the truthful empty list, and the server
 * parses its own body through the same schema the clients use.
 */

const adminUrl = process.env.DPA_TEST_ADMIN_URL;

type RequirementsBody = {
  items: Array<{
    type: string;
    textVersion: string;
    textSha256: string;
    effectiveAt: string;
  }>;
};

describe.skipIf(!adminUrl)("consent requirements contract", () => {
  let h: Harness;
  let app: ReturnType<typeof createApp>;

  beforeAll(async () => {
    h = await createHarness(adminUrl!);
    app = createApp({ runtime: h.runtime, buckets: { auth: new TokenBucket(100_000, 100_000) } });
  });

  afterAll(async () => {
    await h?.close();
  });

  test("answers 200 with a contract-valid empty list when no policy is published", async () => {
    const response = await app.request("/v1/consent/requirements");
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(ConsentRequirementsResponseSchema.safeParse(body).success).toBe(true);
    expect(body).toEqual({ items: [] });
  });

  test("publishes the newest effective terms policy with its contract fields", async () => {
    const hash = "a".repeat(64);
    await h.ownerSql`
      insert into consent_policies (id, kind, version, locale, text_hash, effective_at)
      values (${uuid()}, 'terms', '2026-12-20-v1', 'ar', ${hash}, now())
    `;
    const response = await app.request("/v1/consent/requirements");
    expect(response.status).toBe(200);
    const body = (await response.json()) as RequirementsBody;
    expect(ConsentRequirementsResponseSchema.safeParse(body).success).toBe(true);
    expect(body.items).toHaveLength(1);
    expect(body.items[0]).toMatchObject({
      type: "terms_privacy",
      textVersion: "2026-12-20-v1",
      textSha256: hash,
    });
    expect(Number.isNaN(Date.parse(body.items[0]!.effectiveAt))).toBe(false);
  });
});
