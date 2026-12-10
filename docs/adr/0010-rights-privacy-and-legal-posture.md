# ADR-0010: Rights, privacy, and legal posture

**Status:** Accepted — owner ruling, 2026-12-10
**Date:** 2026-12-10
**Deciders:** Ahmed (Lead Architect), Hermes
**Superseded in part:** the birth-date clause by ADR-0011 (2026-12-10). Every other clause stands.

## Context

The product must meet professional-app standards for rights, privacy, terms, refunds, consent, and data rights. Registration is open to any age by owner ruling; the guardian-consent seam is built but disabled. Legal review is a pre-launch item.

## Decision

- In-app pages, Arabic-first with an English toggle:
  - **Content ownership and rights:** who owns the lectures, what the student may and may not do, no redistribution, watermark/attribution.
  - **Privacy policy:** plain-language, complete: data collected, purposes, legal basis, retention, processors, cross-border transfer, rights, children, contact.
  - **Terms of use:** account, license to view, acceptable use, payments, refunds, availability, termination, governing law.
  - **Refund policy:** written policy, manual lane and card lane, chargeback handling.
- **Consent at registration:** explicit checkbox, versioned text, timestamp, IP, user agent, and text hash stored in `consent_records`. Guardian consent table exists but `minors_enabled` is false.
- **Data rights:** access, correction, deletion, and export are designed in; v1 may fulfil through an audited admin workflow before self-service endpoints.
- **Minimal data:** email, password hash, ~~birth date~~ *(superseded by ADR-0011: no birth date)*, device metadata, IP, progress, payment references. No third-party analytics SDK in the student app.
- **No license file** in the repository. All rights reserved.
- Counsel questions are tracked in `docs/legal/counsel-questions.md`; legal drafts are not legal advice.

## Alternatives rejected

| Alternative | Reason |
|---|---|
| Copy a generic privacy policy | Does not match the actual processors or Egyptian law |
| Enforce 18+ at launch | Owner declined; registration open, seam disabled, legal review pre-launch |
| Bundle guardian consent into terms acceptance | Consent must be specific, informed, and separately recorded |
| Analytics SDK on the student app | Profiling risk and unnecessary for first-party activation metrics |

## Consequences

- The legal pages and consent record are launch blockers until counsel signs off.
- A future guardian-consent flow enables without a schema rewrite.
- Data-rights requests are auditable.
- The public repository has no license; this is deliberate and must be stated in the README.

## Evidence

- Owner ruling 2026-12-10.
- Prior counsel-grade review (2026-11-11) citing Egypt's Executive Regulations (Decree 816/2025).
