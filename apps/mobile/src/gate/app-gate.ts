import type { AppConfigResponse, LocalizedMessage, VersionGate } from "@dr-pargal/contracts";
import type { Locale } from "@dr-pargal/i18n";

/**
 * App-config gate decision (spec 0001). The server's versionGate booleans are
 * truth: the client never recomputes updateRequired/updateAvailable.
 */
export type GateFetch =
  | "ok"
  | "not_found"
  | "offline"
  | "rate_limited";

export type GateScreen = "ready" | "essential_update" | "maintenance";

export type GateDecision = {
  screen: GateScreen;
  updateSheet: boolean;
  offline: boolean;
  cached: boolean;
  rateLimited: boolean;
  retryAfterSeconds: number | null;
  config: AppConfigResponse | null;
  versionGate: VersionGate | null;
  message: LocalizedMessage | null;
};

export type GateInput = {
  config: AppConfigResponse | null;
  fetched: GateFetch;
  cached: boolean;
  currentVersionCode: number;
  dismissedVersionCode: number | null;
  retryAfterSeconds?: number;
};

export function decideGate(input: GateInput): GateDecision {
  const { config, fetched, cached } = input;
  const offline = fetched === "offline";
  const rateLimited = fetched === "rate_limited";
  const common: Omit<GateDecision, "screen" | "updateSheet"> = {
    offline,
    cached: cached || (offline || fetched === "not_found") && config !== null,
    rateLimited,
    retryAfterSeconds: input.retryAfterSeconds ?? null,
    config,
    versionGate: config?.versionGate ?? null,
    message: config?.maintenance ? config.message : null,
  };
  if (config === null) {
    return { ...common, screen: "ready", updateSheet: false };
  }
  if (config.maintenance) {
    return { ...common, screen: "maintenance", updateSheet: false };
  }
  if (config.versionGate.updateRequired) {
    return { ...common, screen: "essential_update", updateSheet: false };
  }
  const updateSheet =
    config.versionGate.updateAvailable &&
    input.dismissedVersionCode !== config.versionGate.latestVersionCode;
  return { ...common, screen: "ready", updateSheet };
}

export function localizedMessage(message: LocalizedMessage | null, locale: Locale): string | null {
  if (message === null) return null;
  return message[locale];
}

/** Normal update sheet is shown only after entry, never over auth or gate flows. */
export function updateSheetVisible(
  decision: GateDecision | null,
  routeName: string,
): boolean {
  if (decision === null || !decision.updateSheet || decision.versionGate === null) return false;
  return routeName === "shell" || routeName === "course_detail";
}
