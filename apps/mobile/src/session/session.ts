import type { AuthSessionResponse, UserProfile } from "@dr-pargal/contracts";
import { ApiError, type ApiClient } from "../api/client";

export const SESSION_KEY = "dpa.session.v1";
const REFRESH_SKEW_MS = 30_000;

export type SessionApi = Pick<ApiClient, "login" | "verifyEmail" | "refresh" | "logout">;

export type SessionStore = {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
};

export type StoredSession = {
  refreshToken: string;
  user: UserProfile;
  deviceId: string;
};

export type SessionSnapshot =
  | { status: "signed_out" }
  | {
      status: "signed_in";
      user: UserProfile;
      accessExpiresAt: number;
      needsReconnect: boolean;
    }
  | { status: "reconnect"; user: UserProfile }
  | { status: "expired" };

export class SessionError extends Error {
  readonly code: "SESSION_EXPIRED" | "SESSION_RECONNECT";
  constructor(code: "SESSION_EXPIRED" | "SESSION_RECONNECT") {
    super(code);
    this.name = "SessionError";
    this.code = code;
  }
}

export type SessionDeps = {
  api: SessionApi;
  kv: SessionStore;
  deviceId: string;
  appVersion: string;
  locale: () => "ar" | "en";
  now?: () => number;
  onChange?: (snapshot: SessionSnapshot) => void;
};

export type RefreshResult = "ok" | "expired" | "reconnect";

function parseStored(raw: string | null): StoredSession | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return null;
    const record = parsed as Record<string, unknown>;
    if (typeof record.refreshToken !== "string" || record.refreshToken.length === 0) return null;
    if (typeof record.deviceId !== "string") return null;
    const user = record.user as Partial<UserProfile> | null;
    if (!user || typeof user.id !== "string" || typeof user.email !== "string") return null;
    if (user.locale !== "ar" && user.locale !== "en") return null;
    return {
      refreshToken: record.refreshToken,
      deviceId: record.deviceId,
      user: user as UserProfile,
    };
  } catch {
    return null;
  }
}

export function createSessionManager(deps: SessionDeps) {
  const now = deps.now ?? (() => Date.now());
  let snapshot: SessionSnapshot = { status: "signed_out" };
  let accessToken: string | null = null;
  let accessExpiresAt = 0;
  let refreshToken: string | null = null;
  let user: UserProfile | null = null;
  let refreshBlocked = false;
  let inflight: Promise<RefreshResult> | null = null;
  let inflightId: object | null = null;
  // Identity generation: any sign-in, account switch, sign-out, restore or
  // expiry moves it forward. An in-flight refresh that started in an older
  // generation may neither adopt its session nor expire the current one.
  let generation = 0;
  const bumpGeneration = (): number => {
    generation += 1;
    return generation;
  };

  const emit = (): void => {
    deps.onChange?.(snapshot);
  };

  const persist = async (stored: StoredSession): Promise<void> => {
    await deps.kv.set(SESSION_KEY, JSON.stringify(stored));
  };

  const clearStored = async (): Promise<void> => {
    await deps.kv.remove(SESSION_KEY);
  };

  const expire = async (): Promise<void> => {
    bumpGeneration();
    inflight = null;
    inflightId = null;
    accessToken = null;
    accessExpiresAt = 0;
    refreshToken = null;
    user = null;
    refreshBlocked = false;
    await clearStored();
    snapshot = { status: "expired" };
    emit();
  };

  const adopt = async (
    session: AuthSessionResponse,
    ticket: number = generation,
  ): Promise<boolean> => {
    if (ticket !== generation) return false;
    const stored: StoredSession = {
      refreshToken: session.tokens.refreshToken,
      user: session.user,
      deviceId: deps.deviceId,
    };
    // Persist the new refresh token before exposing the session in memory, but
    // never let a transition that happened while storage was writing resurrect
    // an old identity.
    await persist(stored);
    if (ticket !== generation) return false;
    refreshToken = stored.refreshToken;
    user = stored.user;
    accessToken = session.tokens.accessToken;
    accessExpiresAt = now() + session.tokens.expiresIn * 1000;
    refreshBlocked = false;
    snapshot = {
      status: "signed_in",
      user: stored.user,
      accessExpiresAt,
      needsReconnect: false,
    };
    emit();
    return true;
  };

  const refreshNow = (manual = false): Promise<RefreshResult> => {
    if (inflight) return inflight;
    if (refreshBlocked && !manual) return Promise.resolve("reconnect");
    if (refreshToken === null) return Promise.resolve("expired");
    const presented = refreshToken;
    const ticket = generation;
    const runId = {};
    const run = (async (): Promise<RefreshResult> => {
      try {
        const session = await deps.api.refresh(presented, deps.deviceId);
        if (ticket !== generation) return "expired";
        const adopted = await adopt(session, ticket);
        return adopted ? "ok" : "expired";
      } catch (error) {
        if (ticket !== generation) return "expired";
        if (error instanceof ApiError) {
          const fatal =
            error.code === "INVALID_REFRESH_TOKEN" ||
            error.code === "UNAUTHORIZED" ||
            error.code === "FORBIDDEN" ||
            error.status === 401;
          if (fatal) {
            await expire();
            return "expired";
          }
          refreshBlocked = true;
          if (user !== null) {
            snapshot = { status: "reconnect", user };
            emit();
          }
          return "reconnect";
        }
        refreshBlocked = true;
        if (user !== null) {
          snapshot = { status: "reconnect", user };
          emit();
        }
        return "reconnect";
      } finally {
        if (inflightId === runId) {
          inflight = null;
          inflightId = null;
        }
      }
    })();
    inflight = run;
    inflightId = runId;
    return run;
  };

  const ensureAccess = async (): Promise<string> => {
    if (snapshot.status === "reconnect") throw new SessionError("SESSION_RECONNECT");
    if (snapshot.status !== "signed_in" || accessToken === null) {
      throw new SessionError("SESSION_EXPIRED");
    }
    if (accessExpiresAt - now() <= REFRESH_SKEW_MS) {
      const result = await refreshNow();
      if (result === "expired") throw new SessionError("SESSION_EXPIRED");
      if (result === "reconnect") throw new SessionError("SESSION_RECONNECT");
    }
    if (accessToken === null) throw new SessionError("SESSION_EXPIRED");
    return accessToken;
  };

  return {
    getState(): SessionSnapshot {
      return snapshot;
    },

    getDeviceId(): string {
      return deps.deviceId;
    },

    async signIn(email: string, password: string): Promise<UserProfile> {
      const ticket = bumpGeneration();
      const session = await deps.api.login({
        email,
        password,
        device: {
          deviceId: deps.deviceId,
          platform: "android",
          appVersion: deps.appVersion,
          locale: deps.locale(),
        },
      });
      if (ticket !== generation) throw new SessionError("SESSION_EXPIRED");
      const adopted = await adopt(session, ticket);
      if (!adopted) throw new SessionError("SESSION_EXPIRED");
      return session.user;
    },

    async verifyEmail(email: string, code: string): Promise<UserProfile> {
      const ticket = bumpGeneration();
      const session = await deps.api.verifyEmail({ email, code, deviceId: deps.deviceId });
      if (ticket !== generation) throw new SessionError("SESSION_EXPIRED");
      const adopted = await adopt(session, ticket);
      if (!adopted) throw new SessionError("SESSION_EXPIRED");
      return session.user;
    },

    async request<T>(fn: (token: string) => Promise<T>): Promise<T> {
      const token = await ensureAccess();
      try {
        return await fn(token);
      } catch (error) {
        if (!(error instanceof ApiError) || error.code !== "UNAUTHORIZED") throw error;
        const result = await refreshNow();
        if (result === "expired") throw new SessionError("SESSION_EXPIRED");
        if (result === "reconnect") throw new SessionError("SESSION_RECONNECT");
        if (accessToken === null) throw new SessionError("SESSION_EXPIRED");
        try {
          return await fn(accessToken);
        } catch (retryError) {
          if (retryError instanceof ApiError && retryError.code === "UNAUTHORIZED") {
            await expire();
            throw new SessionError("SESSION_EXPIRED");
          }
          throw retryError;
        }
      }
    },

    async restore(): Promise<"signed_in" | "signed_out" | "expired" | "reconnect"> {
      bumpGeneration();
      inflight = null;
      inflightId = null;
      const stored = parseStored(await deps.kv.get(SESSION_KEY));
      if (stored === null) {
        snapshot = { status: "signed_out" };
        emit();
        return "signed_out";
      }
      if (stored.deviceId !== deps.deviceId) {
        // The refresh token is bound to another device id; this device must sign in.
        await clearStored();
        snapshot = { status: "signed_out" };
        emit();
        return "signed_out";
      }
      refreshToken = stored.refreshToken;
      user = stored.user;
      refreshBlocked = false;
      const result = await refreshNow();
      if (result === "ok") return "signed_in";
      if (result === "expired") return "expired";
      return "reconnect";
    },

    retry(): Promise<RefreshResult> {
      return refreshNow(true);
    },

    async signOut(): Promise<{ serverLogoutFailed: boolean }> {
      // Invalidate every in-flight refresh before the server call can yield so a
      // late response can neither adopt this session nor expire a newer one.
      bumpGeneration();
      inflight = null;
      inflightId = null;
      const token = refreshToken;
      let serverLogoutFailed = false;
      if (token !== null) {
        try {
          await deps.api.logout(token);
        } catch {
          serverLogoutFailed = true;
        }
      }
      accessToken = null;
      accessExpiresAt = 0;
      refreshToken = null;
      user = null;
      refreshBlocked = false;
      await clearStored();
      snapshot = { status: "signed_out" };
      emit();
      return { serverLogoutFailed };
    },

    async updateStoredUser(next: UserProfile): Promise<void> {
      if (refreshToken === null) return;
      const ticket = generation;
      await persist({ refreshToken, user: next, deviceId: deps.deviceId });
      if (ticket !== generation) return;
      user = next;
      if (snapshot.status === "signed_in") {
        snapshot = { ...snapshot, user: next };
        emit();
      } else if (snapshot.status === "reconnect") {
        snapshot = { status: "reconnect", user: next };
        emit();
      }
    },
  };
}

export type SessionManager = ReturnType<typeof createSessionManager>;
