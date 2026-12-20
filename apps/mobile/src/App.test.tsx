// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from "vitest";
import type { ReactNode } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ConsentHistoryItem, UserProfile } from "@dr-pargal/contracts";
import { ApiError } from "./api/client";
import type { ConsentRequirementItem } from "./auth/consent";
import { SessionError, type SessionSnapshot } from "./session/session";

const mocks = vi.hoisted(() => ({

  loadAsync: vi.fn(),
  createRuntime: vi.fn(),
  hideAsync: vi.fn(() => Promise.resolve(true)),
}));

const localeControl = vi.hoisted(() => ({ value: "ar" as "ar" | "en" }));
const kvControl = vi.hoisted(() => ({
  prefs: JSON.stringify({ locale: "en", mode: "light" }) as string | null,
  v2: null as string | null,
  pendingV2: null as Promise<string | null> | null,
}));
vi.mock("./design/device-locale", () => ({
  deviceLocaleFromSystem: () => localeControl.value,
}));
vi.mock("expo-status-bar", () => ({
  StatusBar: ({ style }: { style?: string }) => (
    <div data-testid="status-bar" data-style={style ?? ""} />
  ),
}));

vi.mock("expo-font", () => ({ loadAsync: mocks.loadAsync }));
vi.mock("@expo-google-fonts/ibm-plex-sans-arabic", () => ({
  IBMPlexSansArabic_400Regular: "ar400",
  IBMPlexSansArabic_500Medium: "ar500",
  IBMPlexSansArabic_600SemiBold: "ar600",
  IBMPlexSansArabic_700Bold: "ar700",
}));
vi.mock("@expo-google-fonts/inter", () => ({
  Inter_400Regular: "en400",
  Inter_500Medium: "en500",
  Inter_600SemiBold: "en600",
  Inter_700Bold: "en700",
}));
vi.mock("expo-splash-screen", () => ({
  preventAutoHideAsync: () => Promise.resolve(true),
  hideAsync: mocks.hideAsync,
}));
vi.mock("expo-clipboard", () => ({ getStringAsync: () => Promise.resolve("") }));
vi.mock("react-native-safe-area-context", () => ({
  SafeAreaProvider: ({ children }: { children: ReactNode }) => children,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
vi.mock("./runtime/native", () => ({
  createRuntime: mocks.createRuntime,
  kv: {
    get: async (key: string) => {
      if (key === "dpa.prefs.v2") {
        return kvControl.pendingV2 !== null ? kvControl.pendingV2 : kvControl.v2;
      }
      return key === "dpa.prefs.v1" ? kvControl.prefs : null;
    },
    set: async () => undefined,
    remove: async () => undefined,
  },
}));

import { App } from "./App";

afterEach(() => {
  cleanup();
  mocks.loadAsync.mockReset();
  mocks.createRuntime.mockReset();
  mocks.hideAsync.mockClear();
  localeControl.value = "ar";
  kvControl.prefs = JSON.stringify({ locale: "en", mode: "light" });
  kvControl.v2 = null;
  kvControl.pendingV2 = null;
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
});

const userA: UserProfile = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "student@demo.invalid",
  name: "Student",
  locale: "en",
  emailVerified: true,
  createdAt: "2026-12-19T10:00:00.000Z",
};

const requirement: ConsentRequirementItem = {
  type: "terms_privacy",
  textVersion: "2026-12-20-v1",
  textSha256: "d".repeat(64),
  effectiveAt: "2026-12-20T00:00:00.000Z",
};

const readyConfig = {
  platform: "android",
  serverTime: "2026-12-20T12:00:00.000Z",
  versionGate: {
    minVersionCode: 1,
    latestVersionCode: 1,
    latestVersionName: "1.0.0",
    essential: false,
    apkUrl: "https://get.ahmedsaleh.pro/app-1.apk",
    sha256: "a".repeat(64),
    releaseNotesUrl: null,
    updateRequired: false,
    updateAvailable: false,
  },
  maintenance: false,
  message: null,
  features: { minorsEnabled: false },
  consent: null,
};

type Deferred<T> = { promise: Promise<T>; resolve: (value: T) => void };

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

type RuntimeOptions = {
  restored?: "signed_in" | "signed_out" | "expired" | "reconnect";
  requirements?: () => Promise<{ items: ConsentRequirementItem[] }>;
  listConsentRecords?: () => Promise<{ items: ConsentHistoryItem[] }>;
  storedPrefs?: string | null;
  getAppConfig?: () => Promise<typeof readyConfig>;
};

function installRuntime(options: RuntimeOptions = {}) {
  let onChange: ((snapshot: SessionSnapshot) => void) | null = null;
  let state: SessionSnapshot = { status: "signed_out" };
  const emit = (): void => {
    onChange?.(state);
  };
  const kv = {
    get: async (key: string) =>
      key === "dpa.prefs.v1"
        ? (options.storedPrefs === undefined
            ? JSON.stringify({ locale: "en", mode: "light" })
            : options.storedPrefs)
        : null,
    set: async () => undefined,
    remove: async () => undefined,
  };
  const api = {
    getAppConfig: options.getAppConfig ?? (async () => readyConfig),
    getConsentRequirements: options.requirements ?? (async () => ({ items: [] })),
    listConsentRecords: options.listConsentRecords ?? (async () => ({ items: [] })),
    listCourses: async () => ({ items: [], nextCursor: null }),
    listEntitlements: async () => ({ items: [], nextCursor: null }),
    listDevices: async () => ({ devices: [], maxDevices: 3 }),
    updateMe: async () => ({ user: userA }),
  };
  const session = {
    getState: () => state,
    request: async <T,>(fn: (token: string) => Promise<T>): Promise<T> => fn("token"),
    restore: async (): Promise<"signed_in" | "signed_out" | "expired" | "reconnect"> => {
      const result = options.restored ?? "signed_out";
      if (result === "signed_in") {
        state = {
          status: "signed_in",
          user: userA,
          accessExpiresAt: Date.now(),
          needsReconnect: false,
        };
      } else if (result === "reconnect") {
        state = { status: "reconnect", user: userA };
      } else {
        state = { status: result === "expired" ? "expired" : "signed_out" };
      }
      emit();
      return result;
    },
    signIn: async () => {
      state = {
        status: "signed_in",
        user: userA,
        accessExpiresAt: Date.now(),
        needsReconnect: false,
      };
      emit();
      return userA;
    },
    verifyEmail: async () => userA,
    signOut: async () => {
      state = { status: "signed_out" };
      emit();
      return { serverLogoutFailed: false };
    },
    updateStoredUser: async () => undefined,
    retry: async () => "ok",
  };
  mocks.createRuntime.mockImplementation(
    async (_locale: () => "ar" | "en", change?: (snapshot: SessionSnapshot) => void) => {
      onChange = change ?? null;
      return {
        api,
        session,
        device: {
          deviceId: "11111111-1111-4111-8111-111111111111",
          source: "android_id",
          stableAcrossReinstall: true,
        },
        appVersion: "1.0.0",
        versionCode: 1,
        kv,
      };
    },
  );
  return { api, session };
}

function setVisibility(value: "visible" | "hidden"): void {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => value });
  document.dispatchEvent(new Event("visibilitychange"));
}

describe("boot failure surfaces", () => {
  test("a fresh install follows the English phone language", async () => {
    mocks.loadAsync.mockResolvedValue(undefined);
    localeControl.value = "en";
    kvControl.prefs = null;
    installRuntime({ restored: "signed_out" });
    render(<App />);
    await waitFor(() => expect(screen.getByText("Welcome")).toBeTruthy());
    expect(screen.queryByText("مرحبًا بك")).toBeNull();
  });

  test("a font load error lands on the truthful retry screen, hides the splash and Retry reloads fonts", async () => {
    mocks.loadAsync
      .mockRejectedValueOnce(new Error("font load failed"))
      .mockResolvedValueOnce(undefined);
    installRuntime({ restored: "signed_out" });
    render(<App />);
    await waitFor(() => expect(screen.getByText("Couldn’t start the app")).toBeTruthy());
    expect(screen.getByTestId("boot-error-retry")).toBeTruthy();
    await waitFor(() => expect(mocks.hideAsync).toHaveBeenCalled());
    expect(mocks.loadAsync).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId("boot-error-retry"));
    await waitFor(() => expect(mocks.loadAsync).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByText("Welcome")).toBeTruthy());
    expect(screen.queryByText("Couldn’t start the app")).toBeNull();
  });

  test("a font reload in flight makes Retry busy and single-flight", async () => {
    mocks.loadAsync
      .mockRejectedValueOnce(new Error("font load failed"))
      .mockReturnValueOnce(new Promise<void>(() => undefined));
    render(<App />);
    await waitFor(() => expect(screen.getByText("Couldn’t start the app")).toBeTruthy());
    expect(mocks.loadAsync).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId("boot-error-retry"));
    await waitFor(() => expect(mocks.loadAsync).toHaveBeenCalledTimes(2));
    const busy = screen.getByTestId("boot-error-retry");
    expect(busy.getAttribute("aria-busy")).toBe("true");
    expect(busy.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(busy);
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(mocks.loadAsync).toHaveBeenCalledTimes(2);
    expect(screen.getByText("Couldn’t start the app")).toBeTruthy();
  });

  test("the root view forces layout direction from the active locale", async () => {
    mocks.loadAsync.mockResolvedValue(undefined);
    kvControl.prefs = JSON.stringify({ locale: "ar", mode: "light" });
    installRuntime({ restored: "signed_out" });
    const ar = render(<App />);
    await waitFor(() => expect(screen.getByText("مرحبًا بك")).toBeTruthy());
    expect(ar.container.innerHTML).toMatch(/direction:\s*rtl/i);
    cleanup();

    kvControl.prefs = JSON.stringify({ locale: "en", mode: "light" });
    installRuntime({ restored: "signed_out" });
    const en = render(<App />);
    await waitFor(() => expect(screen.getByText("Welcome")).toBeTruthy());
    expect(en.container.innerHTML).toMatch(/direction:\s*ltr/i);
  });

  test("a repeatedly failing font load stays on the truthful error surface with Retry available", async () => {
    mocks.loadAsync.mockRejectedValue(new Error("font load failed"));
    render(<App />);
    await waitFor(() => expect(screen.getByText("Couldn’t start the app")).toBeTruthy());
    fireEvent.click(screen.getByTestId("boot-error-retry"));
    await waitFor(() => expect(mocks.loadAsync).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByTestId("boot-error-retry")).toBeTruthy());
    expect(screen.getByText("Couldn’t start the app")).toBeTruthy();
  });

  test("a boot sequence rejection lands on the retry screen, hides the splash and Retry restarts the boot", async () => {
    mocks.loadAsync.mockResolvedValue(undefined);
    mocks.createRuntime.mockRejectedValue(new Error("runtime down"));
    render(<App />);
    await waitFor(() => expect(screen.getByText("Couldn’t start the app")).toBeTruthy());
    await waitFor(() => expect(mocks.hideAsync).toHaveBeenCalled());
    expect(mocks.createRuntime).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId("boot-error-retry"));
    await waitFor(() => expect(mocks.createRuntime).toHaveBeenCalledTimes(2));
  });

  test("a successful boot hides the native splash", async () => {
    mocks.loadAsync.mockResolvedValue(undefined);
    installRuntime({ restored: "signed_out" });
    render(<App />);
    await waitFor(() => expect(screen.getByTestId("launch-screen")).toBeTruthy());
    await waitFor(() => expect(screen.getByText("Welcome")).toBeTruthy());
    await waitFor(() => expect(screen.queryByTestId("launch-screen")).toBeNull());
    await waitFor(() => expect(mocks.hideAsync).toHaveBeenCalled());
  });

  test("a consent check failure fails closed to the retry screen, never the shell", async () => {
    mocks.loadAsync.mockResolvedValue(undefined);
    installRuntime({
      restored: "signed_in",
      requirements: async () => {
        throw new Error("consent endpoint exploded");
      },
    });
    render(<App />);
    await waitFor(() => expect(screen.getByText("Couldn’t verify the terms")).toBeTruthy());
    expect(screen.getByTestId("consent-error-sign-out")).toBeTruthy();
    expect(screen.queryByText("My courses")).toBeNull();
  });
});

describe("consent outcome recovery", () => {
  test("a consent retry success after an initial check error lands in the shell", async () => {
    mocks.loadAsync.mockResolvedValue(undefined);
    let attempts = 0;
    installRuntime({
      restored: "signed_in",
      requirements: async () => {
        attempts += 1;
        if (attempts === 1) throw new Error("consent endpoint exploded");
        return { items: [] };
      },
    });
    render(<App />);
    await waitFor(() => expect(screen.getByText("Couldn’t verify the terms")).toBeTruthy());
    fireEvent.click(screen.getByTestId("boot-error-retry"));
    await waitFor(() => expect(screen.getByText("My courses")).toBeTruthy());
    expect(screen.queryByText("Couldn’t verify the terms")).toBeNull();
  });

  test("a consent retry success after a sign-in check error leaves the sign-in screen for the shell", async () => {
    mocks.loadAsync.mockResolvedValue(undefined);
    let attempts = 0;
    installRuntime({
      restored: "signed_out",
      requirements: async () => {
        attempts += 1;
        if (attempts === 1) throw new Error("consent endpoint exploded");
        return { items: [] };
      },
    });
    render(<App />);
    await waitFor(() => expect(screen.getByText("Welcome")).toBeTruthy());
    fireEvent.click(screen.getByText("Sign in"));
    await waitFor(() => expect(screen.getByTestId("signin-submit")).toBeTruthy());
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: userA.email } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "correct horse battery" } });
    fireEvent.click(screen.getByTestId("signin-submit"));
    await waitFor(() => expect(screen.getByText("Couldn’t verify the terms")).toBeTruthy());
    fireEvent.click(screen.getByTestId("boot-error-retry"));
    await waitFor(() => expect(screen.getByText("My courses")).toBeTruthy());
    expect(screen.queryByTestId("signin-submit")).toBeNull();
  });

  test("a session error during consent retry clears the overlay and shows the session route", async () => {
    mocks.loadAsync.mockResolvedValue(undefined);
    let requirementsAttempts = 0;
    let recordsAttempts = 0;
    installRuntime({
      restored: "signed_in",
      requirements: async () => {
        requirementsAttempts += 1;
        if (requirementsAttempts === 1) throw new Error("consent endpoint exploded");
        return { items: [] };
      },
      listConsentRecords: async () => {
        recordsAttempts += 1;
        if (recordsAttempts === 2) throw new SessionError("SESSION_EXPIRED");
        return { items: [] };
      },
    });
    render(<App />);
    await waitFor(() => expect(screen.getByText("Couldn’t verify the terms")).toBeTruthy());
    fireEvent.click(screen.getByTestId("boot-error-retry"));
    await waitFor(() => expect(screen.getByText("Session ended")).toBeTruthy());
    expect(screen.queryByText("Couldn’t verify the terms")).toBeNull();
  });

  test("a consent error retried while offline clears the overlay and keeps the student in the shell", async () => {
    mocks.loadAsync.mockResolvedValue(undefined);
    let attempts = 0;
    installRuntime({
      restored: "signed_in",
      requirements: async () => {
        attempts += 1;
        if (attempts === 1) throw new Error("consent endpoint exploded");
        throw new ApiError("NETWORK");
      },
    });
    render(<App />);
    await waitFor(() => expect(screen.getByText("Couldn’t verify the terms")).toBeTruthy());
    fireEvent.click(screen.getByTestId("boot-error-retry"));
    await waitFor(() => expect(screen.getByText("My courses")).toBeTruthy());
    expect(screen.queryByText("Couldn’t verify the terms")).toBeNull();
  });
});

describe("consent check sequence and identity guards", () => {
  test("a stale consent result from an older foreground check cannot gate the newer result", async () => {
    mocks.loadAsync.mockResolvedValue(undefined);
    let requirementsCall = 0;
    const stale = deferred<{ items: ConsentRequirementItem[] }>();
    installRuntime({
      restored: "signed_in",
      requirements: async () => {
        requirementsCall += 1;
        if (requirementsCall === 1) return { items: [] };
        if (requirementsCall === 2) return stale.promise;
        return { items: [] };
      },
    });
    render(<App />);
    await waitFor(() => expect(screen.getByText("My courses")).toBeTruthy());

    setVisibility("hidden");
    setVisibility("visible");
    await waitFor(() => expect(requirementsCall).toBe(2));

    setVisibility("hidden");
    setVisibility("visible");
    await waitFor(() => expect(requirementsCall).toBe(3));
    await act(async () => {
      await Promise.resolve();
    });

    await act(async () => {
      stale.resolve({ items: [requirement] });
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(screen.queryByText("Updated terms")).toBeNull();
    expect(screen.getByText("My courses")).toBeTruthy();
  });

  test("a consent result that resolves after sign-out cannot gate the signed-out app", async () => {
    mocks.loadAsync.mockResolvedValue(undefined);
    let requirementsCall = 0;
    const stale = deferred<{ items: ConsentRequirementItem[] }>();
    installRuntime({
      restored: "signed_in",
      requirements: async () => {
        requirementsCall += 1;
        if (requirementsCall === 1) return { items: [] };
        if (requirementsCall === 2) return stale.promise;
        return { items: [] };
      },
    });
    render(<App />);
    await waitFor(() => expect(screen.getByText("My courses")).toBeTruthy());

    setVisibility("hidden");
    setVisibility("visible");
    await waitFor(() => expect(requirementsCall).toBe(2));

    fireEvent.click(screen.getByRole("tab", { name: "Account" }));
    await waitFor(() => expect(screen.getByTestId("account-sign-out")).toBeTruthy());
    fireEvent.click(screen.getByTestId("account-sign-out"));
    await waitFor(() => expect(screen.getByText("Welcome")).toBeTruthy());

    await act(async () => {
      stale.resolve({ items: [requirement] });
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(screen.queryByText("Updated terms")).toBeNull();
    expect(screen.getByText("Welcome")).toBeTruthy();
  });
});

describe("launch and stored preference boot gate", () => {
  test("nothing renders and the native splash stays until stored prefs resolve, then the first frame uses them", async () => {
    mocks.loadAsync.mockResolvedValue(undefined);
    localeControl.value = "ar";
    const pending = deferred<string | null>();
    const gate = deferred<typeof readyConfig>();
    kvControl.pendingV2 = pending.promise;
    installRuntime({ restored: "signed_out", getAppConfig: () => gate.promise });
    render(<App />);
    expect(screen.queryByTestId("launch-screen")).toBeNull();
    expect(mocks.hideAsync).not.toHaveBeenCalled();

    await act(async () => {
      pending.resolve(JSON.stringify({ locale: "en", theme: "dark" }));
      await Promise.resolve();
    });
    await waitFor(() => expect(screen.getByTestId("launch-screen")).toBeTruthy());
    expect(screen.getByText("Dr. Pargal")).toBeTruthy();
    expect(screen.getByText("Academy")).toBeTruthy();
    expect(screen.queryByText("د. برجل")).toBeNull();
    expect(screen.getByTestId("status-bar").getAttribute("data-style")).toBe("light");
    await waitFor(() => expect(mocks.hideAsync).toHaveBeenCalled());
    gate.resolve(readyConfig);
  });

  test("a stored manual light choice and Arabic locale drive the first React frame", async () => {
    mocks.loadAsync.mockResolvedValue(undefined);
    localeControl.value = "en";
    const gate = deferred<typeof readyConfig>();
    kvControl.v2 = JSON.stringify({ locale: "ar", theme: "light" });
    installRuntime({ restored: "signed_out", getAppConfig: () => gate.promise });
    render(<App />);
    await waitFor(() => expect(screen.getByTestId("launch-screen")).toBeTruthy());
    expect(screen.getByText("د. برجل")).toBeTruthy();
    expect(screen.getByText("اكاديمي")).toBeTruthy();
    expect(screen.queryByText("Dr. Pargal")).toBeNull();
    expect(screen.getByTestId("status-bar").getAttribute("data-style")).toBe("dark");
    gate.resolve(readyConfig);
  });

  test("font settlement also gates the first React frame without hiding the splash early", async () => {
    const fonts = deferred<void>();
    mocks.loadAsync.mockReturnValue(fonts.promise);
    kvControl.v2 = JSON.stringify({ locale: "en", theme: "light" });
    installRuntime({ restored: "signed_out" });
    render(<App />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.queryByTestId("launch-screen")).toBeNull();
    expect(mocks.hideAsync).not.toHaveBeenCalled();
    expect(mocks.loadAsync).toHaveBeenCalledTimes(1);

    await act(async () => {
      fonts.resolve(undefined);
      await Promise.resolve();
    });
    await waitFor(() => expect(screen.getByText("Welcome")).toBeTruthy());
    await waitFor(() => expect(mocks.hideAsync).toHaveBeenCalled());
  });
});
