import { describe, expect, test } from "vitest";
import type { AuthSessionResponse, UserProfile } from "@dr-pargal/contracts";
import { ApiError, type ApiClient } from "../api/client";
import {
  SESSION_KEY,
  SessionError,
  createSessionManager,
  type SessionApi,
  type SessionStore,
} from "./session";

const user: UserProfile = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "student@demo.invalid",
  name: "Student",
  locale: "ar",
  emailVerified: true,
  createdAt: "2026-12-19T10:00:00.000Z",
};

function sessionWith(access: string, refresh: string, account: UserProfile = user): AuthSessionResponse {
  return {
    user: account,
    tokens: {
      accessToken: access,
      refreshToken: refresh,
      tokenType: "Bearer",
      expiresIn: 900,
      refreshExpiresIn: 2592000,
    },
  };
}

const userB: UserProfile = {
  ...user,
  id: "22222222-2222-4222-8222-222222222222",
  email: "second@demo.invalid",
  name: "Second Student",
};

type Deferred<T> = { promise: Promise<T>; resolve: (value: T) => void; reject: (error: unknown) => void };

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function memoryStore(): SessionStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    get: async (key) => data.get(key) ?? null,
    set: async (key, value) => {
      data.set(key, value);
    },
    remove: async (key) => {
      data.delete(key);
    },
  };
}

function harness(options: {
  login?: SessionApi["login"];
  verifyEmail?: SessionApi["verifyEmail"];
  refresh?: SessionApi["refresh"];
  logout?: SessionApi["logout"];
  store?: ReturnType<typeof memoryStore>;
  deviceId?: string;
} = {}) {
  const store = options.store ?? memoryStore();
  let clock = 1_000_000;
  const calls: string[] = [];
  const api: SessionApi = {
    login: options.login ?? (async () => sessionWith("access-1", "refresh-1")),
    verifyEmail: options.verifyEmail ?? (async () => sessionWith("access-v", "refresh-v")),
    refresh: options.refresh ?? (async () => sessionWith("access-2", "refresh-2")),
    logout: options.logout ?? (async () => undefined),
  };
  const wrapped = {
    login: (body: Parameters<ApiClient["login"]>[0]) => {
      calls.push("login");
      return api.login(body);
    },
    verifyEmail: (input: Parameters<ApiClient["verifyEmail"]>[0]) => {
      calls.push("verifyEmail");
      return api.verifyEmail(input);
    },
    refresh: (token: string, deviceId: string) => {
      calls.push(`refresh:${token}:${deviceId}`);
      return api.refresh(token, deviceId);
    },
    logout: (token: string) => {
      calls.push("logout");
      return api.logout(token);
    },
  };
  const manager = createSessionManager({
    api: wrapped,
    kv: store,
    deviceId: options.deviceId ?? "device-1",
    appVersion: "1.0.0",
    locale: () => "ar",
    now: () => clock,
  });
  return {
    manager,
    store,
    calls,
    advance: (ms: number) => {
      clock += ms;
    },
    snapshot: () => manager.getState(),
  };
}

describe("session manager", () => {
  test("sign in sends device truth, keeps access in memory only, persists refresh in the store", async () => {
    const seen: unknown[] = [];
    const h = harness({
      login: async (body) => {
        seen.push(body);
        return sessionWith("access-1", "refresh-1");
      },
    });
    await h.manager.signIn("student@demo.invalid", "correct horse battery");
    expect(seen[0]).toEqual({
      email: "student@demo.invalid",
      password: "correct horse battery",
      device: { deviceId: "device-1", platform: "android", appVersion: "1.0.0", locale: "ar" },
    });
    expect(h.snapshot()).toMatchObject({ status: "signed_in", user: { id: user.id } });
    const stored = JSON.parse(h.store.data.get(SESSION_KEY) ?? "{}");
    expect(stored).toEqual({ refreshToken: "refresh-1", user, deviceId: "device-1" });
    expect(JSON.stringify(stored)).not.toContain("access-1");
  });

  test("a request uses the access token and a 401 triggers one rotating refresh before retry", async () => {
    const h = harness();
    await h.manager.signIn("student@demo.invalid", "correct horse battery");
    const tokens: string[] = [];
    let first = true;
    const result = await h.manager.request(async (token) => {
      tokens.push(token);
      if (first) {
        first = false;
        throw new ApiError("UNAUTHORIZED", { status: 401 });
      }
      // the rotated refresh token is already persisted when the retried call runs
      expect(JSON.parse(h.store.data.get(SESSION_KEY) ?? "{}").refreshToken).toBe("refresh-2");
      return token;
    });
    expect(result).toBe("access-2");
    expect(tokens).toEqual(["access-1", "access-2"]);
    expect(h.calls.filter((c) => c.startsWith("refresh"))).toEqual([
      "refresh:refresh-1:device-1",
    ]);
  });

  test("concurrent requests share one refresh", async () => {
    let refreshes = 0;
    const h = harness({
      refresh: async () => {
        refreshes += 1;
        await Promise.resolve();
        return sessionWith("access-2", "refresh-2");
      },
    });
    await h.manager.signIn("student@demo.invalid", "correct horse battery");
    h.advance(900_000 + 1);
    const [a, b] = await Promise.all([
      h.manager.request(async (token) => token),
      h.manager.request(async (token) => token),
    ]);
    expect(refreshes).toBe(1);
    expect(a).toBe("access-2");
    expect(b).toBe("access-2");
  });

  test("a rejected refresh expires the session and clears storage", async () => {
    const h = harness({
      refresh: async () => {
        throw new ApiError("INVALID_REFRESH_TOKEN", { status: 401 });
      },
    });
    await h.manager.signIn("student@demo.invalid", "correct horse battery");
    h.advance(900_000 + 1);
    await expect(h.manager.request(async () => "never")).rejects.toMatchObject({
      name: "SessionError",
      code: "SESSION_EXPIRED",
    });
    expect(h.snapshot().status).toBe("expired");
    expect(h.store.data.has(SESSION_KEY)).toBe(false);
  });

  test("an ambiguous refresh failure blocks automatic retry until an explicit retry", async () => {
    let refreshes = 0;
    let mode: "fail" | "ok" = "fail";
    const h = harness({
      refresh: async (_token, _deviceId) => {
        refreshes += 1;
        if (mode === "fail") throw new ApiError("TIMEOUT");
        return sessionWith("access-3", "refresh-3");
      },
    });
    await h.manager.signIn("student@demo.invalid", "correct horse battery");
    h.advance(900_000 + 1);
    await expect(h.manager.request(async () => "never")).rejects.toMatchObject({
      code: "SESSION_RECONNECT",
    });
    expect(h.snapshot().status).toBe("reconnect");
    expect(h.store.data.has(SESSION_KEY)).toBe(true);
    // automatic calls do not resubmit the old refresh token
    await expect(h.manager.request(async () => "never")).rejects.toMatchObject({
      code: "SESSION_RECONNECT",
    });
    expect(refreshes).toBe(1);
    // an explicit retry is allowed; success restores the session
    mode = "ok";
    expect(await h.manager.retry()).toBe("ok");
    expect(refreshes).toBe(2);
    expect(h.snapshot().status).toBe("signed_in");
    await expect(h.manager.request(async (token) => token)).resolves.toBe("access-3");
  });

  test("restore refreshes a stored session, and ignores a session bound to another device", async () => {
    const store = memoryStore();
    const h = harness({ store });
    await h.manager.signIn("student@demo.invalid", "correct horse battery");
    const restored = harness({ store });
    expect(await restored.manager.restore()).toBe("signed_in");
    expect(restored.calls[0]).toBe("refresh:refresh-1:device-1");
    expect(restored.snapshot().status).toBe("signed_in");

    // a stored session bound to another device is discarded without a network call
    const mismatchHarness = harness({ store, deviceId: "device-2" });
    expect(await mismatchHarness.manager.restore()).toBe("signed_out");
    expect(mismatchHarness.calls).toEqual([]);
    expect(store.data.has(SESSION_KEY)).toBe(false);
  });

  test("restore without a stored session is signed out", async () => {
    const h = harness();
    expect(await h.manager.restore()).toBe("signed_out");
    expect(h.snapshot().status).toBe("signed_out");
  });

  test("sign out calls logout best effort and always clears local state", async () => {
    const h = harness({
      logout: async () => {
        throw new ApiError("NETWORK");
      },
    });
    await h.manager.signIn("student@demo.invalid", "correct horse battery");
    const result = await h.manager.signOut();
    expect(result).toEqual({ serverLogoutFailed: true });
    expect(h.snapshot().status).toBe("signed_out");
    expect(h.store.data.has(SESSION_KEY)).toBe(false);
    expect(h.calls).toContain("logout");
  });

  test("verification adopts the session and profile updates persist", async () => {
    const h = harness();
    await h.manager.verifyEmail("student@demo.invalid", "123456");
    expect(h.calls).toContain("verifyEmail");
    const updated = { ...user, name: "New Name", locale: "en" as const };
    await h.manager.updateStoredUser(updated);
    expect(h.snapshot()).toMatchObject({ status: "signed_in", user: { name: "New Name" } });
    expect(JSON.parse(h.store.data.get(SESSION_KEY) ?? "{}").user.name).toBe("New Name");
  });

  test("SessionError is a typed class with a code", () => {
    const error = new SessionError("SESSION_RECONNECT");
    expect(error).toBeInstanceOf(Error);
    expect(error.code).toBe("SESSION_RECONNECT");
  });

  test("sign-out during an in-flight refresh is not undone by the late response", async () => {
    const gate = deferred<AuthSessionResponse>();
    const h = harness({
      login: async () => sessionWith("access-1", "refresh-1"),
      refresh: async () => gate.promise,
    });
    await h.manager.signIn("student@demo.invalid", "long-secure-pass-2026");
    h.advance(900_000 + 1);
    const pending = h.manager.request(async (token) => token);
    await Promise.resolve();
    await h.manager.signOut();
    expect(h.snapshot().status).toBe("signed_out");
    expect(h.store.data.has(SESSION_KEY)).toBe(false);
    gate.resolve(sessionWith("access-stale", "refresh-stale"));
    await expect(pending).rejects.toMatchObject({ code: "SESSION_EXPIRED" });
    expect(h.snapshot().status).toBe("signed_out");
    expect(h.store.data.has(SESSION_KEY)).toBe(false);
  });

  test("an in-flight refresh from a previous account cannot overwrite a new account", async () => {
    const gate = deferred<AuthSessionResponse>();
    let logins = 0;
    const h = harness({
      login: async () => {
        logins += 1;
        return logins === 1
          ? sessionWith("access-a", "refresh-a", user)
          : sessionWith("access-b", "refresh-b", userB);
      },
      refresh: async () => gate.promise,
    });
    await h.manager.signIn(user.email, "long-secure-pass-2026");
    h.advance(900_000 + 1);
    const pending = h.manager.request(async (token) => token);
    await Promise.resolve();
    await h.manager.signOut();
    await h.manager.signIn(userB.email, "long-secure-pass-2026");
    expect(h.snapshot()).toMatchObject({ status: "signed_in", user: { id: userB.id } });
    gate.resolve(sessionWith("access-a-stale", "refresh-a-stale", user));
    await expect(pending).rejects.toMatchObject({ code: "SESSION_EXPIRED" });
    expect(h.snapshot()).toMatchObject({ status: "signed_in", user: { id: userB.id } });
    expect(JSON.parse(h.store.data.get(SESSION_KEY) ?? "{}")).toMatchObject({
      refreshToken: "refresh-b",
      user: { id: userB.id },
    });
  });

  test("a stale fatal refresh failure does not expire the newer session", async () => {
    const gate = deferred<AuthSessionResponse>();
    let logins = 0;
    const h = harness({
      login: async () => {
        logins += 1;
        return logins === 1
          ? sessionWith("access-a", "refresh-a", user)
          : sessionWith("access-b", "refresh-b", userB);
      },
      refresh: async () => gate.promise,
    });
    await h.manager.signIn(user.email, "long-secure-pass-2026");
    h.advance(900_000 + 1);
    const pending = h.manager.request(async (token) => token);
    await Promise.resolve();
    await h.manager.signOut();
    await h.manager.signIn(userB.email, "long-secure-pass-2026");
    gate.reject(new ApiError("INVALID_REFRESH_TOKEN", { status: 401 }));
    await expect(pending).rejects.toMatchObject({ code: "SESSION_EXPIRED" });
    expect(h.snapshot()).toMatchObject({ status: "signed_in", user: { id: userB.id } });
    expect(JSON.parse(h.store.data.get(SESSION_KEY) ?? "{}").refreshToken).toBe("refresh-b");
  });

  test("a sign-in persist in flight during sign-out cannot resurrect the stored session", async () => {
    const base = memoryStore();
    const gate = deferred<void>();
    const writeStarted = deferred<void>();
    let holdFirstSet = true;
    const store: ReturnType<typeof memoryStore> = {
      data: base.data,
      get: base.get,
      remove: base.remove,
      async set(key, value) {
        if (key === SESSION_KEY && holdFirstSet) {
          holdFirstSet = false;
          writeStarted.resolve(undefined);
          await gate.promise;
        }
        await base.set(key, value);
      },
    };
    const h = harness({ store });
    const signInPromise = h.manager.signIn(user.email, "long-secure-pass-2026");
    await writeStarted.promise;
    const signOutPromise = h.manager.signOut();
    await Promise.resolve();
    gate.resolve(undefined);
    await expect(signInPromise).rejects.toMatchObject({ code: "SESSION_EXPIRED" });
    await signOutPromise;
    expect(base.data.has(SESSION_KEY)).toBe(false);
    const restored = harness({ store });
    expect(await restored.manager.restore()).toBe("signed_out");
  });

  test("a persist from the previous account cannot overwrite a new account in the store", async () => {
    const base = memoryStore();
    const gate = deferred<void>();
    const writeStarted = deferred<void>();
    let holdAWrite = false;
    const store: ReturnType<typeof memoryStore> = {
      data: base.data,
      get: base.get,
      remove: base.remove,
      async set(key, value) {
        if (key === SESSION_KEY && holdAWrite && value.includes("\"refresh-a\"")) {
          holdAWrite = false;
          writeStarted.resolve(undefined);
          await gate.promise;
        }
        await base.set(key, value);
      },
    };
    let logins = 0;
    const h = harness({
      store,
      login: async () => {
        logins += 1;
        return logins === 1
          ? sessionWith("access-a", "refresh-a", user)
          : sessionWith("access-b", "refresh-b", userB);
      },
    });
    await h.manager.signIn(user.email, "long-secure-pass-2026");
    holdAWrite = true;
    const updatePromise = h.manager.updateStoredUser({ ...user, name: "Updated A" });
    await writeStarted.promise;
    const signInB = h.manager.signIn(userB.email, "long-secure-pass-2026");
    await Promise.resolve();
    gate.resolve(undefined);
    await updatePromise;
    await signInB;
    expect(h.snapshot()).toMatchObject({ status: "signed_in", user: { id: userB.id } });
    expect(JSON.parse(base.data.get(SESSION_KEY) ?? "{}")).toMatchObject({
      refreshToken: "refresh-b",
      user: { id: userB.id },
    });
    const restored = harness({
      store,
      refresh: async () => sessionWith("access-b2", "refresh-b2", userB),
    });
    expect(await restored.manager.restore()).toBe("signed_in");
    expect(restored.snapshot()).toMatchObject({ status: "signed_in", user: { id: userB.id } });
  });

  test("a request that fails after an account switch is not retried under the new account", async () => {
    let logins = 0;
    const h = harness({
      login: async () => {
        logins += 1;
        return logins === 1
          ? sessionWith("access-a", "refresh-a", user)
          : sessionWith("access-b", "refresh-b", userB);
      },
      refresh: async () => sessionWith("access-b2", "refresh-b2", userB),
    });
    await h.manager.signIn(user.email, "long-secure-pass-2026");
    const callStarted = deferred<void>();
    const release = deferred<void>();
    const tokens: string[] = [];
    const pending = h.manager.request(async (token) => {
      tokens.push(token);
      if (tokens.length === 1) {
        callStarted.resolve(undefined);
        await release.promise;
        throw new ApiError("UNAUTHORIZED", { status: 401 });
      }
      return token;
    });
    await callStarted.promise;
    await h.manager.signOut();
    await h.manager.signIn(userB.email, "long-secure-pass-2026");
    release.resolve(undefined);
    await expect(pending).rejects.toMatchObject({ code: "SESSION_EXPIRED" });
    expect(tokens).toEqual(["access-a"]);
    expect(h.calls.some((call) => call.startsWith("refresh"))).toBe(false);
    expect(h.snapshot()).toMatchObject({ status: "signed_in", user: { id: userB.id } });
    expect(JSON.parse(h.store.data.get(SESSION_KEY) ?? "{}").refreshToken).toBe("refresh-b");
  });
});
