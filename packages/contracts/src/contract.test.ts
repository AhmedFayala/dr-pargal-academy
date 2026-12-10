import { describe, expect, test } from "vitest";
import type { components } from "./generated/openapi.js";
import {
  AdminLoginRequestSchema,
  AdminSessionResponseSchema,
  AppConfigQuerySchema,
  AppConfigResponseSchema,
  AuthSessionResponseSchema,
  CONTRACT_DOC_VERSION,
  CONTRACT_VERSION,
  EntitlementParamsSchema,
  ERROR_CODES,
  ErrorResponseSchema,
  HealthResponseSchema,
  LoginRequestSchema,
  LogoutRequestSchema,
  MeResponseSchema,
  RegisterRequestSchema,
  RefreshRequestSchema,
  UserProfileSchema,
  VALIDATION_ISSUE_CODES,
  errorMessageKey,
  errorResponse,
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
      expect(toValidationIssues(result.error)).toContainEqual({
        path: "",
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

  test("config response fixture parses and carries no extra fields", () => {
    const fixture = {
      platform: "android",
      serverTime: "2026-12-10T12:00:00Z",
      versionGate: {
        minVersionCode: 1,
        latestVersionCode: 2,
        latestVersionName: "1.0.1",
        downloadUrl: "https://get.ahmedsaleh.pro/latest.apk",
        sha256: "a".repeat(64),
        updateRequired: false,
        updateAvailable: true,
      },
      features: { minorsEnabled: false },
      consent: { textVersion: "2026-12-10-v1", textSha256: "b".repeat(64) },
    };
    expect(AppConfigResponseSchema.safeParse(fixture).success).toBe(true);
    expect(
      AppConfigResponseSchema.safeParse({ ...fixture, extra: true }).success,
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

  test("admin login requires a six-digit TOTP", () => {
    const base = {
      email: "admin@example.com",
      password: "admin password",
    };
    expect(
      AdminLoginRequestSchema.safeParse({ ...base, totpCode: "123456" }).success,
    ).toBe(true);
    expect(
      AdminLoginRequestSchema.safeParse({ ...base, totpCode: "12345" }).success,
    ).toBe(false);
  });

  test("admin session fixture parses", () => {
    const fixture = {
      admin: {
        id: "018f3a1c-6b2e-7c3a-9b1f-2e4d5a6b7c8d",
        email: "admin@example.com",
      },
      csrfToken: "c".repeat(48),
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
