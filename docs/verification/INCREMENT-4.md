# Verification receipt — Increment 4 auth

**Date/time:** 2026-12-10 20:10 UTC / 22:10 Africa/Cairo
**Model / provider:** deepseek-ai/DeepSeek-V4.1-Flash-1017 / custom
**Host:** MyAi (Ubuntu 26.04.1 LTS, kernel 7.0.0-43, 8 vCPU, 15,430 MiB)
**Branch:** `feat/phase1-increment4-auth` (from `main` at `51a8c42`)
**Gate:** `pnpm check` exit 0 — naming, docs, contracts, build, boundaries, typecheck, lint, tests
**Environment:** disposable PostgreSQL 18.7 container on `127.0.0.1:55432`; no staging or production deployment exists

## Claim ledger

| Claim | Grade | Evidence |
|---|---|---|
| The cold start read AGENTS, STATE, SESSION-HANDOFF, ADR index and ran `verify-state.sh` | VERIFIED-OBS | `verify-state: PASS`, SHA `51a8c42`, dirty 0 |
| ADR-0017 was written before any auth code | VERIFIED-OBS | commit order: ADR PR #14 precedes the Increment 4 branch |
| PostgreSQL counters are ~43× the password-hash ceiling at this scale | VERIFIED-OBS | `pgbench` 19,824 tps vs measured 458 hashes/s; ADR-0017 measurement table |
| Four auth tables, RLS on both user-subject tables, four narrow definer seams | VERIFIED-OBS | migration 0003; `database.test.ts` RLS audit `unprotected=0` with 9 protected tables |
| 129 tests pass across 15 files | VERIFIED-OBS | `pnpm check`, package totals below |
| Unknown-account and wrong-password logins cost the same work | VERIFIED-OBS | three post-fix runs, 30 samples/case: Δ0.5 / 0.3 / 0.0 ms (4.2 / 2.5 / 0.0 %); earlier 17.5 % asymmetry found and closed |
| 100 login attempts block at the 6th with a recorded reason code | VERIFIED-OBS | attack suite output, verbatim below |
| Registration is non-enumerating in status and body | VERIFIED-OBS | flows suite: identical body for new and existing email, resend, reset |
| Production behaviour | NOT APPLICABLE | No deployment exists; every number is host-local |

## Test counts (observed)

| Package | Tests | Notes |
|---|---|---|
| `services/api` | **36** | unit 14, flows 8, attack 7, app 3, shutdown 4 |
| `packages/db` | 21 | database integration (roles, RLS, migrations, denial matrix) |
| `packages/contracts` | 29 | includes the per-key unknown-field mapping |
| `packages/contracts-gen` | 17 | OpenAPI snapshot and artifact digests |
| `tools/guards` | 7 | no-birth-date, UI guard, naming canary |
| `packages/i18n` | 6 | `ar`/`en` key parity, including the new error key |
| `packages/config` | 5 | listener config |
| `packages/core` | 4 | domain invariants |
| `packages/design-tokens` | 4 | light/dark token parity |
| **Total** | **129 / 15 files** | was 100 / 13 files before this increment |

## Attack suite output (verbatim)

```
{"suite":"login-bruteforce","attempts":100,"authorized_failures":5,"rate_limited":95,
 "first_429_at_attempt":6,"rejection_log_lines":100,
 "sample":{"level":"warn","msg":"auth_rejected","reason":"invalid_credentials",
           "subject_hash":"7ec36faa","lockout_seconds":180}}

{"suite":"reset-bruteforce","attempts":100,"invalid_token":20,"rate_limited":80,
 "first_429_at_attempt":21,"retry_after_seconds":180}

{"suite":"timing","samples_per_case":30,
 "unknown_account_ms":{"median":12.4,"p95":14.4},
 "known_account_wrong_password_ms":{"median":11.9,"p95":13.3}}
```

### Timing — corrected record

The first published number for this run was **0.6 ms / 4.9 %**. A later run of the same
suite measured **2.5 ms / 17.5 %**, which exposed two defects in that claim, not in the code path
alone:

1. The 4.9 % figure was a single favourable sample of a noisy host-local measurement.
2. The difference was **systematic, not noise**: the unknown-account path performed one fewer
   database statement than the wrong-password path (no `penalise` call), making an unknown address
   measurably *cheaper*. A faster rejection for an address that does not exist is itself an
   enumeration signal.

Both are fixed. The unknown path now charges the same penalty, so both paths issue the same
statements. Three post-fix runs:

| Run | Unknown median | Known-wrong median | Delta |
|---|---|---|---|
| 1 | 12.4 ms | 11.9 ms | **0.5 ms (4.2 %)** |
| 2 | 12.0 ms | 11.7 ms | **0.3 ms (2.5 %)** |
| 3 | 11.8 ms | 11.8 ms | **0.0 ms (0.0 %)** |

The sign is now correct as well: unknown is equal or marginally *slower*, never faster. The
assertion bound was tightened from 25 % to **15 %**, which is ~3.5× the observed headroom and still
fails the 17.5 % asymmetry that slipped through before.

Rejection lines carry `reason`, `dimension`, `subject_hash` (8 hex), and `request_id` only — the
suite asserts the line has no `email` and no `password` field.

## What the suite exercises

| Attack | Result |
|---|---|
| 100 wrong-password logins | 5 × `401`, then `429` from attempt 6; `Retry-After` present |
| 100 reset-token guesses | 20 × `422` (invalid token), 80 × `429`; first `429` at 21 |
| Refresh replay (rotated token presented again) | `401`; the whole session family is revoked, verified by the next refresh also failing |
| Refresh from a different device | `401`; the legitimate device is then refused too (session revoked) |
| Tampered signature | `401` |
| `alg: none` token | `401` |
| Expired access token (minted 1 h in the past) | `401` |
| Expired session row with a matching hash | `401` |
| Revoked session (after logout) | `401` |
| Cross-account refresh token with the other account's device | `401` |
| Another user's rows under RLS | 0 rows visible to a foreign subject |
| `birthDate` in a register payload | `400`, `details[0].path = "birthDate"`, `code = unrecognized_keys` |
| Idempotent replay (same key, same body) | identical `202` body; exactly one user row created |
| Idempotent reuse (same key, different body) | `409 IDEMPOTENCY_CONFLICT` |

## Design points implemented

- **Argon2id** m=19 MiB, t=2, p=1 over a `VerificationPool` of 4 workers with a 250 ms bounded
  wait; saturation returns `429 RATE_LIMITED` instead of unbounded latency. A boot-generated dummy
  hash gives unknown accounts the same work.
- **Access tokens**: EdDSA, `kid` in the header, 15-minute lifetime, no roles or personal data in
  the payload, JWKS served from `/.well-known/jwks.json` with a 24-hour previous-key overlap and a
  60-second skew bound (tests pin exactly 60 s accepted, 61 s rejected).
- **Refresh**: opaque 32-byte token, stored only as SHA-256, device-bound, single use; presenting a
  rotated token revokes the family (`previous_refresh_hash` resolves so reuse is *detectable*
  rather than silently unknown).
- **Rate limiting**: GCRA in one statement per key, three dimensions (account/client/IP), keys
  derived non-enumerating (hash of the presented email, never a resolved user id).
- **Session context**: `withSubject` sets `app.user_id` with `set_config(..., true)` inside a
  transaction, so a pooled connection can never carry a subject into the next request.
- **Email**: the request path only inserts into `email_outbox`; the worker claims with
  `claim_outbox`, retries with exponential backoff plus jitter (15 s → 6 h cap), and dead-letters
  after `max_attempts`.
- **Breach check**: SHA-1 prefix (5 hex) only, `Add-Padding`, 1.5 s timeout, circuit opens after 5
  consecutive failures, **fails open** and records `breach_check_unavailable`.
- **Admin**: password + mandatory TOTP, `__Host-dpa_admin` cookie (`Secure`, `HttpOnly`,
  `SameSite=Strict`, `Path=/`, no `Domain`), CSRF token derived by HMAC over the session id.

## Artifacts and digests

| Artifact | Path | SHA-256 |
|---|---|---|
| Migration 0003 | `packages/db/migrations/0003_curious_sumo.sql` | `67569ddc5b3a0f832587dd98f2f5ab293d5fddaeff9e8b836aaa1da4aa7a7888` |
| Schema | `packages/db/src/schema.ts` | `a94f12af3833ea3f81b05a532a833e32c89fd47b7a1c18dced710934ed31a7f5` |
| Crypto | `services/api/src/auth/crypto.ts` | `574a1b8821a8dba02d1793eb7dd2619d558f962edaba443a701a2ee13c634086` |
| Limiter | `services/api/src/auth/limiter.ts` | `48cb4c09362be8302c1a015029bfc8a9c948902777b7e88444358bd05d0aa95f` |
| Service | `services/api/src/auth/service.ts` | `ab9f3dcc1ea0aeb373488d9b4ac7b35cd19396649915c4e7ce2577f7146e97d0` |
| Routes | `services/api/src/auth/routes.ts` | `cadb8c7dfe57ffb7bc951847acdc5faa93379590491827f7a01ef3a6c70b79b6` |
| OpenAPI v1 | `packages/contracts/openapi.v1.json` | `eb122dfc05230eac849ea4483c9c792942e29a53aca491c8a947d3d9cbbce770` |
| Generated client | `packages/contracts/src/generated/openapi.ts` | `ea0b8a87f8f3fe48335b1f64632a7f519394b2b03a59636777f47cb8f67c282f` |

## Deviations from the written plan — owner ratification requested

1. **Four pre-auth seams, not one.** ADR-0015 item 5 says "one controlled pre-auth seam". Login,
   refresh, reset-confirm, and registration each need a read or write that exists before any subject
   does. Each seam is `SECURITY DEFINER`, owned by the migrator, `search_path` pinned, granted only
   to `dpa_app`. The alternative — disabling RLS on `auth_sessions` and `auth_tokens` — would remove
   the second layer from the two tables that hold credentials. Recorded in
   `docs/security/database-hardening.md`.
2. **Verify requires an `x-device-id` header.** `EmailVerificationRequest` carries no device field,
   and a session without a device cannot be refreshed. The route fails loudly (`400`) rather than
   issuing an unrefreshable session. Contract fix belongs in Increment 5.
3. **Idempotent replay of a session-issuing operation re-issues an equivalent session** (rotation,
   no stored token) instead of replaying a stored secret. Storing a 30-day refresh token in the
   idempotency table for 24 hours would outlive its own safety.
4. **Admin TOTP is split**: secret storage and the verifier ship here; enrolment UI and enforcement
   land with the admin surface in Increment 6 (recorded as W19 in spec 0004).
5. **Lockout shape.** A failed login charges one GCRA interval; once the 5-per-15-minute budget is
   spent, further failures escalate 15 min → 30 → 60 (capped). The ADR line reads "5 / 15 min, then
   exponential backoff to 1 h", which this matches exactly.

## Not verified

- No staging or production deployment; no TLS, no real ingress, no Cloudflare Tunnel.
- The breach-check **fail-open path** is unit-tested with a fake fetch; it has not been exercised
  against the live `api.pwnedpasswords.com` endpoint, and no real password was ever sent.
- Email delivery is the log transport only. The Brevo transport, SPF/DKIM/DMARC records, and a real
  send are Increment 7 (recorded as W29).
- Admin TOTP enrolment, step-up re-authentication, and CSRF enforcement beyond logout are
  Increment 6.
- RLS under concurrent load is not measured; the denial matrix is single-session.
- The 50-concurrent-request test is Increment 5 (recorded as W30).
- Strix static review remains blocked on the downed local endpoint and is owed at the Phase 1 exit
  gate.
- Timing numbers are host-local under turbo test load; they compare two code paths, not a production
  latency baseline. The measured delta varies by run (0.0–0.5 ms post-fix); the assertion bounds it
  at 15 % of the larger median rather than asserting an exact value.

## Open risks

- **Argon2 parameters are the OWASP working point, not a measured optimum.** p95 was 23.6 ms in the
  standalone benchmark and the API-level p95 is ~12–13 ms under test load; Increment 5 should
  re-measure at the login endpoint before locking m=19 MiB for launch.
- **`findUserByEmail` returns the password hash to the API process.** Necessary for verification,
  but it means an API compromise yields hashes. Acceptable with Argon2id; noted rather than hidden.
- **Pepper rotation** invalidates every rate-limit key at once (a one-window amnesty). Recorded as an
  operational note in `.env.example`; a rotation runbook is still owed.
- **Idempotency records hold a JSON body for generic operations.** They never hold a token, but a
  body could carry personal data; the 24-hour TTL is the bound.

## Next action

Owner review of PR #14 (ADR-0017) and the Increment 4 pull request. Increment 5 (entitlement ledger
and the 50-concurrent-request test) starts only after both are approved and merged.
