# ADR-0006: Identity, sessions, and consent

**Status:** Accepted — owner ruling, 2026-12-10
**Date:** 2026-12-10
**Deciders:** Ahmed (Lead Architect), Hermes
**Superseded in part:** the birth-date clause by ADR-0011 (2026-12-10). Every other clause stands.

## Context

Registration is open to any age by owner ruling. The guardian-consent seam is built but disabled. The product must record explicit consent with version and timestamp and support data rights.

## Decision

- Passwords: Argon2id (`@node-rs/argon2`), minimum 12 characters, bundled common-password blocklist, rate-limited login.
- Email verification: 6-digit code, hashed at rest, 15-minute TTL, maximum 5 attempts, non-enumerating responses.
- Access token: EdDSA JWT, 15 minutes. Refresh token: opaque 32 bytes, SHA-256 stored, rotating with reuse detection, 30 days.
- Device binding: app-generated UUID in `expo-secure-store`; server records device metadata; admin can reset.
- Admin: password + TOTP mandatory; `__Host-` session cookie; CSRF double-submit; step-up TOTP for refunds, grants, and key rotation.
- Registration records consent: policy version, timestamp, IP, user agent, and the exact text hash. Guardian consent table exists but the feature flag `minors_enabled` is false.
- Data rights: access, correction, deletion, and export are designed in; v1 may fulfil them through an audited admin workflow before self-service endpoints.
- Minimal data: email, password hash, ~~birth date (for age handling)~~ *(superseded by ADR-0011: no birth date)*, device metadata, IP (security retention), progress, payment references. No analytics SDK in the student app.

## Alternatives rejected

| Alternative | Reason |
|---|---|
| Third-party identity provider | Data processor, cost, and lock-in for a small student base |
| Long-lived JWT | No revocation |
| Magic-link-only auth | Weaker mobile UX and email deliverability dependency |
| Guardian consent enforced at launch | Owner ruled registration open; seam built disabled and legal review is pre-launch |

## Consequences

- Every registration has an auditable consent record.
- A future guardian-consent feature enables without a schema rewrite.
- Data-rights requests are traceable and auditable.

## Evidence

- Proposal §3.5, §3.4.
- Owner ruling 2026-12-10.
