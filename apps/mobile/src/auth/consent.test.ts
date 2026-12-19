import { describe, expect, test } from "vitest";
import {
  activeConsentRequirement,
  consentAcceptance,
  hasConsentFor,
  needsConsentGate,
  type ConsentRequirementItem,
} from "./consent";

const requirement: ConsentRequirementItem = {
  type: "terms_privacy",
  textVersion: "2026-12-19-v1",
  textSha256: "c".repeat(64),
  effectiveAt: "2026-12-19T00:00:00.000Z",
};
const record = (policyKind: "terms" | "privacy" | "rights" | "refund", textVersion: string) => ({
  policyKind,
  textVersion,
  textSha256: "c".repeat(64),
  acceptedAt: "2026-12-19T10:00:00.000Z",
});

describe("consent requirement and gate", () => {
  test("active requirement is the published terms_privacy item, null when none published", () => {
    expect(activeConsentRequirement([])).toBeNull();
    expect(activeConsentRequirement([requirement])).toEqual(requirement);
    expect(
      activeConsentRequirement([
        { ...requirement, type: "terms_privacy", textVersion: "v2" },
        { ...requirement, textVersion: "v1" },
      ])?.textVersion,
    ).toBe("v2");
  });

  test("registration acceptance body matches the contract", () => {
    expect(consentAcceptance(requirement)).toEqual({
      type: "terms_privacy",
      textVersion: "2026-12-19-v1",
      accepted: true,
    });
  });

  test("gate opens when either terms or privacy is missing at the required version", () => {
    expect(needsConsentGate(null, [])).toBe(false);
    expect(needsConsentGate(requirement, [])).toBe(true);
    expect(needsConsentGate(requirement, [record("terms", "2026-12-19-v1")])).toBe(true);
    expect(
      needsConsentGate(requirement, [
        record("terms", "2026-12-19-v1"),
        record("privacy", "2026-12-19-v1"),
      ]),
    ).toBe(false);
    expect(
      needsConsentGate(requirement, [
        record("terms", "2026-12-19-v1"),
        record("privacy", "2026-01-01-v1"),
      ]),
    ).toBe(true);
    expect(
      needsConsentGate(requirement, [
        record("terms", "2026-12-19-v1"),
        record("privacy", "2026-12-19-v1"),
        record("rights", "older"),
      ]),
    ).toBe(false);
  });

  test("hasConsentFor checks the latest matching rows regardless of order", () => {
    expect(
      hasConsentFor(requirement, [
        record("privacy", "2026-12-19-v1"),
        record("terms", "2026-12-19-v1"),
      ]),
    ).toBe(true);
  });
});
