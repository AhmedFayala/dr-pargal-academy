# Spec 0002 — Rights, privacy, consent, and data rights

**Status:** Approved for Phase 1 implementation; legal text pending counsel.
**Owner ruling:** 2026-12-10.

## In-app pages

| Page | Required content |
|---|---|
| Content ownership and rights | Who owns the lectures and materials; license to view only; no recording, redistribution, resale, or public performance; watermark/attribution; consequences of abuse |
| Privacy policy | Data collected, purposes, legal basis, retention, processors, cross-border transfer, rights, children, contact |
| Terms of use | Account rules, acceptable use, payments, refunds, availability, termination, governing law, changes |
| Refund policy | Eligibility, process, timing, card vs manual lane, chargebacks |
| Contact / support | Owner-approved channel, response expectation |

All pages are Arabic-first with an English toggle; both versions carry the same version number and effective date.

## Consent at registration

- A separate, unchecked checkbox. Not bundled with terms.
- Text version: `2026-12-10-v1` (draft; counsel may change it).
- Stored fields: `user_id`, `consent_type`, `text_version`, `text_sha256`, `accepted_at`, `ip`, `user_agent`.
- Withdrawal: a data-rights request; the account is restricted until resolved.
- Guardian consent: `guardian_consents` table exists; feature flag `minors_enabled=false`; no under-18 guardian flow is active.

## Data rights

| Right | v1 fulfilment |
|---|---|
| Access | Admin-generated export of account, consent, entitlement, progress, and payment references |
| Correction | Profile edit for email/name; admin for immutable fields |
| Deletion | Admin workflow: revoke sessions, anonymize personal fields, retain financial/audit records as required |
| Export | JSON + CSV archive delivered through a time-limited download |

Every request is logged in `audit_log` with actor, request type, and outcome.

## Data minimization

- No analytics SDK in the student app.
- No advertising identifier.
- No contact list, location, camera, or microphone permission.
- IP retained for security for 90 days unless counsel sets another period.
- No birth date is collected or stored unless counsel justifies it in writing (ADR-0011). Age handling is not implemented; the guardian seam stays disabled.

## Launch gate

Counsel review of all four pages and the consent text is required before public launch. The drafts in `docs/legal/` are outlines, not legal advice.
