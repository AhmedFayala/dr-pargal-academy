import type { ApiClient } from "../api/client";
import { isOfflineError } from "../api/errors";
import { SessionError, type SessionManager } from "../session/session";
import { activeConsentRequirement, needsConsentGate, type ConsentRequirementItem } from "./consent";

export type ConsentCheckApi = Pick<
  ApiClient,
  "getConsentRequirements" | "listConsentRecords"
>;

export type ConsentCheckSession = Pick<SessionManager, "request">;

export type ConsentCheckResult =
  | { status: "granted" }
  | { status: "required"; requirement: ConsentRequirementItem }
  | { status: "offline" }
  | { status: "error" };

/**
 * Authoritative consent check: only a successful requirements + records read
 * decides the gate. Transport failures are "offline" (unknown, never a silent
 * grant and never a gate the student cannot satisfy); non-offline failures are
 * "error" (fail closed to a retry screen). Session errors propagate so the
 * shell routes to session-expired / reconnect.
 */
export async function checkConsent(
  api: ConsentCheckApi,
  session: ConsentCheckSession,
): Promise<ConsentCheckResult> {
  try {
    const [requirements, records] = await Promise.all([
      api.getConsentRequirements(),
      session.request((token) => api.listConsentRecords(token)),
    ]);
    const requirement = activeConsentRequirement(requirements.items);
    if (requirement !== null && needsConsentGate(requirement, records.items)) {
      return { status: "required", requirement };
    }
    return { status: "granted" };
  } catch (error) {
    if (error instanceof SessionError) throw error;
    if (isOfflineError(error)) return { status: "offline" };
    return { status: "error" };
  }
}
