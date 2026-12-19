import { z } from "zod";
import {
  ConsentTextVersionSchema,
  IsoDateTimeSchema,
  Sha256HexSchema,
  strictObject,
} from "./primitives.js";

export const CONSENT_TYPES = ["terms_privacy"] as const;
export const ConsentTypeSchema = z.enum(CONSENT_TYPES);

/** The client confirms the current text version; the server derives the text hash. */
export const ConsentAcceptanceSchema = strictObject({
  type: ConsentTypeSchema,
  textVersion: ConsentTextVersionSchema,
  accepted: z.literal(true),
}).meta({ id: "ConsentAcceptance" });

export type ConsentAcceptance = z.infer<typeof ConsentAcceptanceSchema>;

export const ConsentRecordSchema = strictObject({
  type: ConsentTypeSchema,
  textVersion: ConsentTextVersionSchema,
  textSha256: Sha256HexSchema,
  acceptedAt: IsoDateTimeSchema,
}).meta({ id: "ConsentRecord" });

export type ConsentRecord = z.infer<typeof ConsentRecordSchema>;

export const ConsentRequirementSchema = strictObject({
  type: ConsentTypeSchema,
  textVersion: ConsentTextVersionSchema,
  textSha256: Sha256HexSchema,
  effectiveAt: IsoDateTimeSchema,
}).meta({ id: "ConsentRequirement" });

/**
 * Current requirements may be empty: no policy is published until consent text
 * is ratified. The empty list is a valid answer and means registration stays
 * closed, never a contract violation (ADR-0038).
 */
export const ConsentRequirementsResponseSchema = strictObject({
  items: z.array(ConsentRequirementSchema).max(10),
}).meta({ id: "ConsentRequirementsResponse" });

export type ConsentRequirementsResponse = z.infer<
  typeof ConsentRequirementsResponseSchema
>;

export const ConsentAcceptRequestSchema = strictObject({
  acceptances: z.array(ConsentAcceptanceSchema).min(1).max(5),
}).meta({ id: "ConsentAcceptRequest" });

export type ConsentAcceptRequest = z.infer<typeof ConsentAcceptRequestSchema>;

export const ConsentAcceptResponseSchema = strictObject({
  recorded: z.array(ConsentRecordSchema).min(1).max(5),
}).meta({ id: "ConsentAcceptResponse" });

export type ConsentAcceptResponse = z.infer<typeof ConsentAcceptResponseSchema>;

/**
 * Stored policy kinds (B2b read-back). The acceptance unit remains the combined
 * `terms_privacy` type in `ConsentAcceptance`; a stored record is one row per
 * policy and reports its true kind, never a collapsed `terms_privacy` entry.
 */
export const CONSENT_POLICY_KINDS = ["terms", "privacy", "rights", "refund"] as const;
export const ConsentPolicyKindSchema = z
  .enum(CONSENT_POLICY_KINDS)
  .meta({ id: "ConsentPolicyKind" });

export type ConsentPolicyKind = z.infer<typeof ConsentPolicyKindSchema>;

export const ConsentHistoryItemSchema = strictObject({
  policyKind: ConsentPolicyKindSchema,
  textVersion: ConsentTextVersionSchema,
  textSha256: Sha256HexSchema,
  acceptedAt: IsoDateTimeSchema,
}).meta({ id: "ConsentHistoryItem" });

export type ConsentHistoryItem = z.infer<typeof ConsentHistoryItemSchema>;

export const ConsentRecordsResponseSchema = strictObject({
  items: z.array(ConsentHistoryItemSchema).max(500),
}).meta({ id: "ConsentRecordsResponse" });

export type ConsentRecordsResponse = z.infer<typeof ConsentRecordsResponseSchema>;
