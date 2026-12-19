import { describe, expect, test } from "vitest";
import type { AppConfigResponse } from "@dr-pargal/contracts";
import { decideGate, localizedMessage, updateSheetVisible } from "./app-gate";

const baseConfig: AppConfigResponse = {
  platform: "android",
  serverTime: "2026-12-19T12:00:00.000Z",
  versionGate: {
    minVersionCode: 2,
    latestVersionCode: 3,
    latestVersionName: "1.2.0",
    essential: false,
    apkUrl: "https://get.ahmedsaleh.pro/app-3.apk",
    sha256: "b".repeat(64),
    releaseNotesUrl: "https://academy.ahmedsaleh.pro/releases/1.2.0",
    updateRequired: false,
    updateAvailable: false,
  },
  maintenance: false,
  message: null,
  features: { minorsEnabled: false },
  consent: null,
};

const withGate = (patch: Partial<AppConfigResponse["versionGate"]>): AppConfigResponse => ({
  ...baseConfig,
  versionGate: { ...baseConfig.versionGate, ...patch },
});

describe("app-config gate decisions (spec 0001)", () => {
  test("maintenance blocks first and selects the localized message", () => {
    const config: AppConfigResponse = {
      ...baseConfig,
      maintenance: true,
      message: { ar: "صيانة قصيرة", en: "Short maintenance" },
    };
    const decision = decideGate({
      config,
      fetched: "ok",
      cached: false,
      currentVersionCode: 1,
      dismissedVersionCode: null,
    });
    expect(decision.screen).toBe("maintenance");
    expect(localizedMessage(config.message, "ar")).toBe("صيانة قصيرة");
    expect(localizedMessage(config.message, "en")).toBe("Short maintenance");
    expect(localizedMessage(null, "ar")).toBeNull();
  });

  test("essential update blocks and is not dismissed by Later", () => {
    const config = withGate({ updateRequired: true, updateAvailable: false });
    const decision = decideGate({
      config,
      fetched: "ok",
      cached: false,
      currentVersionCode: 1,
      dismissedVersionCode: 3,
    });
    expect(decision.screen).toBe("essential_update");
    expect(decision.updateSheet).toBe(false);
    expect(decision.versionGate?.sha256).toBe("b".repeat(64));
  });

  test("normal update resolves ready and shows the sheet until dismissed for that version", () => {
    const config = withGate({ updateAvailable: true });
    const shown = decideGate({
      config,
      fetched: "ok",
      cached: false,
      currentVersionCode: 1,
      dismissedVersionCode: null,
    });
    expect(shown.screen).toBe("ready");
    expect(shown.updateSheet).toBe(true);
    const dismissed = decideGate({
      config,
      fetched: "ok",
      cached: false,
      currentVersionCode: 1,
      dismissedVersionCode: 3,
    });
    expect(dismissed.updateSheet).toBe(false);
    const nextVersion = decideGate({
      config: withGate({ updateAvailable: true, latestVersionCode: 4 }),
      fetched: "ok",
      cached: false,
      currentVersionCode: 1,
      dismissedVersionCode: 3,
    });
    expect(nextVersion.updateSheet).toBe(true);
  });

  test("no update and no maintenance is ready with no sheet", () => {
    const decision = decideGate({
      config: baseConfig,
      fetched: "ok",
      cached: false,
      currentVersionCode: 3,
      dismissedVersionCode: null,
    });
    expect(decision.screen).toBe("ready");
    expect(decision.updateSheet).toBe(false);
  });

  test("404 with no cached config proceeds without a gate", () => {
    const decision = decideGate({
      config: null,
      fetched: "not_found",
      cached: false,
      currentVersionCode: 1,
      dismissedVersionCode: null,
    });
    expect(decision.screen).toBe("ready");
    expect(decision.offline).toBe(false);
    expect(decision.versionGate).toBeNull();
  });

  test("offline or 404 with a cached config applies the cached gate and marks it stale", () => {
    const essential = withGate({ updateRequired: true });
    const offline = decideGate({
      config: essential,
      fetched: "offline",
      cached: true,
      currentVersionCode: 1,
      dismissedVersionCode: null,
    });
    expect(offline.screen).toBe("essential_update");
    expect(offline.offline).toBe(true);
    expect(offline.cached).toBe(true);
    const notFound = decideGate({
      config: withGate({ updateAvailable: true }),
      fetched: "not_found",
      cached: true,
      currentVersionCode: 1,
      dismissedVersionCode: null,
    });
    expect(notFound.screen).toBe("ready");
    expect(notFound.updateSheet).toBe(true);
    expect(notFound.cached).toBe(true);
  });

  test("offline with no cached config proceeds and marks offline", () => {
    const decision = decideGate({
      config: null,
      fetched: "offline",
      cached: false,
      currentVersionCode: 1,
      dismissedVersionCode: null,
    });
    expect(decision.screen).toBe("ready");
    expect(decision.offline).toBe(true);
  });

  test("rate limiting keeps the cached config and surfaces the retry horizon", () => {
    const decision = decideGate({
      config: baseConfig,
      fetched: "rate_limited",
      cached: true,
      currentVersionCode: 3,
      dismissedVersionCode: null,
      retryAfterSeconds: 30,
    });
    expect(decision.screen).toBe("ready");
    expect(decision.rateLimited).toBe(true);
    expect(decision.retryAfterSeconds).toBe(30);
  });

  test("the update sheet is shown only after entry, never over auth or gate flows", () => {
    const decision = decideGate({
      config: withGate({ updateAvailable: true }),
      fetched: "ok",
      cached: false,
      currentVersionCode: 1,
      dismissedVersionCode: null,
    });
    expect(decision.updateSheet).toBe(true);
    expect(updateSheetVisible(decision, "shell")).toBe(true);
    expect(updateSheetVisible(decision, "course_detail")).toBe(true);
    for (const route of [
      "splash",
      "welcome",
      "signin",
      "register",
      "verify",
      "forgot",
      "consent_gate",
      "device_limit",
      "device_manage",
      "session_expired",
      "reconnect",
      "essential_update",
      "maintenance",
    ]) {
      expect(updateSheetVisible(decision, route), route).toBe(false);
    }
    expect(updateSheetVisible(null, "shell")).toBe(false);
    const dismissed = decideGate({
      config: withGate({ updateAvailable: true }),
      fetched: "ok",
      cached: false,
      currentVersionCode: 1,
      dismissedVersionCode: 3,
    });
    expect(updateSheetVisible(dismissed, "shell")).toBe(false);
  });
});
