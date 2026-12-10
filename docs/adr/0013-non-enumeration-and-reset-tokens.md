# ADR-0013: Non-enumerating auth responses and reset-token separation

**Status:** Proposed — adopted when the owner approves the amended Increment 2 pull request
**Date:** 2026-12-10
**Deciders:** Ahmed (Lead Architect), Hermes
**Relates to:** ADR-0006 (identity, sessions, consent), ADR-0011 (no birth date), ADR-0012 (contract pipeline), spec 0003

## Context

The Increment 2 contract exposed three weaknesses:

1. `POST /v1/auth/register` returned `201` with a session for a new email and `409 EMAIL_TAKEN` for an existing one, which lets an unauthenticated caller test whether an address has an account. Login signalled `EMAIL_NOT_VERIFIED` independently of the password check, which can reveal account state. Password reset had no endpoint at all, so a reset flow would have been improvised later.
2. Reset and email verification were not separated. ADR-0006 defines a 6-digit email-verification code with a 15-minute TTL and five attempts; a 6-digit reset secret would be brute-forceable and would conflate two different authorities.
3. Retryable writes, list bounds, and request sizes were unspecified, leaving idempotency and resource limits to implementation drift.

Enumeration is not only a response-body problem: response timing can also distinguish an existing account (password hash work) from a missing one (no hash work). The contract can remove the body/status signal now; timing equalisation is an implementation obligation of the auth increment.

## Decision

1. **Registration is non-enumerating.** `POST /v1/auth/register` always returns `202` with the identical body `{ "status": "accepted" }`, whether the email is new or already registered. A verification email is sent only when appropriate. No session is issued at registration; the session is issued by `POST /v1/auth/email/verify` after the code is accepted.
2. **Resend and reset-request are non-enumerating.** `POST /v1/auth/email/resend` and `POST /v1/auth/password-reset/request` always return the same `202 { "status": "accepted" }`; neither returns `404` or an account-state error.
3. **Login stays generic.** Wrong password and unknown email both return `401 INVALID_CREDENTIALS` with the same envelope. `403 EMAIL_NOT_VERIFIED` is returned only after the password has been verified, so a caller without the correct password learns nothing about account existence. The operation description states this.
4. **Timing protection is an implementation requirement of Increment 4.** The auth handler performs the same password-hash work for unknown accounts (a dummy Argon2id verification) and bounds the response-time difference; the verification record states the measured delta. This ADR records the requirement now; it is not implemented in the contract increment.
5. **Email verification uses a short code.** Six digits, hashed at rest, 15-minute TTL, maximum five attempts, single use. The code schema is `^\d{6}$` and only the email-verification endpoint accepts it.
6. **Password reset uses a long single-use token.** At least 32 random bytes encoded as base64url (43–128 characters, pattern `^[A-Za-z0-9_-]{43,128}$`), stored only as a SHA-256 hash, single use, 30-minute expiry, invalidated by use or by a password change. `POST /v1/auth/password-reset/confirm` accepts the token plus the new password, returns `204`, and revokes all sessions. An invalid, expired, or reused token returns `422 INVALID_RESET_TOKEN`.
7. **No reset token is ever a 6-digit code and no verification code is ever a reset token.** Contract tests assert each schema rejects the other's format.
8. **Retryable writes accept `Idempotency-Key`.** Every `POST` operation documents an optional `Idempotency-Key` header (16–128 characters). The same key with the same body within 24 hours returns the stored response; the same key with a different body returns `409 IDEMPOTENCY_CONFLICT`. Storage and replay are implemented in Increment 4.
9. **Lists are bounded and paginated.** `GET /v1/entitlements` takes `limit` (1–100, default 20) and an opaque `cursor`, and returns `nextCursor: string | null`. The consent-requirements response is a fixed bounded set (maximum 10), not a collection endpoint.
10. **Every body-bearing operation states its limit.** `x-max-body-bytes` is emitted per operation (4 KiB small, 8 KiB medium, 16 KiB large); the API enforces it in Increment 4.

## Alternatives rejected

| Alternative | Reason |
|---|---|
| Keep `409 EMAIL_TAKEN` | Directly confirms account existence to an unauthenticated caller |
| Return `200` with a session for both new and existing emails | Cannot issue a valid session for an existing account; would leak through the token |
| Return `404` on reset request for unknown emails | Enumeration by status |
| Use one 6-digit code for both verification and reset | Brute-forceable as a reset secret and conflates two authorities |
| Long reset token for email verification | Poor mobile UX; the code is typed from email |
| Rely on rate limiting alone for enumeration | Rate limiting reduces volume but does not remove the signal |
| Defer timing equalisation to Phase 2 | The auth increment is when the password path is written; retrofitting constant-work behaviour is harder |
| Required `Idempotency-Key` on every write | Breaks simple clients and older app builds; optional with documented semantics is sufficient |

## Consequences

- The registration client flow gains one step: register → receive code → verify → session. The mobile and admin clients must implement it in their increments.
- `EMAIL_TAKEN` is removed from the error union and catalogs; the `error.*` coverage test enforces the removal.
- Password reset has its own endpoints and token type; the 6-digit code remains verification-only.
- The API must store idempotency records and hashed tokens in Increment 4; the contract fixes the semantics now.
- Timing equalisation adds a dummy hash verification per unknown-account login; the cost is measured in Increment 4.

## Evidence

- `packages/contracts/src/auth.ts`, `errors.ts`, `operations.ts`
- `packages/contracts/src/contract.test.ts` (non-enumeration, reset/code separation, idempotency, bounds)
- `packages/contracts/openapi.v1.json` (18 paths; `x-max-body-bytes`; `Idempotency-Key`)
- `docs/specs/0003-increment-2-contracts.md`, `docs/specs/0004-backend-requirements.md`
