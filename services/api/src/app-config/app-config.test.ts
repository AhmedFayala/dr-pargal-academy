import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { createApp } from "../app.js";
import { TokenBucket } from "../auth/limiter.js";
import { LIMITS } from "../auth/params.js";
import { createHarness, type Harness } from "../auth/test-support.js";

const adminUrl = process.env.DPA_TEST_ADMIN_URL;
const HASH_A = "a".repeat(64);
const HASH_B = "b".repeat(64);
const NOTES_URL = "https://academy.ahmedsaleh.pro/releases/1.2.0";

type ReleaseInput = {
  versionCode?: number;
  versionName?: string;
  min?: number;
  essential?: boolean;
  apkUrl?: string;
  sha?: string;
  notesUrl?: string | null;
  status?: "draft" | "active" | "revoked";
};

type ConfigBody = {
  platform: string;
  serverTime: string;
  versionGate: {
    minVersionCode: number;
    latestVersionCode: number;
    latestVersionName: string;
    essential: boolean;
    apkUrl: string;
    sha256: string;
    releaseNotesUrl: string | null;
    updateRequired: boolean;
    updateAvailable: boolean;
  };
  maintenance: boolean;
  message: { ar: string; en: string } | null;
  features: { minorsEnabled: boolean };
  consent: { textVersion: string; textSha256: string } | null;
};

describe.skipIf(!adminUrl)("GET /v1/app/config", () => {
  let h: Harness;
  let app: ReturnType<typeof createApp>;

  async function publish(input: ReleaseInput = {}): Promise<void> {
    const versionCode = input.versionCode ?? 5;
    await h.ownerSql`
      insert into app_releases
        (platform, version_code, version_name, min_supported_version_code, essential,
         apk_url, apk_sha256, release_notes_url, status, released_at)
      values
        ('android', ${versionCode}, ${input.versionName ?? "1.2.0"}, ${input.min ?? 3},
         ${input.essential ?? false},
         ${input.apkUrl ?? `https://get.ahmedsaleh.pro/synthetic-${versionCode}.apk`},
         ${input.sha ?? HASH_A}, ${input.notesUrl === undefined ? NOTES_URL : input.notesUrl},
         ${input.status ?? "active"}, now())
    `;
  }

  function get(versionCode: number | string, extra = ""): Promise<Response> {
    return Promise.resolve(
      app.request(`/v1/app/config?platform=android&versionCode=${versionCode}${extra}`),
    );
  }

  beforeAll(async () => {
    h = await createHarness(adminUrl!);
    app = createApp({
      runtime: h.runtime,
      buckets: { auth: new TokenBucket(1_000_000, 1_000_000) },
    });
  }, 120_000);

  beforeEach(async () => {
    await h.ownerSql`delete from app_releases`;
    await h.ownerSql`delete from app_config where key = 'maintenance'`;
    await h.ownerSql`delete from consent_policies`;
    await h.ownerSql`delete from rate_limit_buckets`;
  });

  afterAll(async () => {
    await h?.close();
  });

  test("no active release is a 404 error envelope", async () => {
    await publish({ versionCode: 6, status: "draft" });
    await publish({ versionCode: 5, status: "revoked" });
    const res = await get(4);
    expect(res.status).toBe(404);
    await expect(res.json()).resolves.toMatchObject({
      error: "NOT_FOUND",
      messageKey: "error.NOT_FOUND",
    });
  });

  test("below the minimum is a required update carrying release truth", async () => {
    await publish({ versionCode: 5, versionName: "1.2.0", min: 3 });
    const res = await get(2);
    expect(res.status).toBe(200);
    const body = (await res.json()) as ConfigBody;
    expect(body.platform).toBe("android");
    expect(body.versionGate).toEqual({
      minVersionCode: 3,
      latestVersionCode: 5,
      latestVersionName: "1.2.0",
      essential: false,
      apkUrl: "https://get.ahmedsaleh.pro/synthetic-5.apk",
      sha256: HASH_A,
      releaseNotesUrl: NOTES_URL,
      updateRequired: true,
      updateAvailable: false,
    });
    expect(body.maintenance).toBe(false);
    expect(body.message).toBeNull();
    expect(body.features).toEqual({ minorsEnabled: false });
    expect(body.consent).toBeNull();
    expect(Number.isNaN(Date.parse(body.serverTime))).toBe(false);
  });

  test("at minimum and below latest offers a normal update", async () => {
    await publish();
    for (const current of [3, 4]) {
      const res = await get(current);
      expect(res.status, String(current)).toBe(200);
      const body = (await res.json()) as ConfigBody;
      expect(body.versionGate.updateRequired, String(current)).toBe(false);
      expect(body.versionGate.updateAvailable, String(current)).toBe(true);
    }
  });

  test("at latest and above latest offer no update", async () => {
    await publish();
    for (const current of [5, 6, 99]) {
      const res = await get(current);
      expect(res.status, String(current)).toBe(200);
      const body = (await res.json()) as ConfigBody;
      expect(body.versionGate.updateRequired, String(current)).toBe(false);
      expect(body.versionGate.updateAvailable, String(current)).toBe(false);
    }
  });

  test("an essential release blocks every older build even above the floor", async () => {
    await publish({ essential: true });
    for (const current of [3, 4]) {
      const body = (await (await get(current)).json()) as ConfigBody;
      expect(body.versionGate.essential, String(current)).toBe(true);
      expect(body.versionGate.updateRequired, String(current)).toBe(true);
      expect(body.versionGate.updateAvailable, String(current)).toBe(false);
    }
    const atLatest = (await (await get(5)).json()) as ConfigBody;
    expect(atLatest.versionGate.updateRequired).toBe(false);
    expect(atLatest.versionGate.updateAvailable).toBe(false);
  });

  test("the highest active release wins over draft and revoked rows", async () => {
    await publish({ versionCode: 5, versionName: "1.2.0" });
    await publish({ versionCode: 9, versionName: "9.0.0", status: "draft" });
    await publish({ versionCode: 8, versionName: "8.0.0", status: "revoked" });
    const body = (await (await get(5)).json()) as ConfigBody;
    expect(body.versionGate.latestVersionCode).toBe(5);
    expect(body.versionGate.latestVersionName).toBe("1.2.0");
  });

  test("two active releases order by version_code regardless of insertion order", async () => {
    await publish({ versionCode: 8, versionName: "8.0.0", min: 4, essential: true, sha: HASH_B });
    await publish({ versionCode: 5, versionName: "1.2.0", min: 3, essential: false, sha: HASH_A });
    const body = (await (await get(4)).json()) as ConfigBody;
    expect(body.versionGate).toMatchObject({
      minVersionCode: 4,
      latestVersionCode: 8,
      latestVersionName: "8.0.0",
      essential: true,
      sha256: HASH_B,
      updateRequired: true,
      updateAvailable: false,
    });
  });

  test("a release without notes returns releaseNotesUrl null", async () => {
    await publish({ notesUrl: null });
    const body = (await (await get(4)).json()) as ConfigBody;
    expect(body.versionGate.releaseNotesUrl).toBeNull();
  });

  test("maintenance on returns the localized message", async () => {
    await publish();
    const message = { ar: "صيانة مجدولة", en: "Scheduled maintenance" };
    await h.ownerSql`
      insert into app_config (key, value)
      values ('maintenance', ${h.ownerSql.json({ enabled: true, message })})
    `;
    const body = (await (await get(5)).json()) as ConfigBody;
    expect(body.maintenance).toBe(true);
    expect(body.message).toEqual(message);
  });

  test("maintenance off hides a stored message", async () => {
    await publish();
    const message = { ar: "صيانة مجدولة", en: "Scheduled maintenance" };
    await h.ownerSql`
      insert into app_config (key, value)
      values ('maintenance', ${h.ownerSql.json({ enabled: false, message })})
    `;
    const body = (await (await get(5)).json()) as ConfigBody;
    expect(body.maintenance).toBe(false);
    expect(body.message).toBeNull();
  });

  test("a malformed maintenance row fails loudly with 500", async () => {
    await publish();
    await h.ownerSql`
      insert into app_config (key, value)
      values ('maintenance', ${h.ownerSql.json({ enabled: "yes" })})
    `;
    const res = await get(5);
    expect(res.status).toBe(500);
    await expect(res.json()).resolves.toMatchObject({
      error: "INTERNAL_ERROR",
      messageKey: "error.INTERNAL_ERROR",
    });
  });

  test("consent reports the current effective terms policy", async () => {
    await publish();
    await h.ownerSql`
      insert into consent_policies (kind, version, locale, text_hash, effective_at)
      values
        ('terms', '2026-12-01-v1', 'ar', ${HASH_A}, now() - interval '1 hour'),
        ('terms', '2026-12-15-v1', 'ar', ${HASH_B}, now() + interval '1 day'),
        ('privacy', '2026-12-01-v1', 'ar', ${"c".repeat(64)}, now() - interval '1 hour')
    `;
    const body = (await (await get(5)).json()) as ConfigBody;
    expect(body.consent).toEqual({ textVersion: "2026-12-01-v1", textSha256: HASH_A });
  });

  test("consent prefers ar deterministically across locales and mirrors requirements first item", async () => {
    await publish();
    const HASH_C = "c".repeat(64);
    const HASH_D = "d".repeat(64);
    await h.ownerSql`
      insert into consent_policies (kind, version, locale, text_hash, effective_at)
      values
        ('terms', '2026-12-01-v1', 'ar', ${HASH_C}, now() - interval '2 days'),
        ('terms', '2026-12-19-v1', 'en', ${HASH_D}, now() - interval '1 hour'),
        ('terms', '2026-12-19-v1', 'ar', ${HASH_A}, now() - interval '1 hour')
    `;
    const body = (await (await get(5)).json()) as ConfigBody;
    expect(body.consent).toEqual({ textVersion: "2026-12-19-v1", textSha256: HASH_A });

    const requirements = await app.request("/v1/consent/requirements");
    expect(requirements.status).toBe(200);
    const requirementsBody = (await requirements.json()) as {
      items: Array<{ type: string; textVersion: string; textSha256: string; effectiveAt: string }>;
    };
    expect(requirementsBody.items.map((item) => item.textVersion)).toEqual([
      "2026-12-19-v1",
      "2026-12-01-v1",
    ]);
    expect(requirementsBody.items[0]).toMatchObject({
      type: "terms_privacy",
      textVersion: "2026-12-19-v1",
      textSha256: HASH_A,
    });
  });

  test("consent falls back to en when no ar row exists for the current version", async () => {
    await publish();
    const HASH_C = "c".repeat(64);
    await h.ownerSql`
      insert into consent_policies (kind, version, locale, text_hash, effective_at)
      values ('terms', '2026-12-20-v1', 'en', ${HASH_C}, now() - interval '1 hour')
    `;
    const body = (await (await get(5)).json()) as ConfigBody;
    expect(body.consent).toEqual({ textVersion: "2026-12-20-v1", textSha256: HASH_C });
    const requirements = await app.request("/v1/consent/requirements");
    const requirementsBody = (await requirements.json()) as {
      items: Array<{ textVersion: string; textSha256: string }>;
    };
    expect(requirementsBody.items[0]).toMatchObject({
      textVersion: "2026-12-20-v1",
      textSha256: HASH_C,
    });
  });

  test("invalid queries are rejected with field issues", async () => {
    await publish();
    const missing = await app.request("/v1/app/config?platform=android");
    expect(missing.status).toBe(400);
    await expect(missing.json()).resolves.toMatchObject({
      error: "VALIDATION_ERROR",
      messageKey: "error.VALIDATION_ERROR",
    });

    const badPlatform = await app.request("/v1/app/config?platform=ios&versionCode=5");
    expect(badPlatform.status).toBe(400);

    const badCode = await get(0);
    expect(badCode.status).toBe(400);

    const extra = await get(5, "&extra=1");
    expect(extra.status).toBe(400);
    const extraBody = (await extra.json()) as {
      details?: Array<{ path: string; code: string }>;
    };
    expect(extraBody.details).toEqual([{ path: "extra", code: "unrecognized_keys" }]);
  });

  test("requests are rate limited per client", async () => {
    await publish();
    const limited = createApp({
      runtime: h.runtime,
      buckets: { auth: new TokenBucket(1_000_000, 1_000_000) },
      apiLimits: {
        ...LIMITS,
        appConfigIp: { scope: "appconfig:ip", limit: 1, windowSeconds: 60, burst: 1 },
      },
    });
    const first = await limited.request("/v1/app/config?platform=android&versionCode=5");
    expect(first.status).toBe(200);
    const second = await limited.request("/v1/app/config?platform=android&versionCode=5");
    expect(second.status).toBe(429);
    expect(second.headers.get("retry-after")).toMatch(/^[0-9]+$/);
    await expect(second.json()).resolves.toMatchObject({
      error: "RATE_LIMITED",
      messageKey: "error.RATE_LIMITED",
    });
  });

  test("the release notes URL must be https at the database", async () => {
    await expect(
      publish({ versionCode: 7, notesUrl: "http://academy.ahmedsaleh.pro/releases/1.2.0" }),
    ).rejects.toThrow();
  });
});
