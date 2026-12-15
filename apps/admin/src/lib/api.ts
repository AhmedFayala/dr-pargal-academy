import type {
  AdminLoginResponse,
  AdminMeResponse,
  AdminProfile,
  AdminSessionResponse,
  AdminStepUpResponse,
  ErrorCode,
  StepUpRequiredDetail,
  ValidationIssue,
} from "@dr-pargal/contracts";

/**
 * The admin API client (ADR-0024 §4, §5).
 *
 * - The access token is held in memory by the session bridge and never written to
 *   storage: there is no token in localStorage, sessionStorage or a cookie.
 * - A 401 `SESSION_EXPIRED` refreshes once through the HttpOnly cookie and replays
 *   the original request once; if the refresh fails the session is cleared.
 * - Every state-changing request carries `x-csrf-token` from the session and one
 *   `Idempotency-Key` per logical request (the same key on every replay, so a
 *   retry can never create a second record).
 * - A 403 `STEP_UP_REQUIRED` names the action in `details.action`; the bridge asks
 *   the operator to confirm it, and the original request is replayed exactly once
 *   with `x-step-up-token`.
 */

const CSRF_HEADER = "x-csrf-token";
const STEP_UP_HEADER = "x-step-up-token";
const IDEMPOTENCY_HEADER = "Idempotency-Key";
const MUTATING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export class ApiError extends Error {
  readonly status: number;
  readonly code: ErrorCode;
  readonly requestId: string | undefined;
  readonly validation: ValidationIssue[] | undefined;
  readonly stepUp: StepUpRequiredDetail | undefined;

  constructor(
    status: number,
    code: ErrorCode,
    options: {
      requestId?: string | undefined;
      validation?: ValidationIssue[] | undefined;
      stepUp?: StepUpRequiredDetail | undefined;
    } = {},
  ) {
    super(`admin_api_${code}`);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.requestId = options.requestId;
    this.validation = options.validation;
    this.stepUp = options.stepUp;
  }
}

export type ApiSessionBridge = {
  accessToken(): string | null;
  csrfToken(): string | null;
  setSession(session: { accessToken: string; csrfToken: string; admin?: AdminProfile | undefined }): void;
  clearSession(): void;
  /** Opens the step-up modal and resolves with a token, or null when cancelled. */
  requestStepUp(detail: StepUpRequiredDetail): Promise<string | null>;
};

type RequestOptions = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
  /** Sends the CSRF header on a read: the CSV export is a sensitive action. */
  csrf?: boolean;
  accept?: string;
};

/** A file answer (the reports CSV) rather than JSON. */
export type DownloadResult = { blob: Blob; filename: string | null };

type AttemptState = {
  idempotencyKey: string | null;
  refreshed: boolean;
  replayed: boolean;
  stepUpToken: string | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** The API always answers with `{ error, messageKey, details?, requestId? }`. */
async function toApiError(response: Response): Promise<ApiError> {
  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!isRecord(payload) || typeof payload.error !== "string") {
    return new ApiError(response.status, "INTERNAL_ERROR");
  }

  const code = payload.error as ErrorCode;
  const requestId = typeof payload.requestId === "string" ? payload.requestId : undefined;
  const details = payload.details;

  if (code === "STEP_UP_REQUIRED" && isRecord(details) && typeof details.action === "string") {
    return new ApiError(response.status, code, {
      requestId,
      stepUp: {
        action: details.action,
        ...(typeof details.targetId === "string" ? { targetId: details.targetId } : {}),
      },
    });
  }

  if (code === "VALIDATION_ERROR" && Array.isArray(details)) {
    const validation: ValidationIssue[] = [];
    for (const issue of details) {
      if (isRecord(issue) && typeof issue.path === "string" && typeof issue.code === "string") {
        validation.push({ path: issue.path, code: issue.code as ValidationIssue["code"] });
      }
    }
    return new ApiError(response.status, code, { requestId, validation });
  }

  return new ApiError(response.status, code, { requestId });
}

export class AdminApi {
  private readonly bridge: ApiSessionBridge;
  private readonly baseUrl: string;

  constructor(bridge: ApiSessionBridge, baseUrl = "/v1") {
    this.bridge = bridge;
    this.baseUrl = baseUrl;
  }

  // ------------------------------------------------------------------ transport

  async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const method = options.method ?? "GET";
    const state: AttemptState = {
      idempotencyKey: MUTATING.has(method) ? crypto.randomUUID() : null,
      refreshed: false,
      replayed: false,
      stepUpToken: null,
    };
    return this.attempt<T>(path, method, options, state, (response) => this.read<T>(response));
  }

  /**
   * A read that answers with a file: the reports CSV. It carries the CSRF token
   * because the export is a sensitive action server-side, and it takes the same
   * refresh and step-up path as every other request, so a 403 `STEP_UP_REQUIRED`
   * opens the same modal and the request is replayed once with the token.
   */
  download(path: string): Promise<DownloadResult> {
    const state: AttemptState = {
      idempotencyKey: null,
      refreshed: false,
      replayed: false,
      stepUpToken: null,
    };
    return this.attempt<DownloadResult>(
      path,
      "GET",
      { csrf: true, accept: "text/csv" },
      state,
      async (response) => {
        const blob = await response.blob();
        const disposition = response.headers.get("content-disposition");
        const match = disposition === null ? null : /filename="?([^";]+)"?/.exec(disposition);
        return { blob, filename: match === null ? null : (match[1] ?? null) };
      },
    );
  }

  private async attempt<T>(
    path: string,
    method: string,
    options: RequestOptions,
    state: AttemptState,
    parse: (response: Response) => Promise<T>,
  ): Promise<T> {
    const headers = new Headers({ accept: options.accept ?? "application/json" });
    const accessToken = this.bridge.accessToken();
    if (accessToken !== null) headers.set("authorization", `Bearer ${accessToken}`);
    if (MUTATING.has(method) || options.csrf === true) {
      const csrfToken = this.bridge.csrfToken();
      if (csrfToken !== null) headers.set(CSRF_HEADER, csrfToken);
    }
    if (MUTATING.has(method) && state.idempotencyKey !== null) {
      headers.set(IDEMPOTENCY_HEADER, state.idempotencyKey);
    }
    if (state.stepUpToken !== null) headers.set(STEP_UP_HEADER, state.stepUpToken);

    const init: RequestInit = { method, headers, credentials: "include" };
    if (options.body !== undefined) {
      headers.set("content-type", "application/json");
      init.body = JSON.stringify(options.body);
    }
    if (options.signal !== undefined) init.signal = options.signal;

    const response = await fetch(`${this.baseUrl}${path}`, init);
    if (response.ok) return parse(response);

    const error = await toApiError(response);

    if (error.status === 401 && error.code === "SESSION_EXPIRED" && !state.refreshed) {
      const refreshed = await this.refresh();
      if (!refreshed) {
        this.bridge.clearSession();
        throw error;
      }
      return this.attempt<T>(path, method, options, { ...state, refreshed: true }, parse);
    }

    if (error.code === "STEP_UP_REQUIRED" && error.stepUp !== undefined && !state.replayed) {
      const stepUpToken = await this.bridge.requestStepUp(error.stepUp);
      if (stepUpToken !== null) {
        return this.attempt<T>(
          path,
          method,
          options,
          { ...state, replayed: true, stepUpToken },
          parse,
        );
      }
    }

    throw error;
  }

  private async read<T>(response: Response): Promise<T> {
    if (response.status === 204) return undefined as T;
    return (await response.json()) as T;
  }

  // ----------------------------------------------------------------------- auth

  /** Rotates the cookie session and publishes a fresh in-memory access token. */
  async refresh(): Promise<boolean> {
    const response = await fetch(`${this.baseUrl}/admin/auth/refresh`, {
      method: "POST",
      headers: { accept: "application/json" },
      credentials: "include",
    });
    if (!response.ok) return false;
    const session = (await response.json()) as AdminSessionResponse;
    this.bridge.setSession({
      accessToken: session.accessToken,
      csrfToken: session.csrfToken,
      admin: session.admin,
    });
    return true;
  }

  /** Step one: email and password, answering with a short-lived challenge. */
  login(email: string, password: string): Promise<AdminLoginResponse> {
    return this.request<AdminLoginResponse>("/admin/auth/login", {
      method: "POST",
      body: { email, password },
    });
  }

  /** Step two: the six-digit code, which establishes the session. */
  async confirm(challenge: string, code: string): Promise<AdminSessionResponse> {
    const session = await this.request<AdminSessionResponse>("/admin/auth/confirm", {
      method: "POST",
      body: { challenge, code },
    });
    this.bridge.setSession({
      accessToken: session.accessToken,
      csrfToken: session.csrfToken,
      admin: session.admin,
    });
    return session;
  }

  me(): Promise<AdminMeResponse> {
    return this.request<AdminMeResponse>("/admin/auth/me");
  }

  /** Confirms one sensitive action from the phone; the token is single use. */
  stepUp(action: string, code: string): Promise<AdminStepUpResponse> {
    return this.request<AdminStepUpResponse>("/admin/auth/step-up", {
      method: "POST",
      body: { action, code },
    });
  }

  async logout(): Promise<void> {
    await this.request<void>("/admin/auth/logout", { method: "POST" });
  }

  // ------------------------------------------------------------------- sections
  // The typed section endpoints live in `sections.ts`; `get` and `mutate` are the
  // two transport calls they are built from.

  get<T>(path: string, signal?: AbortSignal): Promise<T> {
    return this.request<T>(path, signal === undefined ? {} : { signal });
  }

  mutate<T>(path: string, method: "POST" | "PATCH" | "DELETE", body?: unknown): Promise<T> {
    return this.request<T>(path, body === undefined ? { method } : { method, body });
  }
}
