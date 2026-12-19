import { z } from "zod";
import {
  AcceptedResponseSchema,
  AppConfigResponseSchema,
  AuthSessionResponseSchema,
  CatalogCourseDetailSchema,
  CatalogCourseListResponseSchema,
  ConsentAcceptResponseSchema,
  ConsentRecordsResponseSchema,
  ConsentRequirementSchema,
  DeviceListResponseSchema,
  DeviceManagementSessionResponseSchema,
  EntitlementHistoryResponseSchema,
  EntitlementListResponseSchema,
  EntitlementReadResponseSchema,
  ErrorResponseSchema,
  MeResponseSchema,
  StudentSubscriptionQuoteSchema,
  type AcceptedResponse,
  type AppConfigQuery,
  type AppConfigResponse,
  type AuthSessionResponse,
  type CatalogCourseDetail,
  type CatalogCourseListResponse,
  type ConsentAcceptRequest,
  type ConsentAcceptResponse,
  type ConsentRecord,
  type ConsentRecordsResponse,
  type DeviceListResponse,
  type DeviceManagementSessionResponse,
  type EntitlementHistoryResponse,
  type EntitlementListResponse,
  type EntitlementReadResponse,
  type ErrorCode,
  type ErrorResponse,
  type LoginRequest,
  type MeResponse,
  type RegisterRequest,
  type StudentSubscriptionQuote,
  type UpdateMeRequest,
} from "@dr-pargal/contracts";

export type ApiErrorCode = ErrorCode | "NETWORK" | "TIMEOUT" | "INVALID_RESPONSE" | "HTTP_ERROR";

export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly status: number | null;
  readonly details: ErrorResponse["details"] | undefined;
  readonly requestId: string | undefined;
  readonly retryAfterSeconds: number | undefined;

  constructor(
    code: ApiErrorCode,
    options: {
      status?: number | undefined;
      details?: ErrorResponse["details"] | undefined;
      requestId?: string | undefined;
      retryAfterSeconds?: number | undefined;
    } = {},
  ) {
    super(code);
    this.name = "ApiError";
    this.code = code;
    this.status = options.status ?? null;
    this.details = options.details;
    this.requestId = options.requestId;
    this.retryAfterSeconds = options.retryAfterSeconds;
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

export type TransportRequest = {
  method: "GET" | "POST" | "PATCH" | "DELETE";
  url: string;
  headers: Record<string, string>;
  body: string | null;
  timeoutMs: number;
};

export type TransportResponse = {
  status: number;
  headers: Record<string, string>;
  bodyText: string;
};

export type Transport = (
  request: TransportRequest,
  signal: AbortSignal,
) => Promise<TransportResponse>;

export type ApiClientOptions = {
  baseUrl: string;
  transport?: Transport;
  idempotencyKey?: () => string;
  timeoutMs?: number;
};

/**
 * The published requirements schema requires at least one item, but the
 * running staging API answers `{"items":[]}` while no policy is published.
 * The client tolerates an empty list, validates every returned item, and the
 * shell blocks registration when the list is empty (see verification §1.7).
 */
const ConsentRequirementsLenientSchema = z.object({
  items: z.array(ConsentRequirementSchema),
});

export function fetchTransport(request: TransportRequest, signal: AbortSignal): Promise<TransportResponse> {
  const init: RequestInit = {
    method: request.method,
    headers: request.headers,
    signal,
  };
  if (request.body !== null) init.body = request.body;
  return fetch(request.url, init).then(async (response) => {
    const headers: Record<string, string> = {};
    response.headers.forEach((value, key) => {
      headers[key.toLowerCase()] = value;
    });
    return {
      status: response.status,
      headers,
      bodyText: await response.text(),
    };
  });
}

function makeUrl(baseUrl: string, path: string, query?: Record<string, string | number | undefined>): string {
  const root = baseUrl.replace(/\/+$/, "");
  const search = new URLSearchParams();
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined) search.set(key, String(value));
    }
  }
  const qs = search.toString();
  return `${root}${path}${qs ? `?${qs}` : ""}`;
}

const defaultIdempotencyKey = (): string => {
  const random = Math.random().toString(36).slice(2).padEnd(12, "0");
  const time = Date.now().toString(36);
  return `dpa-${time}-${random}`.slice(0, 48);
};

type RequestSpec = {
  method: TransportRequest["method"];
  path: string;
  query?: Record<string, string | number | undefined>;
  body?: unknown;
  accessToken?: string;
  deviceId?: string;
  idempotency?: boolean;
};

type Parser<T> = {
  safeParse(value: unknown): { success: true; data: T } | { success: false };
};

export function createApiClient(options: ApiClientOptions) {
  const transport = options.transport ?? fetchTransport;
  const nextKey = options.idempotencyKey ?? defaultIdempotencyKey;
  const timeoutMs = options.timeoutMs ?? 15000;

  async function send(spec: RequestSpec): Promise<TransportResponse> {
    const headers: Record<string, string> = { accept: "application/json" };
    if (spec.body !== undefined) headers["content-type"] = "application/json";
    if (spec.accessToken) headers.authorization = `Bearer ${spec.accessToken}`;
    if (spec.deviceId) headers["x-device-id"] = spec.deviceId;
    if (spec.idempotency) headers["idempotency-key"] = nextKey();
    const request: TransportRequest = {
      method: spec.method,
      url: makeUrl(options.baseUrl, spec.path, spec.query),
      headers,
      body: spec.body === undefined ? null : JSON.stringify(spec.body),
      timeoutMs,
    };
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await transport(request, controller.signal);
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        throw new ApiError("TIMEOUT");
      }
      throw new ApiError("NETWORK");
    } finally {
      clearTimeout(timer);
    }
  }

  function failFrom(response: TransportResponse): ApiError {
    let parsed: unknown = null;
    try {
      parsed = response.bodyText.length > 0 ? JSON.parse(response.bodyText) : null;
    } catch {
      parsed = null;
    }
    const envelope = ErrorResponseSchema.safeParse(parsed);
    const retryAfterRaw = response.headers["retry-after"];
    const retryAfter = retryAfterRaw !== undefined && /^\d+$/.test(retryAfterRaw)
      ? Number.parseInt(retryAfterRaw, 10)
      : undefined;
    if (envelope.success) {
      return new ApiError(envelope.data.error, {
        status: response.status,
        details: envelope.data.details,
        requestId: envelope.data.requestId,
        retryAfterSeconds: retryAfter,
      });
    }
    return new ApiError("HTTP_ERROR", { status: response.status, retryAfterSeconds: retryAfter });
  }

  async function request<T>(schema: Parser<T>, spec: RequestSpec): Promise<T> {
    const response = await send(spec);
    if (response.status < 200 || response.status >= 300) throw failFrom(response);
    let decoded: unknown;
    try {
      decoded = response.bodyText.length > 0 ? JSON.parse(response.bodyText) : undefined;
    } catch {
      throw new ApiError("INVALID_RESPONSE", { status: response.status });
    }
    const parsed = schema.safeParse(decoded);
    if (!parsed.success) throw new ApiError("INVALID_RESPONSE", { status: response.status });
    return parsed.data;
  }

  async function requestVoid(spec: RequestSpec): Promise<void> {
    const response = await send(spec);
    if (response.status < 200 || response.status >= 300) throw failFrom(response);
  }

  return {
    getAppConfig(query: AppConfigQuery): Promise<AppConfigResponse> {
      return request(AppConfigResponseSchema, {
        method: "GET",
        path: "/v1/app/config",
        query: { versionCode: query.versionCode, platform: query.platform },
      });
    },

    getConsentRequirements(): Promise<{ items: Array<z.infer<typeof ConsentRequirementSchema>> }> {
      return request(ConsentRequirementsLenientSchema, {
        method: "GET",
        path: "/v1/consent/requirements",
      });
    },

    acceptConsent(accessToken: string, body: ConsentAcceptRequest): Promise<ConsentAcceptResponse> {
      return request(ConsentAcceptResponseSchema, {
        method: "POST",
        path: "/v1/consent/accept",
        body,
        accessToken,
        idempotency: true,
      });
    },

    listConsentRecords(accessToken: string): Promise<ConsentRecordsResponse> {
      return request(ConsentRecordsResponseSchema, {
        method: "GET",
        path: "/v1/consent/records",
        accessToken,
      });
    },

    register(body: RegisterRequest): Promise<AcceptedResponse> {
      return request(AcceptedResponseSchema, {
        method: "POST",
        path: "/v1/auth/register",
        body,
        idempotency: true,
      });
    },

    resendVerification(email: string): Promise<AcceptedResponse> {
      return request(AcceptedResponseSchema, {
        method: "POST",
        path: "/v1/auth/email/resend",
        body: { email },
        idempotency: true,
      });
    },

    verifyEmail(input: { email: string; code: string; deviceId: string }): Promise<AuthSessionResponse> {
      return request(AuthSessionResponseSchema, {
        method: "POST",
        path: "/v1/auth/email/verify",
        body: { email: input.email, code: input.code },
        deviceId: input.deviceId,
        idempotency: true,
      });
    },

    login(body: LoginRequest): Promise<AuthSessionResponse> {
      return request(AuthSessionResponseSchema, {
        method: "POST",
        path: "/v1/auth/login",
        body,
        idempotency: true,
      });
    },

    refresh(refreshToken: string, deviceId: string): Promise<AuthSessionResponse> {
      return request(AuthSessionResponseSchema, {
        method: "POST",
        path: "/v1/auth/refresh",
        body: { refreshToken },
        deviceId,
      });
    },

    logout(refreshToken: string): Promise<void> {
      return requestVoid({
        method: "POST",
        path: "/v1/auth/logout",
        body: { refreshToken },
        idempotency: true,
      });
    },

    me(accessToken: string): Promise<MeResponse> {
      return request(MeResponseSchema, { method: "GET", path: "/v1/auth/me", accessToken });
    },

    updateMe(accessToken: string, body: UpdateMeRequest): Promise<MeResponse> {
      return request(MeResponseSchema, {
        method: "PATCH",
        path: "/v1/auth/me",
        body,
        accessToken,
      });
    },

    requestPasswordReset(email: string): Promise<AcceptedResponse> {
      return request(AcceptedResponseSchema, {
        method: "POST",
        path: "/v1/auth/password-reset/request",
        body: { email },
        idempotency: true,
      });
    },

    confirmPasswordReset(token: string, newPassword: string): Promise<void> {
      return requestVoid({
        method: "POST",
        path: "/v1/auth/password-reset/confirm",
        body: { token, newPassword },
        idempotency: true,
      });
    },

    deviceManagementVerify(input: {
      email: string;
      code: string;
      deviceId: string;
    }): Promise<DeviceManagementSessionResponse> {
      return request(DeviceManagementSessionResponseSchema, {
        method: "POST",
        path: "/v1/auth/device-management/verify",
        body: { email: input.email, code: input.code },
        deviceId: input.deviceId,
      });
    },

    listDevices(accessToken: string): Promise<DeviceListResponse> {
      return request(DeviceListResponseSchema, {
        method: "GET",
        path: "/v1/devices",
        accessToken,
      });
    },

    revokeDevice(accessToken: string, deviceId: string): Promise<void> {
      return requestVoid({
        method: "DELETE",
        path: `/v1/devices/${encodeURIComponent(deviceId)}`,
        accessToken,
      });
    },

    listCourses(
      accessToken: string,
      query: { limit?: number; cursor?: string } = {},
    ): Promise<CatalogCourseListResponse> {
      return request(CatalogCourseListResponseSchema, {
        method: "GET",
        path: "/v1/courses",
        query: { limit: query.limit, cursor: query.cursor },
        accessToken,
      });
    },

    getCourse(accessToken: string, courseId: string): Promise<CatalogCourseDetail> {
      return request(CatalogCourseDetailSchema, {
        method: "GET",
        path: `/v1/courses/${encodeURIComponent(courseId)}`,
        accessToken,
      });
    },

    listEntitlements(
      accessToken: string,
      query: { limit?: number; cursor?: string } = {},
    ): Promise<EntitlementListResponse> {
      return request(EntitlementListResponseSchema, {
        method: "GET",
        path: "/v1/entitlements",
        query: { limit: query.limit, cursor: query.cursor },
        accessToken,
      });
    },

    readEntitlement(accessToken: string, courseId: string): Promise<EntitlementReadResponse> {
      return request(EntitlementReadResponseSchema, {
        method: "GET",
        path: `/v1/entitlements/${encodeURIComponent(courseId)}`,
        accessToken,
      });
    },

    listEntitlementHistory(
      accessToken: string,
      query: { limit?: number; cursor?: string } = {},
    ): Promise<EntitlementHistoryResponse> {
      return request(EntitlementHistoryResponseSchema, {
        method: "GET",
        path: "/v1/entitlements/history",
        query: { limit: query.limit, cursor: query.cursor },
        accessToken,
      });
    },

    getSubscriptionQuote(
      accessToken: string,
      courseId: string,
      planId: string,
    ): Promise<StudentSubscriptionQuote> {
      return request(StudentSubscriptionQuoteSchema, {
        method: "GET",
        path: `/v1/entitlements/${encodeURIComponent(courseId)}/subscription-quote`,
        query: { planId },
        accessToken,
      });
    },
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
export type ConsentItem = z.infer<typeof ConsentRequirementSchema>;
export type { ConsentRecord };
