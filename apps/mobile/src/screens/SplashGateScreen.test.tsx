import { describe, expect, test } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { t } from "@dr-pargal/i18n";
import type { AppConfigResponse } from "@dr-pargal/contracts";
import { decideGate, type GateDecision } from "../gate/app-gate";
import { UiProvider } from "../ui/UiProvider";
import { SplashGateScreen } from "./SplashGateScreen";

const config: AppConfigResponse = {
  platform: "android",
  serverTime: "2026-12-19T12:00:00.000Z",
  versionGate: {
    minVersionCode: 1,
    latestVersionCode: 3,
    latestVersionName: "1.2.0",
    essential: true,
    apkUrl: "https://get.ahmedsaleh.pro/app-3.apk",
    sha256: "d".repeat(64),
    releaseNotesUrl: null,
    updateRequired: true,
    updateAvailable: false,
  },
  maintenance: false,
  message: null,
  features: { minorsEnabled: false },
  consent: null,
};

function decisionFor(patch: Partial<AppConfigResponse>): GateDecision {
  return decideGate({
    config: { ...config, ...patch },
    fetched: "ok",
    cached: false,
    currentVersionCode: 1,
    dismissedVersionCode: null,
  });
}

function attr(value: string): string {
  const quote = String.fromCharCode(34);
  const name = ["aria", "label"].join("-");
  return name + "=" + quote + value + quote;
}

function render(decision: GateDecision, locale: "ar" | "en" = "en"): string {
  return renderToStaticMarkup(
    <UiProvider locale={locale} mode="light">
      <SplashGateScreen decision={decision} loading={false} onRetry={() => undefined} onUpdate={() => undefined} />
    </UiProvider>,
  );
}

describe("gate blocking screens", () => {
  test("essential update blocks the app, shows the fingerprint and has no navigation bar", () => {
    const markup = render(decisionFor({}));
    expect(markup).toContain("Update required");
    expect(markup).toContain("This version is no longer supported");
    expect(markup).toContain("d".repeat(64));
    expect(markup).toContain(attr(t("en", "update.action.update")));
    expect(markup).not.toContain('role="tablist"');
    expect(markup).not.toContain("Welcome");
  });

  test("maintenance uses the localized server message when present and falls back otherwise", () => {
    const withMessage = decisionFor({
      maintenance: true,
      message: { ar: "صيانة قصيرة الآن", en: "Short maintenance now" },
    });
    expect(render(withMessage, "ar")).toContain("صيانة قصيرة الآن");
    expect(render(withMessage, "en")).toContain("Short maintenance now");
    const withoutMessage = decisionFor({ maintenance: true, message: null });
    expect(render(withoutMessage, "en")).toContain("We are making improvements");
    expect(render(withoutMessage, "ar")).toContain("نقوم ببعض التحسينات");
    expect(render(withoutMessage, "en")).toContain(attr(t("en", "gate.maintenance.retry")));
  });

  test("loading state announces the config check", () => {
    const markup = renderToStaticMarkup(
      <UiProvider locale="en" mode="light">
        <SplashGateScreen decision={null} loading onRetry={() => undefined} onUpdate={() => undefined} />
      </UiProvider>,
    );
    expect(markup).toContain("Checking the app status");
  });

  test("a ready decision during the splash route renders the loading surface, never null", () => {
    const ready = decideGate({
      config: {
        ...config,
        versionGate: {
          ...config.versionGate,
          minVersionCode: 1,
          essential: false,
          updateRequired: false,
          updateAvailable: false,
        },
      },
      fetched: "ok",
      cached: false,
      currentVersionCode: 1,
      dismissedVersionCode: null,
    });
    expect(ready.screen).toBe("ready");
    const markup = renderToStaticMarkup(
      <UiProvider locale="en" mode="light">
        <SplashGateScreen decision={ready} loading={false} onRetry={() => undefined} onUpdate={() => undefined} />
      </UiProvider>,
    );
    expect(markup).toContain("Checking the app status");
    expect(markup).toContain(t("en", "brand.short"));
  });
});
