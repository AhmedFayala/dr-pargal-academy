import { describe, expect, test } from "vitest";
import type { components } from "./generated/openapi.js";
import {
  ADMIN_PER_ACTION_ACTIONS,
  ADMIN_ROUTINE_ACTIONS,
  ADMIN_SENSITIVE_ACTIONS,
  AcceptedResponseSchema,
  AdminConfirmRequestSchema,
  AdminLoginRequestSchema,
  AdminSessionResponseSchema,
  AppConfigQuerySchema,
  AppConfigResponseSchema,
  AuthSessionResponseSchema,
  LocalizedMessageSchema,
  VersionGateSchema,
  CONTRACT_DOC_VERSION,
  CONTRACT_VERSION,
  DeviceListResponseSchema,
  DeviceManagementSessionResponseSchema,
  DeviceManagementVerifyRequestSchema,
  DeviceParamsSchema,
  EmailVerificationCodeSchema,
  EmailVerificationRequestSchema,
  EntitlementHistoryItemSchema,
  EntitlementHistoryQuerySchema,
  EntitlementHistoryResponseSchema,
  EntitlementListQuerySchema,
  EntitlementListResponseSchema,
  EntitlementParamsSchema,
  EntitlementQuoteQuerySchema,
  EntitlementReadResponseSchema,
  EntitlementSummarySchema,
  StudentEntitlementSummarySchema,
  StudentSubscriptionQuoteSchema,
  ERROR_CODES,
  ErrorResponseSchema,
  HealthResponseSchema,
  LoginRequestSchema,
  LogoutRequestSchema,
  MeResponseSchema,
  OPERATIONS,
  PasswordResetConfirmRequestSchema,
  PasswordResetRequestSchema,
  PasswordResetTokenSchema,
  RegisterRequestSchema,
  RefreshRequestSchema,
  UserProfileSchema,
  SlugSchema,
  VALIDATION_ISSUE_CODES,
  errorMessageKey,
  errorResponse,
  isPerActionSensitiveAction,
  toValidationIssues,
} from "./index.js";

const DEVICE = {
  deviceId: "018f3a1c-6b2e-7c3a-9b1f-2e4d5a6b7c8d",
  platform: "android",
  appVersion: "1.0.0",
  osVersion: "14",
  locale: "ar",
} as const;

const VALID_REGISTER = {
  email: "student@example.com",
  password: "correct horse battery",
  name: "Ahmed",
  locale: "ar",
  device: DEVICE,
  consent: {
    type: "terms_privacy",
    textVersion: "2026-12-10-v1",
    accepted: true,
  },
} as const;

describe("register contract", () => {
  test("accepts a valid registration", () => {
    const result = RegisterRequestSchema.safeParse(VALID_REGISTER);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.email).toBe("student@example.com");
      expect(result.data.device.locale).toBe("ar");
    }
    for (const bad of ["bad\u0085name", "bad\u202Ename", "bad\u200Bname", "bad\uFEFFname"]) {
      expect(
        RegisterRequestSchema.safeParse({ ...VALID_REGISTER, name: bad }).success,
        JSON.stringify(bad),
      ).toBe(false);
    }
    expect(RegisterRequestSchema.safeParse({ ...VALID_REGISTER, name: "أحمد" }).success).toBe(true);
  });

  test("the generated client type is usable for the same payload", () => {
    // Compile-time: the generated OpenAPI client must accept the valid payload.
    const generated: components["schemas"]["RegisterRequest"] = {
      email: VALID_REGISTER.email,
      password: VALID_REGISTER.password,
      name: VALID_REGISTER.name,
      locale: VALID_REGISTER.locale,
      device: { ...DEVICE },
      consent: { ...VALID_REGISTER.consent },
    };
    expect(generated.email).toBe(VALID_REGISTER.email);
  });

  test("rejects a birthDate field at the boundary", () => {
    const result = RegisterRequestSchema.safeParse({
      ...VALID_REGISTER,
      birthDate: "2010-01-01",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(
        result.error.issues.some(
          (issue) =>
            issue.code === "unrecognized_keys" &&
            issue.keys.includes("birthDate"),
        ),
      ).toBe(true);
      // The mapping names the offending key so a client can surface the exact field
      // rather than an anonymous "unknown key" error.
      expect(toValidationIssues(result.error)).toContainEqual({
        path: "birthDate",
        code: "unrecognized_keys",
      });
    }
  });

  test("rejects any unknown field, not just birthDate", () => {
    const result = RegisterRequestSchema.safeParse({
      ...VALID_REGISTER,
      nickname: "x",
    });
    expect(result.success).toBe(false);
  });

  test("rejects missing consent and accepted=false", () => {
    const { consent: _consent, ...withoutConsent } = VALID_REGISTER;
    expect(RegisterRequestSchema.safeParse(withoutConsent).success).toBe(false);
    expect(
      RegisterRequestSchema.safeParse({
        ...VALID_REGISTER,
        consent: { ...VALID_REGISTER.consent, accepted: false },
      }).success,
    ).toBe(false);
  });

  test("rejects a short password, invalid email, and unknown locale", () => {
    const cases = [
      { ...VALID_REGISTER, password: "short" },
      { ...VALID_REGISTER, email: "not-an-email" },
      { ...VALID_REGISTER, locale: "fr" },
    ];
    for (const payload of cases) {
      expect(RegisterRequestSchema.safeParse(payload).success).toBe(false);
    }
  });
});

describe("auth contracts", () => {
  test("login accepts a valid payload and rejects unknown fields", () => {
    const payload = {
      email: "student@example.com",
      password: "anything presented",
      device: DEVICE,
    };
    expect(LoginRequestSchema.safeParse(payload).success).toBe(true);
    expect(
      LoginRequestSchema.safeParse({ ...payload, birthDate: "2010-01-01" })
        .success,
    ).toBe(false);
  });

  test("refresh and logout require a long opaque token", () => {
    const short = { refreshToken: "too-short" };
    const long = { refreshToken: "r".repeat(48) };
    expect(RefreshRequestSchema.safeParse(short).success).toBe(false);
    expect(RefreshRequestSchema.safeParse(long).success).toBe(true);
    expect(LogoutRequestSchema.safeParse(short).success).toBe(false);
    expect(LogoutRequestSchema.safeParse(long).success).toBe(true);
  });

  test("me response fixture parses", () => {
    const fixture = {
      user: {
        id: "018f3a1c-6b2e-7c3a-9b1f-2e4d5a6b7c8d",
        email: "student@example.com",
        name: "Ahmed",
        locale: "en",
        emailVerified: true,
        createdAt: "2026-12-10T12:00:00Z",
      },
    };
    expect(MeResponseSchema.safeParse(fixture).success).toBe(true);
    expect(UserProfileSchema.keyof().options).not.toContain("birthDate");
  });
});

describe("student profile update contract", () => {
  test("UpdateMeRequest accepts name and locale, and rejects empty, unknown-key and invalid payloads", async () => {
    const mod = (await import("./index.js")) as Record<string, unknown>;
    const schema = mod["UpdateMeRequestSchema"] as
      | {
          safeParse: (value: unknown) => {
            success: boolean;
            error?: { issues: Array<{ path: PropertyKey[]; code: string; keys?: string[] }> };
          };
        }
      | undefined;
    expect(schema).toBeDefined();
    if (!schema) return;

    expect(schema.safeParse({ name: "Ahmed", locale: "en" }).success).toBe(true);
    expect(schema.safeParse({ name: "  Trimmed name  ", locale: "ar" }).success).toBe(true);
    expect(schema.safeParse({ name: null }).success).toBe(true);
    expect(schema.safeParse({ locale: "ar" }).success).toBe(true);

    expect(schema.safeParse({}).success).toBe(false);
    expect(schema.safeParse({ email: "other@example.com" }).success).toBe(false);
    expect(schema.safeParse({ password: "new-password-value" }).success).toBe(false);
    expect(schema.safeParse({ name: "   " }).success).toBe(false);
    expect(schema.safeParse({ name: "x".repeat(81) }).success).toBe(false);
    expect(schema.safeParse({ name: "bad\u0007name" }).success).toBe(false);
    for (const bad of [
      "bad\u0085name", // C1 NEL
      "bad\u202Ename", // RLO
      "bad\u200Bname", // zero-width space
      "bad\u200Dname", // zero-width joiner
      "bad\uFEFFname", // BOM / ZWNBSP
      "bad\u061Cname", // Arabic letter mark
    ]) {
      expect(schema.safeParse({ name: bad }).success, JSON.stringify(bad)).toBe(false);
    }
    expect(schema.safeParse({ name: "أحمد علي" }).success).toBe(true);
    expect(schema.safeParse({ name: "Ahmed Ali" }).success).toBe(true);
    expect(schema.safeParse({ locale: "fr" }).success).toBe(false);
    expect(schema.safeParse({ name: "Ahmed", role: "admin" }).success).toBe(false);

    const unknown = schema.safeParse({ email: "other@example.com" });
    expect(unknown.success).toBe(false);
    expect(
      unknown.error?.issues.some(
        (issue) => issue.code === "unrecognized_keys" && issue.keys?.includes("email"),
      ),
    ).toBe(true);
  });
});

describe("consent read-back contract", () => {
  test("ConsentRequirementsResponse accepts the empty published state and validates every item", async () => {
    const mod = (await import("./index.js")) as Record<string, unknown>;
    const schema = mod["ConsentRequirementsResponseSchema"] as
      | { safeParse: (value: unknown) => { success: boolean } }
      | undefined;
    expect(schema).toBeDefined();
    if (!schema) return;

    const requirement = {
      type: "terms_privacy",
      textVersion: "2026-12-20-v1",
      textSha256: "a".repeat(64),
      effectiveAt: "2026-12-20T00:00:00.000Z",
    };
    expect(schema.safeParse({ items: [] }).success).toBe(true);
    expect(schema.safeParse({ items: [requirement] }).success).toBe(true);
    expect(schema.safeParse({ items: Array.from({ length: 10 }, () => requirement) }).success).toBe(true);
    expect(schema.safeParse({ items: Array.from({ length: 11 }, () => requirement) }).success).toBe(false);
    expect(schema.safeParse({ items: [{ ...requirement, textVersion: "draft" }] }).success).toBe(false);
    expect(schema.safeParse({ items: [{ ...requirement, textSha256: "short" }] }).success).toBe(false);
    expect(schema.safeParse({ items: [requirement], extra: true }).success).toBe(false);
  });

  test("ConsentRecordsResponse carries per-policy rows and rejects a collapsed or malformed record", async () => {
    const mod = (await import("./index.js")) as Record<string, unknown>;
    const schema = mod["ConsentRecordsResponseSchema"] as
      | { safeParse: (value: unknown) => { success: boolean } }
      | undefined;
    expect(schema).toBeDefined();
    if (!schema) return;

    const record = {
      policyKind: "terms",
      textVersion: "2026-12-01-v1",
      textSha256: "a".repeat(64),
      acceptedAt: "2026-12-19T12:00:00.000Z",
    };
    expect(schema.safeParse({ items: [] }).success).toBe(true);
    expect(schema.safeParse({ items: [record] }).success).toBe(true);
    expect(schema.safeParse({ items: [{ ...record, policyKind: "privacy" }] }).success).toBe(true);
    expect(schema.safeParse({ items: [{ ...record, policyKind: "terms_privacy" }] }).success).toBe(false);
    expect(schema.safeParse({ items: [{ ...record, textSha256: "short" }] }).success).toBe(false);
    expect(schema.safeParse({ items: [{ policyKind: "terms" }] }).success).toBe(false);
  });
});

describe("student catalog contract", () => {
  test("CatalogListQuery bounds, coercion, and default; summary items are strict", async () => {
    const mod = (await import("./index.js")) as Record<string, unknown>;
    const querySchema = mod["CatalogListQuerySchema"] as
      | {
          safeParse: (value: unknown) => {
            success: boolean;
            data?: { limit?: number };
          };
        }
      | undefined;
    const listSchema = mod["CatalogCourseListResponseSchema"] as
      | { safeParse: (value: unknown) => { success: boolean } }
      | undefined;
    expect(querySchema).toBeDefined();
    expect(listSchema).toBeDefined();
    if (!querySchema || !listSchema) return;

    const defaulted = querySchema.safeParse({});
    expect(defaulted.success).toBe(true);
    expect(defaulted.data?.limit).toBe(20);
    const coerced = querySchema.safeParse({ limit: "50", cursor: "abc" });
    expect(coerced.success).toBe(true);
    expect(coerced.data?.limit).toBe(50);
    expect(querySchema.safeParse({ limit: "0" }).success).toBe(false);
    expect(querySchema.safeParse({ limit: "101" }).success).toBe(false);
    expect(querySchema.safeParse({ limit: "1.5" }).success).toBe(false);
    expect(querySchema.safeParse({ extra: "x" }).success).toBe(false);

    const id = "018f3a1c-6b2e-7c3a-9b1f-2e4d5a6b7c8d";
    const item = {
      id,
      slug: "course-one",
      title: { ar: "دورة", en: "Course" },
      hasAccess: true,
      expiresAt: null,
    };
    expect(listSchema.safeParse({ items: [item], nextCursor: null }).success).toBe(true);
    expect(listSchema.safeParse({ items: [item], nextCursor: "v1-cursor" }).success).toBe(true);

    // Both languages must be non-empty; no invented rating/count field can ride along.
    expect(
      listSchema.safeParse({ items: [{ ...item, title: { ar: "دورة" } }], nextCursor: null }).success,
    ).toBe(false);
    expect(
      listSchema.safeParse({
        items: [{ ...item, title: { ar: " ", en: "Course" } }],
        nextCursor: null,
      }).success,
    ).toBe(false);
    expect(
      listSchema.safeParse({ items: [{ ...item, rating: 5 }], nextCursor: null }).success,
    ).toBe(false);
    expect(
      listSchema.safeParse({ items: [{ ...item, hasAccess: "yes" }], nextCursor: null }).success,
    ).toBe(false);
  });

  test("CatalogCourseDetail requires ordered lesson shape with honest duration and access state", async () => {
    const mod = (await import("./index.js")) as Record<string, unknown>;
    const detailSchema = mod["CatalogCourseDetailSchema"] as
      | { safeParse: (value: unknown) => { success: boolean } }
      | undefined;
    const paramsSchema = mod["CatalogCourseParamsSchema"] as
      | { safeParse: (value: unknown) => { success: boolean } }
      | undefined;
    expect(detailSchema).toBeDefined();
    expect(paramsSchema).toBeDefined();
    if (!detailSchema || !paramsSchema) return;

    const lesson = {
      id: "018f3a1c-6b2e-7c3a-9b1f-2e4d5a6b7c8e",
      position: 1,
      title: { ar: "محاضرة", en: "Lecture" },
      durationSeconds: 0,
      publishedAt: "2026-12-19T12:00:00.000Z",
      state: "available",
    };
    const detail = {
      id: "018f3a1c-6b2e-7c3a-9b1f-2e4d5a6b7c8d",
      slug: "course-one",
      title: { ar: "دورة", en: "Course" },
      hasAccess: false,
      expiresAt: "2027-01-01T00:00:00.000Z",
      lessons: [lesson, { ...lesson, id: "018f3a1c-6b2e-7c3a-9b1f-2e4d5a6b7c8f", position: 2, state: "locked" }],
    };
    expect(detailSchema.safeParse(detail).success).toBe(true);
    expect(
      detailSchema.safeParse({ ...detail, lessons: [{ ...lesson, state: "published" }] }).success,
    ).toBe(false);
    expect(detailSchema.safeParse({ ...detail, lessons: [{ ...lesson, durationSeconds: -1 }] }).success).toBe(false);
    expect(detailSchema.safeParse({ ...detail, lessons: [{ ...lesson, publishedAt: null }] }).success).toBe(false);
    expect(detailSchema.safeParse({ ...detail, lessons: [{ ...lesson, progress: 50 }] }).success).toBe(false);

    expect(paramsSchema.safeParse({ id: "018f3a1c-6b2e-7c3a-9b1f-2e4d5a6b7c8d" }).success).toBe(true);
    expect(paramsSchema.safeParse({ id: "not-a-uuid" }).success).toBe(false);
  });
});

describe("app config and version gate", () => {
  test("query coerces versionCode and rejects bad values", () => {
    const ok = AppConfigQuerySchema.safeParse({
      versionCode: "42",
      platform: "android",
    });
    expect(ok.success).toBe(true);
    if (ok.success) {
      expect(ok.data.versionCode).toBe(42);
    }
    expect(
      AppConfigQuerySchema.safeParse({ versionCode: "0", platform: "android" })
        .success,
    ).toBe(false);
    expect(
      AppConfigQuerySchema.safeParse({ versionCode: "1", platform: "ios" })
        .success,
    ).toBe(false);
  });

  test("config response fixture parses with reconciled names and no extra fields", () => {
    const fixture = {
      platform: "android",
      serverTime: "2026-12-10T12:00:00Z",
      versionGate: {
        minVersionCode: 3,
        latestVersionCode: 5,
        latestVersionName: "1.2.0",
        essential: false,
        apkUrl: "https://get.ahmedsaleh.pro/dr-pargal-academy-5.apk",
        sha256: "a".repeat(64),
        releaseNotesUrl: "https://academy.ahmedsaleh.pro/releases/1.2.0",
        updateRequired: false,
        updateAvailable: true,
      },
      maintenance: false,
      message: null,
      features: { minorsEnabled: false },
      consent: { textVersion: "2026-12-10-v1", textSha256: "b".repeat(64) },
    };
    expect(AppConfigResponseSchema.safeParse(fixture).success).toBe(true);
    expect(
      AppConfigResponseSchema.safeParse({ ...fixture, consent: null }).success,
    ).toBe(true);
    expect(
      AppConfigResponseSchema.safeParse({
        ...fixture,
        maintenance: true,
        message: { ar: "صيانة مجدولة", en: "Scheduled maintenance" },
      }).success,
    ).toBe(true);
    expect(
      AppConfigResponseSchema.safeParse({ ...fixture, extra: true }).success,
    ).toBe(false);
  });

  test("the gate carries apkUrl, release notes and essential; downloadUrl is gone", () => {
    const gate = {
      minVersionCode: 1,
      latestVersionCode: 2,
      latestVersionName: "1.0.1",
      essential: false,
      apkUrl: "https://get.ahmedsaleh.pro/latest.apk",
      sha256: "a".repeat(64),
      releaseNotesUrl: null,
      updateRequired: false,
      updateAvailable: true,
    };
    expect(VersionGateSchema.safeParse(gate).success).toBe(true);
    const { essential: _essential, ...noEssential } = gate;
    expect(VersionGateSchema.safeParse(noEssential).success).toBe(false);
    expect(
      VersionGateSchema.safeParse({ ...gate, downloadUrl: gate.apkUrl }).success,
    ).toBe(false);
  });

  test("a maintenance message requires both locales", () => {
    expect(
      LocalizedMessageSchema.safeParse({ ar: "صيانة", en: "Maintenance" }).success,
    ).toBe(true);
    expect(
      LocalizedMessageSchema.safeParse({ ar: "صيانة" }).success,
    ).toBe(false);
    expect(
      LocalizedMessageSchema.safeParse({ ar: "", en: "Maintenance" }).success,
    ).toBe(false);
  });
});

describe("entitlement and admin contracts", () => {
  test("course id must be a UUID", () => {
    expect(
      EntitlementParamsSchema.safeParse({ courseId: "course-1" }).success,
    ).toBe(false);
    expect(
      EntitlementParamsSchema.safeParse({
        courseId: "018f3a1c-6b2e-7c3a-9b1f-2e4d5a6b7c8d",
      }).success,
    ).toBe(true);
  });

  test("admin login is email + password; the code belongs to the confirm step", () => {
    const base = {
      email: "admin@example.com",
      password: "admin password",
    };
    expect(AdminLoginRequestSchema.safeParse(base).success).toBe(true);
    expect(
      AdminLoginRequestSchema.safeParse({ ...base, totpCode: "123456" }).success,
    ).toBe(false);
    expect(
      AdminConfirmRequestSchema.safeParse({
        challenge: "c".repeat(43),
        code: "123456",
      }).success,
    ).toBe(true);
    expect(
      AdminConfirmRequestSchema.safeParse({
        challenge: "c".repeat(43),
        code: "12345",
      }).success,
    ).toBe(false);
  });

  test("admin session fixture parses", () => {
    const fixture = {
      admin: {
        id: "018f3a1c-6b2e-7c3a-9b1f-2e4d5a6b7c8d",
        email: "admin@example.com",
      },
      accessToken: "a".repeat(64),
      csrfToken: "c".repeat(48),
      expiresIn: 600,
    };
    expect(AdminSessionResponseSchema.safeParse(fixture).success).toBe(true);
  });
});

describe("error contract", () => {
  test("every error code maps to an i18n key and a valid envelope", () => {
    for (const code of ERROR_CODES) {
      const key = errorMessageKey(code);
      expect(key).toBe(`error.${code}`);
      const envelope = errorResponse(code);
      expect(ErrorResponseSchema.safeParse(envelope).success).toBe(true);
      expect(envelope.messageKey).toBe(key);
    }
  });

  test("validation errors are mapped to stable codes, not Zod messages", () => {
    const result = RegisterRequestSchema.safeParse({
      ...VALID_REGISTER,
      email: "not-an-email",
      password: "short",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const issues = toValidationIssues(result.error);
      expect(issues.length).toBeGreaterThan(0);
      expect(issues.map((issue) => issue.code)).toContain("invalid_format");
      expect(issues.map((issue) => issue.path)).toContain("email");
      for (const issue of issues) {
        expect(VALIDATION_ISSUE_CODES).toContain(issue.code);
        expect(JSON.stringify(issue)).not.toContain("Invalid");
      }
    }
  });

  test("error envelope rejects unknown fields and bad keys", () => {
    expect(
      ErrorResponseSchema.safeParse({
        error: "NOT_FOUND",
        messageKey: "error.NOT_FOUND",
      }).success,
    ).toBe(true);
    expect(
      ErrorResponseSchema.safeParse({
        error: "NOT_FOUND",
        messageKey: "not-found",
      }).success,
    ).toBe(false);
    expect(
      ErrorResponseSchema.safeParse({
        error: "NOT_FOUND",
        messageKey: "error.NOT_FOUND",
        stack: "leak",
      }).success,
    ).toBe(false);
  });
});

describe("non-enumeration policy", () => {
  test("register has exactly one success response and no EMAIL_TAKEN", () => {
    const register = OPERATIONS.find((op) => op.operationId === "register");
    expect(register).toBeDefined();
    const successes = Object.keys(register!.responses).filter(
      (status) => Number(status) < 400,
    );
    expect(successes).toEqual(["202"]);
    expect(register!.responses[202]?.schema).toBe(AcceptedResponseSchema);
    expect(ERROR_CODES).not.toContain("EMAIL_TAKEN");
    expect(
      Object.values(register!.responses).some(
        (response) =>
          (response as { errorCode?: string }).errorCode === "EMAIL_TAKEN",
      ),
    ).toBe(false);
  });

  test("register, resend, and reset request share the identical accepted body", () => {
    for (const operationId of [
      "register",
      "resendEmailCode",
      "requestPasswordReset",
    ]) {
      const operation = OPERATIONS.find((op) => op.operationId === operationId);
      expect(operation, operationId).toBeDefined();
      const accepted = Object.entries(operation!.responses).find(
        ([status]) => status === "202",
      );
      expect(accepted, operationId).toBeDefined();
      expect(accepted![1].schema, operationId).toBe(AcceptedResponseSchema);
      expect(AcceptedResponseSchema.parse({ status: "accepted" })).toEqual({
        status: "accepted",
      });
    }
  });

  test("login failure is the same generic 401 for an unknown account and a wrong password", () => {
    const login = OPERATIONS.find((op) => op.operationId === "login");
    expect(login).toBeDefined();
    expect(login!.responses[401]?.errorCode).toBe("INVALID_CREDENTIALS");
    expect(errorResponse("INVALID_CREDENTIALS")).toEqual(
      errorResponse("INVALID_CREDENTIALS"),
    );
    expect(login!.responses[401]?.schema).toBe(ErrorResponseSchema);
    expect(
      login!.responses[403]?.description.toLowerCase(),
    ).toContain("only after the password is verified");
  });

  test("password reset request never reveals whether an account exists", () => {
    const operation = OPERATIONS.find(
      (op) => op.operationId === "requestPasswordReset",
    );
    expect(operation).toBeDefined();
    expect(operation!.responses[404]).toBeUndefined();
    expect(operation!.responses[202]?.schema).toBe(AcceptedResponseSchema);
  });
});

describe("reset token and email code separation", () => {
  test("the 6-digit code is accepted only by email verification", () => {
    expect(EmailVerificationCodeSchema.safeParse("123456").success).toBe(true);
    expect(EmailVerificationCodeSchema.safeParse("a".repeat(43)).success).toBe(
      false,
    );
    expect(
      EmailVerificationRequestSchema.safeParse({
        email: "student@example.com",
        code: "123456",
      }).success,
    ).toBe(true);
  });

  test("the reset token is long and never a 6-digit code", () => {
    const token = "A".repeat(43);
    expect(PasswordResetTokenSchema.safeParse(token).success).toBe(true);
    expect(PasswordResetTokenSchema.safeParse("123456").success).toBe(false);
    expect(
      PasswordResetConfirmRequestSchema.safeParse({
        token,
        newPassword: "correct horse battery",
      }).success,
    ).toBe(true);
    expect(
      PasswordResetConfirmRequestSchema.safeParse({
        token: "123456",
        newPassword: "correct horse battery",
      }).success,
    ).toBe(false);
  });

  test("the reset request accepts an email only", () => {
    expect(
      PasswordResetRequestSchema.safeParse({ email: "student@example.com" })
        .success,
    ).toBe(true);
    expect(
      PasswordResetRequestSchema.safeParse({
        email: "student@example.com",
        code: "123456",
      }).success,
    ).toBe(false);
  });
});

describe("idempotency and bounds", () => {
  // Admin sign-in issues or consumes one-time credentials (challenge, TOTP,
  // rotated cookie, step-up token). Storing a replayable response would put a
  // credential at rest, so these four POSTs are deliberately not idempotent;
  // the single-use token is the replay defense. Every business POST still carries
  // an Idempotency-Key.
  const ONE_TIME_ADMIN_POSTS = new Set([
    "adminLogin",
    "adminConfirm",
    "adminRefresh",
    "adminStepUp",
    "adminLogout",
    "adminEnrolmentBegin",
    "adminEnrolmentComplete",
  ]);

  // The device-management verify consumes a single-use emailed code and returns a
  // short-lived scoped access token; storing a replay would put a credential at rest.
  ONE_TIME_ADMIN_POSTS.add("verifyDeviceManagementCode");

  test("every business POST accepts an Idempotency-Key and documents IDEMPOTENCY_CONFLICT", () => {
    const posts = OPERATIONS.filter(
      (operation) =>
        operation.method === "post" &&
        !ONE_TIME_ADMIN_POSTS.has(operation.operationId),
    );
    expect(posts.length).toBeGreaterThan(0);
    for (const operation of posts) {
      expect(operation.idempotencyKey, operation.operationId).toBe(true);
      expect(
        Object.values(operation.responses).some(
          (response) => response.errorCode === "IDEMPOTENCY_CONFLICT",
        ),
        operation.operationId,
      ).toBe(true);
    }
  });

  test("every body operation states a bounded body size", () => {
    const withBody = OPERATIONS.filter(
      (operation) => operation.request?.body !== undefined,
    );
    expect(withBody.length).toBeGreaterThan(0);
    for (const operation of withBody) {
      expect(operation.maxBodyBytes, operation.operationId).toBeGreaterThanOrEqual(
        1024,
      );
      expect(operation.maxBodyBytes, operation.operationId).toBeLessThanOrEqual(
        65536,
      );
    }
  });

  test("every sensitive action is classified exactly once, routine or per-action", () => {
    const routine = [...ADMIN_ROUTINE_ACTIONS];
    const perAction = [...ADMIN_PER_ACTION_ACTIONS];
    expect(new Set([...routine, ...perAction]).size).toBe(
      ADMIN_SENSITIVE_ACTIONS.length,
    );
    expect([...routine, ...perAction].sort()).toEqual(
      [...ADMIN_SENSITIVE_ACTIONS].sort(),
    );
    for (const action of ADMIN_SENSITIVE_ACTIONS) {
      expect(isPerActionSensitiveAction(action)).toBe(
        (ADMIN_PER_ACTION_ACTIONS as readonly string[]).includes(action),
      );
    }
  });

  test("the ruler-named per-action classes are fixed", () => {
    for (const action of [
      "payment.refund",
      "report.export",
      "student.disable",
      "settings.security.update",
      "owner.session.revoke",
      "student.enable",
    ]) {
      expect(isPerActionSensitiveAction(action as never)).toBe(true);
    }
    for (const action of [
      "entitlement.grant",
      "entitlement.revoke",
      "payment.verify",
      "course.create",
      "course.publish",
      "lesson.create",
      "lesson.publish",
      "plan.create",
      "plan.change",
    ]) {
      expect(isPerActionSensitiveAction(action as never)).toBe(false);
    }
  });

  test("entitlement list is bounded and paginated", () => {
    const defaults = EntitlementListQuerySchema.safeParse({});
    expect(defaults.success).toBe(true);
    if (defaults.success) {
      expect(defaults.data.limit).toBe(20);
    }
    expect(EntitlementListQuerySchema.safeParse({ limit: "100" }).success).toBe(
      true,
    );
    expect(EntitlementListQuerySchema.safeParse({ limit: "101" }).success).toBe(
      false,
    );
    expect(EntitlementListQuerySchema.safeParse({ limit: "0" }).success).toBe(
      false,
    );
    expect(
      EntitlementListResponseSchema.safeParse({ items: [], nextCursor: null })
        .success,
    ).toBe(true);
    expect(
      EntitlementListResponseSchema.safeParse({ items: [] }).success,
    ).toBe(false);
  });
});

describe("device registry contract", () => {
  test("DEVICE_LIMIT_REACHED is a contract error with a message key", () => {
    expect(ERROR_CODES).toContain("DEVICE_LIMIT_REACHED");
    const envelope = errorResponse("DEVICE_LIMIT_REACHED");
    expect(envelope.messageKey).toBe("error.DEVICE_LIMIT_REACHED");
    expect(ErrorResponseSchema.safeParse(envelope).success).toBe(true);
  });

  test("device-management verify takes an email and a six-digit code only", () => {
    expect(
      DeviceManagementVerifyRequestSchema.safeParse({
        email: "student@example.com",
        code: "123456",
      }).success,
    ).toBe(true);
    expect(
      DeviceManagementVerifyRequestSchema.safeParse({
        email: "student@example.com",
        code: "12345",
      }).success,
    ).toBe(false);
    expect(
      DeviceManagementVerifyRequestSchema.safeParse({
        email: "student@example.com",
        code: "123456",
        deviceId: DEVICE.deviceId,
      }).success,
    ).toBe(false);
  });

  test("the device-management session carries a scoped token and no refresh token", () => {
    const fixture = {
      accessToken: "a".repeat(40),
      tokenType: "Bearer",
      expiresIn: 600,
      scope: "device_management",
    };
    expect(DeviceManagementSessionResponseSchema.safeParse(fixture).success).toBe(true);
    expect(
      DeviceManagementSessionResponseSchema.safeParse({
        ...fixture,
        scope: "student",
      }).success,
    ).toBe(false);
    expect(
      DeviceManagementSessionResponseSchema.safeParse({
        ...fixture,
        refreshToken: "r".repeat(48),
      }).success,
    ).toBe(false);
  });

  test("the device list is bounded truth with a recorded notice", () => {
    const fixture = {
      devices: [
        {
          deviceId: DEVICE.deviceId,
          platform: "android",
          firstSeenAt: "2026-12-19T10:00:00Z",
          lastSeenAt: "2026-12-19T12:00:00Z",
        },
      ],
      maxDevices: 3,
      notices: [
        {
          kind: "devices_trimmed",
          recordedAt: "2026-12-19T09:00:00Z",
          removedCount: 2,
        },
      ],
    };
    expect(DeviceListResponseSchema.safeParse(fixture).success).toBe(true);
    expect(
      DeviceListResponseSchema.safeParse({ ...fixture, devices: [{ ...fixture.devices[0], current: true }] })
        .success,
    ).toBe(false);
  });

  test("the device revoke path parameter is a UUID", () => {
    expect(DeviceParamsSchema.safeParse({ deviceId: DEVICE.deviceId }).success).toBe(true);
    expect(DeviceParamsSchema.safeParse({ deviceId: "not-a-uuid" }).success).toBe(false);
  });

  test("the three device operations are published with the right security", () => {
    const byId = new Map(OPERATIONS.map((operation) => [operation.operationId, operation]));
    expect(byId.get("listDevices")?.method).toBe("get");
    expect(byId.get("listDevices")?.path).toBe("/v1/devices");
    expect(byId.get("listDevices")?.security).toBe("bearer");
    const revoke = byId.get("revokeDevice");
    expect(revoke?.method).toBe("delete");
    expect(revoke?.path).toBe("/v1/devices/{deviceId}");
    expect(revoke?.responses[204]).toBeDefined();
    expect(revoke?.responses[404]?.errorCode).toBe("NOT_FOUND");
    const verify = byId.get("verifyDeviceManagementCode");
    expect(verify?.method).toBe("post");
    expect(verify?.path).toBe("/v1/auth/device-management/verify");
    expect(verify?.security).toBe("none");
    expect(verify?.responses[403]).toBeUndefined();
    expect(String(verify?.noIdempotencyKeyReason ?? "").length).toBeGreaterThan(20);
  });
});

describe("response fixtures and version constants", () => {
  test("auth session fixture parses", () => {
    const fixture = {
      user: {
        id: "018f3a1c-6b2e-7c3a-9b1f-2e4d5a6b7c8d",
        email: "student@example.com",
        locale: "ar",
        emailVerified: false,
        createdAt: "2026-12-10T12:00:00Z",
      },
      tokens: {
        accessToken: "a".repeat(40),
        refreshToken: "r".repeat(48),
        tokenType: "Bearer",
        expiresIn: 900,
        refreshExpiresIn: 2_592_000,
      },
      consent: {
        type: "terms_privacy",
        textVersion: "2026-12-10-v1",
        textSha256: "d".repeat(64),
        acceptedAt: "2026-12-10T12:00:00Z",
      },
    };
    expect(AuthSessionResponseSchema.safeParse(fixture).success).toBe(true);
  });

  test("health fixture parses and versions are stable", () => {
    expect(CONTRACT_VERSION).toBe("v1");
    expect(CONTRACT_DOC_VERSION).toBe("1.0.0");
    expect(
      HealthResponseSchema.safeParse({
        status: "ok",
        service: "api",
        contractVersion: "v1",
      }).success,
    ).toBe(true);
  });
});

describe("B4 student entitlement contracts", () => {
  const PLAN_REF = {
    id: "018f3a1c-6b2e-7c3a-9b1f-2e4d5a6b7c8d",
    slug: "term-120",
    name: { ar: "خطة الترم", en: "Term plan" },
  };
  const PLAN = { ...PLAN_REF, durationDays: 120 };
  const SUMMARY = {
    courseId: "018f3a1c-6b2e-7c3a-9b1f-2e4d5a6b7c8e",
    courseSlug: "algebra-foundations",
    plan: PLAN,
    grantedAt: "2026-12-19T10:00:00.000Z",
    expiresAt: "2027-04-18T10:00:00.000Z",
    daysRemaining: 120,
  };
  const HISTORY_ITEM = {
    kind: "upgrade",
    occurredAt: "2026-12-19T10:00:00.000Z",
    courseId: SUMMARY.courseId,
    courseSlug: SUMMARY.courseSlug,
    planBefore: PLAN_REF,
    planAfter: PLAN_REF,
    durationDays: 120,
    amountPaidPiastres: 96_633,
    deductedPiastres: 33_267,
    remainingDays: 20,
    newExpiry: "2027-04-18T10:00:00.000Z",
  };
  const QUOTE: components["schemas"]["StudentSubscriptionQuote"] = {
    action: "upgrade",
    planBeforeId: PLAN_REF.id,
    planAfterId: PLAN_REF.id,
    planBefore: PLAN_REF,
    planAfter: PLAN_REF,
    durationDays: 120,
    remainingDays: 20,
    fullPricePiastres: 129_900,
    deductedPiastres: 33_267,
    amountDuePiastres: 96_633,
    newExpiry: "2027-04-18T10:00:00.000Z",
  };

  test("enriched read schemas accept plan snapshots and stay strict; the admin summary is unchanged", () => {
    expect(StudentEntitlementSummarySchema.keyof().options.sort()).toEqual([
      "courseId",
      "courseSlug",
      "daysRemaining",
      "expiresAt",
      "grantedAt",
      "plan",
    ]);
    expect(StudentEntitlementSummarySchema.safeParse(SUMMARY).success).toBe(true);
    expect(
      StudentEntitlementSummarySchema.safeParse({ ...SUMMARY, daysRemaining: null }).success,
    ).toBe(true);
    expect(
      StudentEntitlementSummarySchema.safeParse({ ...SUMMARY, daysRemaining: -1 }).success,
    ).toBe(false);
    expect(
      StudentEntitlementSummarySchema.safeParse({ ...SUMMARY, pricePiastres: 129_900 }).success,
    ).toBe(false);
    const { plan: _plan, ...withoutPlan } = SUMMARY;
    expect(StudentEntitlementSummarySchema.safeParse(withoutPlan).success).toBe(false);

    expect(EntitlementReadResponseSchema.keyof().options.sort()).toEqual([
      "active",
      "courseId",
      "daysRemaining",
      "expiresAt",
      "grantedAt",
      "plan",
    ]);
    expect(
      EntitlementReadResponseSchema.safeParse({
        courseId: SUMMARY.courseId,
        active: true,
        plan: PLAN,
        grantedAt: SUMMARY.grantedAt,
        expiresAt: null,
        daysRemaining: null,
      }).success,
    ).toBe(true);
    expect(
      EntitlementReadResponseSchema.safeParse({
        courseId: SUMMARY.courseId,
        active: false,
        plan: null,
        grantedAt: null,
        expiresAt: null,
        daysRemaining: 0,
      }).success,
    ).toBe(true);
    expect(
      EntitlementReadResponseSchema.safeParse({ ...SUMMARY, active: true, reason: "internal" })
        .success,
    ).toBe(false);

    // Admin detail lines keep their four-field shape (B4 does not alter admin contracts).
    expect(EntitlementSummarySchema.keyof().options.sort()).toEqual([
      "courseId",
      "courseSlug",
      "expiresAt",
      "grantedAt",
    ]);

    const generatedSummary: components["schemas"]["StudentEntitlementSummary"] = SUMMARY;
    const generatedPlan: components["schemas"]["StudentPlan"] = PLAN;
    expect(generatedSummary.plan.durationDays).toBe(120);
    expect(generatedPlan.slug).toBe("term-120");
  });

  test("history schema is a strict safe projection with no internal ledger fields", () => {
    expect(EntitlementHistoryItemSchema.keyof().options.sort()).toEqual([
      "amountPaidPiastres",
      "courseId",
      "courseSlug",
      "deductedPiastres",
      "durationDays",
      "kind",
      "newExpiry",
      "occurredAt",
      "planAfter",
      "planBefore",
      "remainingDays",
    ]);
    expect(EntitlementHistoryItemSchema.safeParse(HISTORY_ITEM).success).toBe(true);
    expect(
      EntitlementHistoryItemSchema.safeParse({
        ...HISTORY_ITEM,
        kind: "expired",
        planBefore: PLAN_REF,
        planAfter: null,
        amountPaidPiastres: null,
        deductedPiastres: null,
        remainingDays: null,
        newExpiry: null,
        durationDays: null,
      }).success,
    ).toBe(true);
    expect(
      EntitlementHistoryItemSchema.safeParse({ ...HISTORY_ITEM, kind: "mystery" }).success,
    ).toBe(false);

    for (const key of [
      "reason",
      "actorId",
      "actorType",
      "source",
      "externalRef",
      "idempotencyKey",
      "seq",
    ]) {
      const parsed = EntitlementHistoryItemSchema.safeParse({ ...HISTORY_ITEM, [key]: "canary" });
      expect(parsed.success, key).toBe(false);
      if (!parsed.success) {
        expect(toValidationIssues(parsed.error)).toContainEqual({
          path: key,
          code: "unrecognized_keys",
        });
      }
    }

    expect(EntitlementHistoryQuerySchema.parse({})).toEqual({ limit: 20 });
    expect(EntitlementHistoryQuerySchema.safeParse({ limit: 100 }).success).toBe(true);
    expect(EntitlementHistoryQuerySchema.safeParse({ limit: 101 }).success).toBe(false);
    expect(EntitlementHistoryQuerySchema.safeParse({ limit: 0 }).success).toBe(false);
    expect(EntitlementHistoryQuerySchema.safeParse({ cursor: "x".repeat(257) }).success).toBe(false);
    expect(
      EntitlementHistoryResponseSchema.safeParse({ items: [HISTORY_ITEM], nextCursor: null })
        .success,
    ).toBe(true);
  });

  test("quote contract carries the worked arithmetic and strict inputs", () => {
    expect(EntitlementQuoteQuerySchema.safeParse({ planId: PLAN_REF.id }).success).toBe(true);
    expect(EntitlementQuoteQuerySchema.safeParse({}).success).toBe(false);
    expect(EntitlementQuoteQuerySchema.safeParse({ planId: "not-a-uuid" }).success).toBe(false);
    expect(
      EntitlementQuoteQuerySchema.safeParse({ planId: PLAN_REF.id, now: "2026-12-19" }).success,
    ).toBe(false);

    expect(StudentSubscriptionQuoteSchema.safeParse(QUOTE).success).toBe(true);
    expect(Object.keys(QUOTE).sort()).toEqual([
      "action",
      "amountDuePiastres",
      "deductedPiastres",
      "durationDays",
      "fullPricePiastres",
      "newExpiry",
      "planAfter",
      "planAfterId",
      "planBefore",
      "planBeforeId",
      "remainingDays",
    ]);
    expect(
      StudentSubscriptionQuoteSchema.safeParse({ ...QUOTE, amountDuePiastres: -1 }).success,
    ).toBe(false);
    expect(
      StudentSubscriptionQuoteSchema.safeParse({ ...QUOTE, computedOnClient: true }).success,
    ).toBe(false);
    expect(QUOTE.amountDuePiastres).toBe(96_633);
  });

});

describe("slug bound", () => {
  test("a slug is capped at 160 characters", () => {
    expect(SlugSchema.safeParse("a".repeat(160)).success).toBe(true);
    const tooLong = SlugSchema.safeParse("a".repeat(161));
    expect(tooLong.success).toBe(false);
    if (!tooLong.success) {
      expect(toLongIssue(tooLong.error)).toMatchObject({ path: "", code: "too_big" });
    }
  });

  function toLongIssue(error: Parameters<typeof toValidationIssues>[0]) {
    return toValidationIssues(error)[0]!;
  }
});
