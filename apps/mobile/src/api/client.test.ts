import { describe, expect, test } from "vitest";
import { ApiError, createApiClient, type Transport, type TransportRequest } from "./client";

const user = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "student@demo.invalid",
  name: "Student",
  locale: "ar" as const,
  emailVerified: true,
  createdAt: "2026-12-19T10:00:00.000Z",
};
const session = {
  user,
  tokens: {
    accessToken: "access-token-value-000001",
    refreshToken: "refresh-token-value-0000000000000000001",
    tokenType: "Bearer" as const,
    expiresIn: 900,
    refreshExpiresIn: 2592000,
  },
};
const config = {
  platform: "android" as const,
  serverTime: "2026-12-19T12:00:00.000Z",
  versionGate: {
    minVersionCode: 1,
    latestVersionCode: 2,
    latestVersionName: "1.1.0",
    essential: false,
    apkUrl: "https://get.ahmedsaleh.pro/app-2.apk",
    sha256: "a".repeat(64),
    releaseNotesUrl: null,
    updateRequired: false,
    updateAvailable: true,
  },
  maintenance: false,
  message: null,
  features: { minorsEnabled: false },
  consent: null,
};

function setup(handler: (req: TransportRequest) => { status: number; bodyText: string; headers?: Record<string, string> }) {
  const seen: TransportRequest[] = [];
  const transport: Transport = async (req) => {
    seen.push(req);
    const result = handler(req);
    return { status: result.status, bodyText: result.bodyText, headers: result.headers ?? {} };
  };
  const api = createApiClient({
    baseUrl: "http://10.0.2.2:18080/",
    transport,
    idempotencyKey: () => "test-key-000000000001",
  });
  return { api, seen };
}

const json = (value: unknown): string => JSON.stringify(value);

describe("API client", () => {
  test("getAppConfig builds the query and parses the published schema", async () => {
    const { api, seen } = setup(() => ({ status: 200, bodyText: json(config) }));
    const result = await api.getAppConfig({ versionCode: 1, platform: "android" });
    expect(result).toEqual(config);
    expect(seen[0]!.method).toBe("GET");
    expect(seen[0]!.url).toBe("http://10.0.2.2:18080/v1/app/config?versionCode=1&platform=android");
    expect(seen[0]!.headers.authorization).toBeUndefined();
    expect(seen[0]!.body).toBeNull();
  });

  test("error envelopes map to typed ApiError with Retry-After", async () => {
    const { api } = setup((req) => {
      if (req.url.includes("/v1/app/config")) {
        return {
          status: 404,
          bodyText: json({ error: "NOT_FOUND", messageKey: "error.NOT_FOUND", requestId: "req-1" }),
        };
      }
      return {
        status: 429,
        bodyText: json({ error: "RATE_LIMITED", messageKey: "error.RATE_LIMITED" }),
        headers: { "retry-after": "7" },
      };
    });
    const notFound = await api.getAppConfig({ versionCode: 1, platform: "android" }).catch((e: unknown) => e);
    expect(notFound).toBeInstanceOf(ApiError);
    expect((notFound as ApiError).code).toBe("NOT_FOUND");
    expect((notFound as ApiError).status).toBe(404);
    expect((notFound as ApiError).requestId).toBe("req-1");

    const limited = await api.login(
      { email: "student@demo.invalid", password: "correct horse battery", device: { deviceId: user.id, platform: "android", appVersion: "1.0.0", locale: "ar" } },
    ).catch((e: unknown) => e);
    expect((limited as ApiError).code).toBe("RATE_LIMITED");
    expect((limited as ApiError).retryAfterSeconds).toBe(7);
  });

  test("register carries an Idempotency-Key and validates its body", async () => {
    const { api, seen } = setup(() => ({ status: 202, bodyText: json({ status: "accepted" }) }));
    const body = {
      email: "student@demo.invalid",
      password: "correct horse battery",
      name: "Student",
      locale: "ar" as const,
      device: { deviceId: user.id, platform: "android" as const, appVersion: "1.0.0", locale: "ar" as const },
      consent: { type: "terms_privacy" as const, textVersion: "2026-12-19-v1", accepted: true as const },
    };
    const result = await api.register(body);
    expect(result).toEqual({ status: "accepted" });
    expect(seen[0]!.method).toBe("POST");
    expect(seen[0]!.headers["idempotency-key"]).toBe("test-key-000000000001");
    expect(seen[0]!.headers["content-type"]).toBe("application/json");
    expect(JSON.parse(seen[0]!.body ?? "null")).toEqual(body);
  });

  test("verify and refresh send the x-device-id header; refresh sends no Authorization", async () => {
    const { api, seen } = setup((req) => {
      if (req.url.endsWith("/v1/auth/refresh")) {
        return { status: 200, bodyText: json(session) };
      }
      return { status: 200, bodyText: json(session) };
    });
    await api.verifyEmail({
      email: "student@demo.invalid",
      code: "123456",
      deviceId: user.id,
    });
    expect(seen[0]!.headers["x-device-id"]).toBe(user.id);
    expect(seen[0]!.headers["idempotency-key"]).toBe("test-key-000000000001");
    await api.refresh("refresh-token-value-0000000000000000001", user.id);
    expect(seen[1]!.headers["x-device-id"]).toBe(user.id);
    expect(seen[1]!.headers.authorization).toBeUndefined();
    expect(JSON.parse(seen[1]!.body ?? "null")).toEqual({
      refreshToken: "refresh-token-value-0000000000000000001",
    });
  });

  test("authenticated reads send Bearer and PATCH profile sends the minimal body", async () => {
    const { api, seen } = setup((req) => {
      if (req.method === "PATCH") {
        return { status: 200, bodyText: json({ user: { ...user, name: "New Name", locale: "en" } }) };
      }
      return { status: 200, bodyText: json({ user }) };
    });
    await api.me("access-token-value-000001");
    expect(seen[0]!.headers.authorization).toBe("Bearer access-token-value-000001");
    const updated = await api.updateMe("access-token-value-000001", { name: "New Name", locale: "en" });
    expect(updated.user.name).toBe("New Name");
    expect(seen[1]!.method).toBe("PATCH");
    expect(JSON.parse(seen[1]!.body ?? "null")).toEqual({ name: "New Name", locale: "en" });
  });

  test("consent requirements accept the empty published state and validate items", async () => {
    const { api } = setup(() => ({ status: 200, bodyText: json({ items: [] }) }));
    const result = await api.getConsentRequirements();
    expect(result).toEqual({ items: [] });
    const bad = setup(() => ({ status: 200, bodyText: json({ items: [{ type: "terms_privacy" }] }) }));
    await expect(bad.api.getConsentRequirements()).rejects.toMatchObject({
      code: "INVALID_RESPONSE",
    });
    const extra = setup(() => ({
      status: 200,
      bodyText: json({ items: [], extra: true }),
    }));
    await expect(extra.api.getConsentRequirements()).rejects.toMatchObject({
      code: "INVALID_RESPONSE",
    });
  });

  test("devices, catalog, entitlements, history and quote parse their contracts", async () => {
    const courseId = "22222222-2222-4222-8222-222222222222";
    const planId = "33333333-3333-4333-8333-333333333333";
    const plan = { id: planId, slug: "monthly", name: { ar: "شهري", en: "Monthly" }, durationDays: 30 };
    const localised = { ar: "كورس", en: "Course" };
    const responses: Record<string, unknown> = {
      "/v1/devices": {
        devices: [
          {
            deviceId: user.id,
            platform: "android",
            firstSeenAt: "2026-12-19T09:00:00.000Z",
            lastSeenAt: "2026-12-19T11:00:00.000Z",
          },
        ],
        maxDevices: 3,
        notices: [],
      },
      "/v1/courses": {
        items: [{ id: courseId, slug: "course-1", title: localised, hasAccess: true, expiresAt: null }],
        nextCursor: null,
      },
      [`/v1/courses/${courseId}`]: {
        id: courseId,
        slug: "course-1",
        title: localised,
        hasAccess: true,
        expiresAt: null,
        lessons: [
          {
            id: "44444444-4444-4444-8444-444444444444",
            position: 1,
            title: localised,
            durationSeconds: 0,
            publishedAt: "2026-12-19T08:00:00.000Z",
            state: "available",
          },
        ],
      },
      "/v1/entitlements": {
        items: [
          {
            courseId,
            courseSlug: "course-1",
            plan,
            grantedAt: "2026-12-01T00:00:00.000Z",
            expiresAt: null,
            daysRemaining: null,
          },
        ],
        nextCursor: null,
      },
      "/v1/entitlements/history": {
        items: [
          {
            kind: "grant",
            occurredAt: "2026-12-01T00:00:00.000Z",
            courseId,
            courseSlug: "course-1",
            planBefore: null,
            planAfter: { id: planId, slug: "monthly", name: plan.name },
            durationDays: 30,
            amountPaidPiastres: 49900,
            deductedPiastres: null,
            remainingDays: 30,
            newExpiry: "2026-12-31T00:00:00.000Z",
          },
        ],
        nextCursor: null,
      },
      [`/v1/entitlements/${courseId}`]: {
        courseId,
        active: true,
        plan,
        grantedAt: "2026-12-01T00:00:00.000Z",
        expiresAt: "2026-12-31T00:00:00.000Z",
        daysRemaining: 12,
      },
      [`/v1/entitlements/${courseId}/subscription-quote`]: {
        action: "renewal",
        planBeforeId: planId,
        planAfterId: planId,
        planBefore: { id: planId, slug: "monthly", name: plan.name },
        planAfter: { id: planId, slug: "monthly", name: plan.name },
        durationDays: 30,
        remainingDays: 10,
        fullPricePiastres: 49900,
        deductedPiastres: 0,
        amountDuePiastres: 49900,
        newExpiry: "2027-01-30T00:00:00.000Z",
      },
    };
    const { api, seen } = setup((req) => {
      const path = req.url.replace("http://10.0.2.2:18080", "").split("?")[0]!;
      return { status: 200, bodyText: json(responses[path]) };
    });
    const token = "access-token-value-000001";
    const devices = await api.listDevices(token);
    expect(devices.maxDevices).toBe(3);
    await api.revokeDevice(token, user.id);
    expect(seen[1]!.method).toBe("DELETE");
    const courses = await api.listCourses(token, { limit: 20 });
    expect(courses.items[0]!.title.ar).toBe("كورس");
    const detail = await api.getCourse(token, courseId);
    expect(detail.lessons).toHaveLength(1);
    const entitlements = await api.listEntitlements(token);
    expect(entitlements.items[0]!.plan.durationDays).toBe(30);
    const history = await api.listEntitlementHistory(token, { limit: 5 });
    expect(history.items[0]!.kind).toBe("grant");
    const read = await api.readEntitlement(token, courseId);
    expect(read.active).toBe(true);
    const quote = await api.getSubscriptionQuote(token, courseId, planId);
    expect(quote.amountDuePiastres).toBe(49900);
    expect(seen.find((r) => r.url.includes("subscription-quote"))!.url).toContain(
      `planId=${planId}`,
    );
    expect(seen.find((r) => r.url.includes("/v1/courses?"))!.url).toContain("limit=20");
    expect(seen.find((r) => r.url.includes("/v1/courses?"))!.url).not.toContain("cursor");
  });

  test("204 responses return undefined and 404 delete maps to NOT_FOUND", async () => {
    const { api } = setup((req) => {
      if (req.method === "DELETE") {
        return { status: 404, bodyText: json({ error: "NOT_FOUND", messageKey: "error.NOT_FOUND" }) };
      }
      return { status: 204, bodyText: "" };
    });
    await expect(api.logout("refresh-token-value-0000000000000000001")).resolves.toBeUndefined();
    await expect(api.revokeDevice("access-token-value-000001", user.id)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(
      api.confirmPasswordReset("token-value-000000000000000000000000000000000000", "correct horse battery"),
    ).resolves.toBeUndefined();
  });

  test("transport failures map to NETWORK and timeout to TIMEOUT", async () => {
    const network = createApiClient({
      baseUrl: "http://x",
      transport: async () => {
        throw new TypeError("Network request failed");
      },
      idempotencyKey: () => "test-key-000000000001",
    });
    await expect(network.getAppConfig({ versionCode: 1, platform: "android" })).rejects.toMatchObject({
      code: "NETWORK",
    });
    const timeout = createApiClient({
      baseUrl: "http://x",
      transport: async () => {
        const error = new Error("aborted");
        error.name = "AbortError";
        throw error;
      },
      idempotencyKey: () => "test-key-000000000001",
    });
    await expect(timeout.getAppConfig({ versionCode: 1, platform: "android" })).rejects.toMatchObject({
      code: "TIMEOUT",
    });
  });

  test("malformed JSON and schema violations are INVALID_RESPONSE", async () => {
    const badJson = setup(() => ({ status: 200, bodyText: "not-json" }));
    await expect(badJson.api.getAppConfig({ versionCode: 1, platform: "android" })).rejects.toMatchObject({
      code: "INVALID_RESPONSE",
    });
    const badSchema = setup(() => ({ status: 200, bodyText: json({ ...config, versionGate: null }) }));
    await expect(badSchema.api.getAppConfig({ versionCode: 1, platform: "android" })).rejects.toMatchObject({
      code: "INVALID_RESPONSE",
    });
  });
});
