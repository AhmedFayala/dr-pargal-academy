# Spec 0007 — Owner first-enrolment (task 3, first half)

**Status:** Implemented for staging — owner action pending
**Date:** 2026-12-15
**Authority:** Owner task 3 approval (first half), ADR-0025, ADR-0024, spec 0006

## Scope

Prepare exactly one active owner row and one locked placeholder, and expose a gate-bound,
single-use, short-lived first-enrolment page. No password is set and no TOTP is enrolled by
the agent; live acceptance testing is task 4.

## Requirements

| ID | Requirement | Acceptance |
|---|---|---|
| EN-01 | One active owner row for the owner's alert address, role `admin`, with the unusable sentinel hash and no confirmed TOTP | DB row assertion; login cannot succeed |
| EN-02 | One reserved owner row for Mohamed on the `.invalid` placeholder, `role='admin'`, `status='disabled'`, no credential, no token | DB row assertion; eligibility rejects disabled |
| EN-03 | Enrolment endpoints require the verified Access gate identity and a token bound to that owner | 403 without gate; 403 with another owner's identity; tests |
| EN-04 | Token stored only as SHA-256, single-use atomically, expires (default 30 min), token in URL fragment only | tests: expired/replayed refused; DB hash check |
| EN-05 | Owner sets own password (12–128, breach check) and enrols own TOTP via locally rendered QR in the gated page | end-to-end DB-backed test; no secret in logs |
| EN-06 | Completion is one transaction: consume token, confirm `admin_totp`, set password, audit `admin.enrolment.completed`; no session | test; audit row; login works afterwards |
| EN-07 | No email, password, TOTP secret, token, or URI in any log or report | log capture test; report review |
| EN-08 | Gate policy unchanged (one policy, one email, zero service tokens); health/monitors/landing/staging unchanged | live checks in verification |

## Out of scope

Setting/resetting the owner's password, enrolling his TOTP, enabling Mohamed, changing the
Access gate, production, removing the synthetic seed, live acceptance mutations.
