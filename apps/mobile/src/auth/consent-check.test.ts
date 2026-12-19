import { describe, expect, test } from "vitest";
import type { ConsentHistoryItem } from "@dr-pargal/contracts";
import { ApiError, type ApiClient } from "../api/client";
import { SessionError, type SessionManager } from "../session/session";
import type { ConsentRequirementItem } from "./consent";
import { checkConsent } from "./consent-check";

export const requirementFixture: ConsentRequirementItem = {
  type: "terms_privacy",
  textVersion: "2026-12-20-v1",
  textSha256: "d".repeat(64),
  effectiveAt: "2026-12-20T00:00:00.000Z",
};

const recorded: ConsentHistoryItem[] = [
  {
    policyKind: "terms",
    textVersion: "2026-12-20-v1",
    textSha256: "d".repeat(64),
    acceptedAt: "2026-12-20T10:00:00.000Z",
  },
  {
    policyKind: "privacy",
    textVersion: "2026-12-20-v1",
    textSha256: "d".repeat(64),
    acceptedAt: "2026-12-20T10:00:00.000Z",
  },
];

function harness(options: {
  requirements?: () => Promise<{ items: ConsentRequirementItem[] }>;
  records?: () => Promise<{ items: ConsentHistoryItem[] }>;
} = {}) {
  const api = {
    getConsentRequirements: options.requirements ?? (async () => ({ items: [requirementFixture] })),
    listConsentRecords: options.records ?? (async () => ({ items: recorded })),
  } as unknown as Pick<ApiClient, "getConsentRequirements" | "listConsentRecords">;
  const session = {
    request: async <T,>(fn: (token: string) => Promise<T>): Promise<T> => fn("token"),
  } as unknown as Pick<SessionManager, "request">;
  return { api, session };
}

describe("consent check outcome", () => {
  test("authoritative acceptance grants", async () => {
    const { api, session } = harness();
    await expect(checkConsent(api, session)).resolves.toEqual({ status: "granted" });
  });

  test("a published requirement without matching records requires consent", async () => {
    const { api, session } = harness({ records: async () => ({ items: [] }) });
    await expect(checkConsent(api, session)).resolves.toEqual({
      status: "required",
      requirement: requirementFixture,
    });
  });

  test("no published requirement grants", async () => {
    const { api, session } = harness({ requirements: async () => ({ items: [] }) });
    await expect(checkConsent(api, session)).resolves.toEqual({ status: "granted" });
  });

  test("a transport failure is offline and does not open or gate", async () => {
    for (const code of ["NETWORK", "TIMEOUT"] as const) {
      const { api, session } = harness({
        requirements: async () => {
          throw new ApiError(code);
        },
      });
      await expect(checkConsent(api, session)).resolves.toEqual({ status: "offline" });
    }
  });

  test("a non-offline check failure is an error, never a silent grant", async () => {
    const internal = harness({
      requirements: async () => {
        throw new ApiError("INTERNAL_ERROR", { status: 500 });
      },
    });
    await expect(checkConsent(internal.api, internal.session)).resolves.toEqual({
      status: "error",
    });
    const unexpected = harness({
      records: async () => {
        throw new Error("bad payload");
      },
    });
    await expect(checkConsent(unexpected.api, unexpected.session)).resolves.toEqual({
      status: "error",
    });
  });

  test("session expiry and reconnect errors propagate to the session router", async () => {
    const expired = harness({
      records: async () => {
        throw new SessionError("SESSION_EXPIRED");
      },
    });
    await expect(checkConsent(expired.api, expired.session)).rejects.toMatchObject({
      code: "SESSION_EXPIRED",
    });
    const reconnect = harness({
      records: async () => {
        throw new SessionError("SESSION_RECONNECT");
      },
    });
    await expect(checkConsent(reconnect.api, reconnect.session)).rejects.toMatchObject({
      code: "SESSION_RECONNECT",
    });
  });
});
