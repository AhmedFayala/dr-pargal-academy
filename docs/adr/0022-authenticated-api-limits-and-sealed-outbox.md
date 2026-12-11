# ADR-0022: Authenticated API rate limiting and sealed outbox parameters

**Status:** Accepted — merged as `3c8efe3` via PR #27 (owner-approved 2026-12-11)
**Date:** 2026-12-11
**Deciders:** Ahmed (Lead Architect), Hermes
**Relates to:** ADR-0013 (reset tokens), ADR-0014 (refresh rotation), ADR-0017 (rate limiting), ADR-0021 (logging and alerting), spec 0004 rows 6/13, W4/W14/W16, KI-46–KI-49

## Context

The Phase 1 exit-gate security review (`docs/verification/INCREMENT-10-GATE.md` §7.2) found four
MEDIUM defects that contradicted accepted ADRs:

1. The live password-reset token and the 6-digit verification code were stored in plaintext in
   `email_outbox.params`, a table the app role reads and that is never purged (KI-46).
2. `LIMITS.apiUser`, `LIMITS.apiIp`, and `globalApiBucket` were declared but never applied, so a
   single verified account could loop `GET /v1/entitlements` (KI-47).
3. Reset confirmation ran as six independent transactions with an unconditional token consume
   (KI-48).
4. Refresh rotation was an unconditional `UPDATE`, so a concurrent refresh forked the session and
   escaped reuse detection (KI-49).

The owner accepted the gate as conditional, declined a waiver, and authorized Increment 11 to close
these four defects with attack tests.

## Decision

1. **Seal outbox parameters at rest.** The whole `params` object is encrypted with AES-256-GCM under
   `DPA_KEY_KEK` (32 bytes, base64, supplied inline or via `_FILE`), with a random 96-bit IV per
   message and `email_outbox:<template>` as additional authenticated data. The worker opens the
   payload before rendering; an unauthenticated payload is dead-lettered, never sent. The API and
   worker refuse to start without a valid key; there is no plaintext fallback. Dedupe keys use the
   token row id, never the secret.
2. **Apply the authenticated-API limiter.** Both student entitlement reads consume the per-user and
   per-IP GCRA policies and the in-process global bucket before the handler query. A rejection is
   `429 RATE_LIMITED` with `Retry-After`, now declared on both operations in the contract.
3. **Apply a reset as one transaction.** A conditional `UPDATE … WHERE consumed_at IS NULL …
   RETURNING id` gates the password write, token invalidation, session revocation, and audit row;
   zero rows means the token was already used or expired, answered `422 INVALID_RESET_TOKEN`.
4. **Rotate refresh tokens by compare-and-swap.** `UPDATE … WHERE id = $sid AND refresh_hash =
   $presented AND revoked_at IS NULL RETURNING id`; zero rows is treated as reuse and revokes the
   family, so concurrent use of one token succeeds at most once.

## Alternatives rejected

- **Store an opaque reference instead of encrypting.** The token is hashed in `auth_tokens`, so the
  worker could not recover the plaintext it must email without a second plaintext store; the
  reference moves the problem rather than solving it.
- **Encrypt only the secret fields.** A partial envelope leaves the shape of the payload in the
  table and invites a future field to be added outside the seal; sealing the whole object makes the
  rule structural.
- **Per-process token bucket only for the API limit.** It does not survive multiple workers or a
  restart and gives no per-user accounting; PostgreSQL GCRA is already measured at ~43× the needed
  throughput (ADR-0017).
- **Advisory-lock or serializable transaction for refresh rotation.** A compare-and-swap is one
  statement, needs no lock ordering, and fails closed; serializable adds retry logic for no gain.
- **Accept a plaintext row for legacy messages.** Fail closed: an unsealed payload is a defect, and
  a dead-letter is visible whereas a silent plaintext send is not.

## Consequences

- A deployment must hold `DPA_KEY_KEK` in the managed secret store; losing it makes pending outbox
  rows undeliverable (they can be re-issued by a new request). Key rotation requires draining the
  outbox first; the key id is not yet stored per row, which is recorded as a follow-up.
- The two entitlement reads now cost one extra limiter statement per request.
- A reuse race revokes the whole family, including the request that won the race; that is the
  intended theft-detection semantics, not a regression.
- Contract snapshot and generated client change (429 added to two operations).

## Evidence

`docs/verification/INCREMENT-11.md`: each attack test fails on the pre-fix commit and passes after,
with the four defects mapped to KI-46–KI-49.
