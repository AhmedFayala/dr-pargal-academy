# ADR-0011: No birth date in Phase 1 identity data

**Status:** Accepted — owner ruling, 2026-12-10
**Date:** 2026-12-10
**Deciders:** Ahmed (Lead Architect), Hermes
**Supersedes in part:** ADR-0006 (Identity, sessions, and consent), ADR-0010 (Rights, privacy, and legal posture), and spec 0002 (Rights, privacy, consent, and data rights). Only the birth-date clause is superseded; every other clause stands.

## Context

The owner ruled on 2026-12-10 that registration is open to any age, that the guardian-consent seam is built disabled, and that no personal data is collected unless it serves a decision. Phase 1 condition 7 states the rule directly: **no birth date at registration unless counsel justifies it**.

Three accepted documents still list birth date as collected or stored data:

- ADR-0006, "Minimal data" bullet: `email, password hash, birth date (for age handling), …`
- ADR-0010, "Minimal data" bullet: `email, password hash, birth date, …`
- Spec 0002, "Data minimization" bullet: `Birth date stored for age handling; access restricted.`

Phase 1 builds the registration contract and the database schema. Left unresolved, the older clause becomes the default and the data is collected without a decision that requires it. Age is not an input to any Phase 1 authorization, entitlement, or content decision, and no age-gated feature exists.

## Decision

1. Phase 1 collects no birth date and stores no birth-date column, derived age, or year of birth.
2. The registration contract rejects a birth-date field; the database has no column for it; a test asserts both. The rule is enforced at the boundary, not by convention.
3. Age handling is not implemented. The guardian-consent seam remains present and disabled (`minors_enabled=false`), as ruled.
4. If counsel justifies birth date in writing, a new ADR records the justification, lawful basis, retention, access restriction, and consent-text version. The field then lands through an additive migration and a contract version bump. No silent addition.
5. This ADR supersedes only the birth-date clause. Consent records, data-rights workflows, the guardian seam, and every other clause of ADR-0006, ADR-0010, and spec 0002 remain in force.

## Alternatives rejected

| Alternative | Reason |
|---|---|
| Keep birth date "for future age handling" | Collects personal data with no decision that uses it; against the owner's minimization rule and a needless retention and breach exposure |
| Store year of birth only | Still personal data, still no decision; a weaker version of the same defect |
| Defer the choice to implementation | The schema would encode the older clause by default; the conflict is decided now, before code |
| Enforce 18+ at launch | Already rejected by owner ruling; registration is open to any age with the guardian seam disabled |
| Bundle age confirmation into terms acceptance | Bundled consent is not specific or informed; the guardian seam is the designed control |

## Consequences

- `users` has no birth-date column; `consent_records` is unchanged.
- The registration contract is smaller: one less field to protect, retain, export, and delete.
- Counsel questions about age are answered by the guardian seam and the disabled flag, not by collecting data.
- If counsel later requires the field, the cost is an additive migration plus an ADR, not a rewrite.
- ADR-0006 and ADR-0010 carry a supersession note pointing here; their decision text is preserved, not rewritten.

## Evidence

- Owner ruling 2026-12-10, Phase 1 condition 7 (`AGENTS.md` §Phase 1 approval).
- ADR-0006, ADR-0010, `docs/specs/0002-rights-privacy-consent.md` — the superseded clause.
- Conflict recorded in the `hermes-myai` bank as document `345639413e875a77`, including the resolution requirement.
