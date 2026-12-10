# ADR-0014: Auth model — asymmetric signing, JWKS rotation, and device-bound refresh

**Status:** Proposed — adopted when the owner approves the Increment 3 pull request; implementation lands in Increment 4
**Date:** 2026-12-10
**Deciders:** Ahmed (Lead Architect), Hermes
**Relates to:** ADR-0006 (identity, sessions, consent), ADR-0013 (non-enumeration and reset tokens), spec 0004

## Context

ADR-0006 fixed the broad shape: EdDSA access token with a 15-minute lifetime and an opaque
rotating refresh token. The second engineering brief adds requirements that ADR-0006 does not
state precisely enough to implement safely:

- asymmetric signing with a `kid` header and a JWKS rotation plan;
- authorization roles read outside the token, from the database, per request;
- refresh bound to the device that obtained it;
- a bound on clock skew;
- explicit cookie flags for the admin session.

Without these, a stolen access token carries stale roles, a rotated key breaks every verifier at
once, a refresh token can be replayed from another device, and an admin cookie can be weakened by
a careless default.

## Decision

1. **Algorithm.** Access tokens are EdDSA (Ed25519) JWTs signed with a private key held only by
   the API process. `alg` must be `EdDSA`; `none`, `HS*`, and algorithm confusion are rejected.
2. **Claims.** The token carries `iss`, `aud`, `sub` (user id), `sid` (session id), `iat`, `exp`,
   and `jti`. It carries no roles, permissions, entitlements, email, or personal data. A role
   change or entitlement change takes effect on the next request without waiting for token expiry.
3. **Key identifiers and JWKS.** Every token has a `kid`. The public keys are served as a JWKS
   document from the API (`GET /.well-known/jwks.json`, no authentication, cacheable for 5
   minutes). The private key is loaded from `DPA_ACCESS_TOKEN_PRIVATE_KEY`; the public key from
   `DPA_ACCESS_TOKEN_PUBLIC_KEY`. Keys are never generated in CI and never committed.
4. **Rotation plan.** Two keys overlap: the new key signs immediately, the old key remains in the
   JWKS for verification until `max(access token lifetime, refresh lifetime bound)` plus skew has
   elapsed for tokens already issued. Operational rule: publish the new key, switch signing, keep
   the old public key for 24 hours, then remove it. A rollback re-points signing at the old key,
   which is still published during the overlap. Rotation is a runbook action, not a deploy.
5. **Authorization outside the token.** Every request resolves the subject from `sub` and `sid`,
   then reads `users.status` and the derived entitlement from the database. Roles for the admin
   surface are read from the database per request. No authorization decision trusts a token claim
   other than identity and session.
6. **Refresh bound to device.** A refresh record stores `device_id` (the app-generated UUID in
   `expo-secure-store`), a SHA-256 hash of the opaque 32-byte token, the session id, expiry, and
   reuse state. A refresh must present the same `device_id`; a mismatch revokes the session and
   returns `401 INVALID_CREDENTIALS`. Rotation is single-use with reuse detection: presenting an
   already-rotated token revokes the whole session family.
7. **Clock skew bound.** Verifiers accept at most **60 seconds** of skew on `iat`, `nbf`, and
   `exp`. A token issued more than 60 seconds in the future is rejected. The constant is
   `CLOCK_SKEW_SECONDS = 60`, recorded in code and tests; no unbounded leeway.
8. **Admin session cookie.** The admin surface uses `__Host-dpa_admin`: `Secure`, `HttpOnly`,
   `SameSite=Strict`, `Path=/`, no `Domain` attribute, 12-hour idle and 24-hour absolute lifetime.
   CSRF protection is a double-submit token bound to the session. The cookie is never used by the
   student API.
9. **Verification cache.** Verifiers cache the JWKS by `kid` for at most 5 minutes and refresh on
   an unknown `kid` once; a second unknown `kid` fails closed. This bounds key-rotation latency
   without making every request fetch the JWKS.

## Alternatives rejected

| Alternative | Reason |
|---|---|
| HS256 shared secret | Every verifier can mint tokens; rotation requires redistributing the secret; asymmetric signing gives verification-only holders |
| Roles or entitlements inside the token | Stale authorization until expiry; revocation waits 15 minutes; the database is already authoritative |
| Long-lived access token | No revocation; a stolen token outlives the session |
| Refresh token not bound to a device | A copied refresh token is usable from any device; binding gives a detectable mismatch and a revocation trigger |
| Unbounded clock skew | Widens the replay window and hides clock faults |
| `SameSite=None` admin cookie | Unnecessary cross-site exposure for a same-site admin surface |
| Rotating keys by redeploy only | Every verifier breaks at once; the overlap and JWKS plan makes rotation routine |

## Consequences

- Increment 4 implements key loading, JWKS, `kid` selection, skew checks, device binding, refresh
  reuse detection, and the admin cookie flags. This ADR fixes the contract before the code.
- `DPA_ACCESS_TOKEN_PRIVATE_KEY` and `DPA_ACCESS_TOKEN_PUBLIC_KEY` become required runtime
  configuration; `.env.example` already names them.
- The offline signing-key copies remain the owner's action; they are the same custody class as the
  APK signing key and are not stored in the repository.
- A key rotation runbook is owed before the first rotation; the 24-hour overlap is the tested
  procedure.

## Evidence

- Owner brief v2 (2026-12-10), item 5.
- ADR-0006, ADR-0013, spec 0004.
- `docs/runbooks/database-operations.md` for custody-adjacent database roles; the auth runbook
  lands with Increment 4.
