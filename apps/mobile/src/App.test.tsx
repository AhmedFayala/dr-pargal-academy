// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from "vitest";
import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const mocks = vi.hoisted(() => ({
  useFonts: vi.fn(),
  createRuntime: vi.fn(),
  hideAsync: vi.fn(() => Promise.resolve(true)),
}));

vi.mock("expo-font", () => ({ useFonts: mocks.useFonts }));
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
    get: async (key: string) =>
      key === "dpa.prefs.v1" ? JSON.stringify({ locale: "en", mode: "light" }) : null,
    set: async () => undefined,
    remove: async () => undefined,
  },
}));

import { App } from "./App";

afterEach(() => {
  cleanup();
  mocks.useFonts.mockReset();
  mocks.createRuntime.mockReset();
  mocks.hideAsync.mockClear();
});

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

describe("boot failure surfaces", () => {
  test("a font load error lands on the truthful retry screen and hides the native splash", async () => {
    mocks.useFonts.mockReturnValue([false, new Error("font load failed")]);
    render(<App />);
    expect(screen.getByText("تعذّر تشغيل التطبيق")).toBeTruthy();
    expect(screen.getByTestId("boot-error-retry")).toBeTruthy();
    await waitFor(() => expect(mocks.hideAsync).toHaveBeenCalled());
  });

  test("a boot sequence rejection lands on the retry screen, hides the splash and Retry restarts the boot", async () => {
    mocks.useFonts.mockReturnValue([true, null]);
    mocks.createRuntime.mockRejectedValue(new Error("runtime down"));
    render(<App />);
    await waitFor(() => expect(screen.getByText("Couldn’t start the app")).toBeTruthy());
    await waitFor(() => expect(mocks.hideAsync).toHaveBeenCalled());
    expect(mocks.createRuntime).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId("boot-error-retry"));
    await waitFor(() => expect(mocks.createRuntime).toHaveBeenCalledTimes(2));
  });

  test("a successful boot hides the native splash", async () => {
    mocks.useFonts.mockReturnValue([true, null]);
    const kv = {
      get: async (key: string) =>
        key === "dpa.prefs.v1" ? JSON.stringify({ locale: "en", mode: "light" }) : null,
      set: async () => undefined,
      remove: async () => undefined,
    };
    const session = {
      getState: () => ({ status: "signed_out" }),
      request: async <T,>(fn: (token: string) => Promise<T>): Promise<T> => fn("token"),
      restore: async () => "signed_out",
      signOut: async () => ({ serverLogoutFailed: false }),
    };
    mocks.createRuntime.mockResolvedValue({
      api: { getAppConfig: async () => readyConfig },
      session,
      device: {
        deviceId: "11111111-1111-4111-8111-111111111111",
        source: "android_id",
        stableAcrossReinstall: true,
      },
      appVersion: "1.0.0",
      versionCode: 1,
      kv,
    });
    render(<App />);
    await waitFor(() => expect(screen.getByText("Welcome")).toBeTruthy());
    await waitFor(() => expect(mocks.hideAsync).toHaveBeenCalled());
  });

  test("a consent check failure fails closed to the retry screen, never the shell", async () => {
    mocks.useFonts.mockReturnValue([true, null]);
    const kv = {
      get: async (key: string) =>
        key === "dpa.prefs.v1" ? JSON.stringify({ locale: "en", mode: "light" }) : null,
      set: async () => undefined,
      remove: async () => undefined,
    };
    const session = {
      getState: () => ({ status: "signed_in", user: {}, accessExpiresAt: Date.now(), needsReconnect: false }),
      request: async <T,>(fn: (token: string) => Promise<T>): Promise<T> => fn("token"),
      restore: async () => "signed_in",
      signOut: async () => ({ serverLogoutFailed: false }),
    };
    const api = {
      getAppConfig: async () => readyConfig,
      getConsentRequirements: async () => {
        throw new Error("consent endpoint exploded");
      },
      listConsentRecords: async () => ({ items: [] }),
      listCourses: async () => ({ items: [], nextCursor: null }),
      listEntitlements: async () => ({ items: [], nextCursor: null }),
    };
    mocks.createRuntime.mockResolvedValue({
      api,
      session,
      device: { deviceId: "11111111-1111-4111-8111-111111111111", source: "android_id", stableAcrossReinstall: true },
      appVersion: "1.0.0",
      versionCode: 1,
      kv,
    });
    render(<App />);
    await waitFor(() => expect(screen.getByText("Couldn’t verify the terms")).toBeTruthy());
    expect(screen.getByTestId("consent-error-sign-out")).toBeTruthy();
    expect(screen.queryByText("My courses")).toBeNull();
  });
});
