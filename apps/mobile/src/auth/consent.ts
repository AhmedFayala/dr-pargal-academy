import {
  ConsentRequirementSchema,
  type ConsentAcceptance,
  type ConsentHistoryItem,
} from "@dr-pargal/contracts";
import type { z } from "zod";

export type ConsentRequirementItem = z.infer<typeof ConsentRequirementSchema>;

/** The published requirements list is newest-first; take the first terms_privacy item. */
export function activeConsentRequirement(
  items: ConsentRequirementItem[],
): ConsentRequirementItem | null {
  return items.find((item) => item.type === "terms_privacy") ?? null;
}

export function consentAcceptance(requirement: ConsentRequirementItem): ConsentAcceptance {
  return {
    type: "terms_privacy",
    textVersion: requirement.textVersion,
    accepted: true,
  };
}

/**
 * The acceptance unit is the combined terms_privacy type, stored as one row per
 * policy kind; consent is current when both terms and privacy rows exist at the
 * required text version.
 */
export function hasConsentFor(
  requirement: ConsentRequirementItem,
  records: ConsentHistoryItem[],
): boolean {
  const kinds = new Set(
    records
      .filter((record) => record.textVersion === requirement.textVersion)
      .map((record) => record.policyKind),
  );
  return kinds.has("terms") && kinds.has("privacy");
}

export function needsConsentGate(
  requirement: ConsentRequirementItem | null,
  records: ConsentHistoryItem[],
): boolean {
  if (requirement === null) return false;
  return !hasConsentFor(requirement, records);
}
