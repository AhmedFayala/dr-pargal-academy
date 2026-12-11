# Spec 0004 — Backend requirements (adapted from the owner brief)

**Status:** Adopted as reference material by the owner on 2026-12-10; dispositions below are
reconciled at the Phase 1 exit gate (Increment 10, 2026-12-11). Every row carries exactly one
disposition; a row with an open obligation names its owner action and its gate.
**Source:** Owner brief of 2026-12-10, adopted as reference material with the three Increment 2 contract gaps.
**Sequencing:** `AGENTS.md` §Sequencing ruling — backend first, completely; the admin dashboard follows a separate owner-approved design phase.

## Status legend

| Status | Meaning |
|---|---|
| **Implemented** | In the contract, code, or database and covered by a test or a recorded live check |
| **Scheduled** | Assigned to a named increment; the decision or code lands there |
| **Deferred** | Not now; a measured trigger reopens it |
| **Rejected** | Not adopted; the reason and the condition to revisit are recorded |
| **Owner action** | Implemented in code but the live outcome depends on a credential or decision only the owner can supply |
| **Not applicable** | The obligation cannot apply to this system, with the reason recorded |

## Requirements

| # | Requirement | Status | Where / trigger |
|---|---|---|---|
| 1 | Non-enumerating register, login, resend, and reset-request responses | **Implemented** Increment 4 | Identical status and body for new and existing addresses (`services/api/src/auth/flows.test.ts`); timing Δ0.4 ms median at the exit gate (`services/api/src/auth/attack.test.ts`, `docs/verification/INCREMENT-4.md`) |
| 2 | `Idempotency-Key` on retryable writes with replay semantics | **Implemented** Increment 4 | Same key + same body replays the stored response; same key + different body returns `409 IDEMPOTENCY_CONFLICT`; 24 h TTL (`services/api/src/auth/routes.ts`, `params.ts`, flows suite) |
| 3 | Bounded pagination on list operations | **Implemented** Increment 5 | `limit` 1–100, default 20, opaque keyset cursor on `seq`, `nextCursor` (`GET /v1/entitlements`, `packages/contracts/src/entitlements.ts`) |
| 4 | Per-operation request body size limits | **Implemented** Increment 4 | `bodyLimit` 4/8/16 KiB per operation (`services/api/src/auth/routes.ts`, `entitlements/routes.ts`) |
| 5 | Password reset distinct from email verification | **Implemented** Increment 4 | 6-digit hashed verification code vs 32-byte single-use hashed reset token; all sessions revoked on confirm (ADR-0013, auth service + store) |
| 6 | Rate-limiting design decided before the auth increment, including whether a shared store beyond PostgreSQL is needed | **Split** — design decided and auth surfaces implemented Increment 4; authenticated API limits declared but not wired (KI-47) | GCRA on PostgreSQL measured at 19,824 ops/s against a 458/s hash ceiling; no second store (`docs/adr/0017-rate-limiting-and-login-abuse.md`, `services/api/src/auth/limiter.ts`). `LIMITS.apiUser`, `LIMITS.apiIp`, and `globalApiBucket` have no call site |
| 7 | Caching rules adopted, but no cache layer until measured | **Deferred**; rules adopted | No cache layer; PostgreSQL is the source of truth; auth and entitlement responses are `no-store`. Trigger: staging p95 read > 200 ms or DB CPU > 70% for 7 consecutive days |
| 8 | No Redis now | **Rejected** for Phase 1 | Reason: single API node, PostgreSQL present; a second store adds failure modes and operators. Revisit if measurement shows rate-limit or queue throughput beyond PostgreSQL |
| 9 | No replicas now | **Deferred** | Trigger: staging read saturation or an availability target the single primary cannot meet |
| 10 | No sharding now | **Deferred** | Trigger: single-primary data or throughput capacity exceeded; not expected in Phase 1 |
| 11 | No consistent hashing now | **Rejected** now | Reason: no multi-node cache or queue to place; the algorithm has no consumer |
| 12 | Argon2id parameters | **Implemented** Increment 4 | 19,456 KiB, t=2, p=1 in `services/api/src/auth/params.ts`, recorded with every hash; measured 8.7 ms median (`docs/verification/INCREMENT-4.md`) |
| 13 | Token hashing at rest | **Implemented in `auth_tokens`, contradicted in the outbox** | Refresh tokens, reset tokens, and verification codes are SHA-256 in `auth_tokens` (ADR-0013, `crypto.ts`); the live reset token and 6-digit code are also persisted in plaintext in `email_outbox.params` (KI-46) |
| 14 | Per-object authorization | **Implemented** Increment 5 for the student API; admin surface **Scheduled** Increment 6 | Every entitlement read checks the authenticated subject and is RLS-scoped; `docs/verification/INCREMENT-5.md` |
| 15 | Queue-backed email | **Implemented** Increment 4 (outbox + worker); transport selection Increment 9 | No inline provider call on the request path; `log` default, `brevo` opt-in (`services/worker/src/outbox.ts`, `brevo.ts`). Live delivery is an **Owner action** (row W29) |
| 16 | Circuit breakers and timeouts on external calls | **Implemented** | Breach check: 1.5 s timeout, circuit opens after 5 failures, fail-open with alert (`services/api/src/auth/limiter.ts`, `params.ts`); Brevo: 10 s `AbortSignal.timeout` (`services/worker/src/brevo.ts`) |
| 17 | Structured logs with request ids | **Implemented** Increment 9 | One JSON line per request with `request_id`, echoed in the response header and reused by the error line; query strings and headers never logged (`services/api/src/logging.ts`, ADR-0021) |
| 18 | EXPLAIN evidence for the five hottest queries | **Implemented** Increment 3 | `docs/verification/explain-increment-3.txt`; five plans use indexes |

## Brief v2 applicability matrix (2026-12-10)

The folded second engineering brief is applied item by item. A row is not left implicit: every
item is implemented, scheduled with an increment, deferred with a trigger, rejected with a reason,
or not applicable with a reason. Dispositions reconciled at the Phase 1 exit gate (2026-12-11).

| # | Brief v2 item | Status | Where / reason |
|---|---|---|---|
| V1 | PostgreSQL 18.7 schema per ADR-0005 plus consent, app config, audit, outbox | **Implemented** Increment 3 | 14 tables + `entitlement_access`; spec 0005 |
| V2 | Roles owner/migrator/app/readonly with least privilege | **Implemented** Increment 3 | `infra/postgres/bootstrap.sql`, migration 0002, ADR-0016 |
| V3 | Forward-only Drizzle migrations applied by a separate job | **Implemented** Increment 3 | `packages/db/src/migrate.ts`, drizzle-kit 0.31.11 |
| V4 | Apply-from-zero and idempotent re-run proven | **Implemented** Increment 3 | Integration test + CI steps; re-proven on staging at the gate deploy (5 applied, 0 pending) |
| V5 | No birth-date column anywhere | **Implemented** Increment 3 | Schema, `information_schema` test, repository guard (`tools/guards/src/no-birth-date.test.ts`) |
| V6 | Entitlement ledger append-only at the database level; app INSERT/SELECT only | **Implemented** Increment 3 | Grants + `app.deny_mutation` trigger (`0001_app_functions.sql`); denial tests |
| V7 | RLS default deny on every user-data table, explicit policies, audit query | **Implemented** Increment 3 | Migration 0002, RLS audit test (24 policies on 9 tables), ADR-0015 |
| V8 | App role for user A cannot read/insert/update/delete user B | **Implemented** Increment 3 | Denial matrix in `packages/db/src/database.test.ts` |
| V9 | Exempt tables named with a written reason | **Implemented** Increment 3 | `docs/security/database-hardening.md` |
| V10 | Indexes on every hot column | **Implemented** Increment 3 | 31 indexes/unique indexes; spec 0005 |
| V11 | `EXPLAIN (ANALYZE, BUFFERS)` for the five hottest queries with index usage | **Implemented** Increment 3 | `docs/verification/explain-increment-3.txt` |
| V12 | Unique constraints enforcing idempotency | **Implemented** Increment 3 | Ledger key, order key, provider event id, outbox dedupe key |
| V13 | Bounded list queries | **Implemented** Increment 5 | `limit` 1–100, opaque keyset cursor on `seq`; read index `(user_id, course_id, seq desc)` |
| V14 | Transactional outbox in the same transaction as the business row | **Implemented** Increments 3–4 | Transaction test; `claim_outbox`; worker loop |
| V15 | Idempotent outbox handlers, bounded retries with backoff and jitter | **Implemented** Increment 4 | `services/worker/src/outbox.ts`; formula in `docs/runbooks/outbox-dead-letter.md` |
| V16 | Dead-letter path with an owner and replay procedure | **Implemented** Increment 4 | `docs/runbooks/outbox-dead-letter.md`; transition executes in the worker |
| V17 | SBOM generated in CI and archived with a digest | **Implemented** Increment 3 | Trivy CycloneDX step + artifact + sha256 in the security workflow |
| V18 | Full git history secret-pattern scan and no secret file ever committed | **Implemented**; re-proven at the gate | gitleaks 8.30.1: 84 commits, no leaks (2026-12-11) |
| V19 | Auth model: asymmetric signing with `kid` and JWKS rotation plan | **Implemented** Increment 4 | ADR-0014; EdDSA + JWKS with 24 h overlap |
| V20 | Roles read outside the token | **Implemented** Increment 4 | ADR-0014; authorization from the database per request |
| V21 | Refresh bound to device | **Implemented** Increment 4 | ADR-0014; device id on the refresh record; mismatch revokes the session |
| V22 | Clock skew bound | **Implemented** Increment 4 | ADR-0014; 60 seconds (`CLOCK_SKEW_SECONDS`) |
| V23 | Admin session cookie flags | **Scheduled** Increment 6 | ADR-0014; `__Host-`, Secure, HttpOnly, SameSite=Strict; no admin surface before D1 |
| V24 | Flutter icon tooling | **Not applicable** | The client is Expo/React Native; no Flutter toolchain exists or is planned |
| V25 | Graphify impact before code; bounded static scanning with caps recorded | **Implemented** per increment; re-run at the gate | `docs/architecture/graphify/*`; scan caps recorded in `docs/verification/INCREMENT-10-GATE.md` §4 |
| V26 | One increment, PR only, green checks, migrations protected, context close | **Implemented** | PR and verification receipt per increment; AGENTS.md protected paths |

## Brief v3 applicability matrix (2026-12-10)

The folded third engineering brief is applied item by item, with the same rule as the v2 matrix:
every item is implemented, scheduled with a named increment, deferred with a trigger, rejected with
a reason, or not applicable with a reason. Items already covered by a v2 row are restated here only
where v3 adds a new obligation. Dispositions reconciled at the Phase 1 exit gate (2026-12-11).

| # | Brief v3 item | Status | Where / reason |
|---|---|---|---|
| W1 | Counters per account, per client, and per IP | **Implemented** Increment 4 | Key derivation is non-enumerating: the account key is the hash of the presented email, evaluated whether or not the account exists (`limiter.ts`) |
| W2 | Atomic counter operations (no read-then-write) | **Implemented** Increment 4 | GCRA in one `insert … on conflict do update … returning` statement on `rate_limit_buckets` |
| W3 | `429` with `Retry-After` | **Implemented** Increment 4 | `RATE_LIMITED` error code; `Retry-After` 1–3600 s derived from the database clock; attack suite asserts it |
| W4 | Global cap | **Split** Increment 4 | In-process auth bucket (50 auth/s) applied to auth and admin routes; the general 400/s `globalApiBucket` is declared but not wired (KI-47) |
| W5 | Decision on a shared store beyond PostgreSQL, with measured reasoning at our scale | **Implemented** ADR-0017 | 19,824 counter ops/s vs 458/s hash ceiling (43×). No second store; revisit trigger recorded |
| W6 | Cheap signals before expensive hashing | **Implemented** Increment 4 | Body limit → validation → IP → client → account → state → Argon2id (ADR-0017 item 6) |
| W7 | Dummy Argon2id verification so unknown accounts match known-account timing | **Implemented** Increment 4 | Dummy hash generated at boot with the same parameters; Δ0.4 ms median at the gate |
| W8 | Breached-password rejection at signup and password change (k-anonymity range check) | **Implemented** Increment 4 | 5-character SHA-1 prefix only, fail-open with alert, 1.5 s timeout and circuit breaker (`limiter.ts`); disabled on staging by configuration (`DPA_BREACH_CHECK=off`) because the staging host has no egress contract for that call |
| W9 | Password verification bounded to a fixed worker pool that rejects fast when saturated | **Implemented** Increment 4 | `DPA_ARGON2_WORKERS` default 4 (staging 2), 250 ms bounded wait then `429` |
| W10 | Rejection logging with reason codes | **Implemented** Increment 4 | Eleven reason codes, hashed subject, no credentials or addresses |
| W11 | Alerting on rejection rate | **Implemented** Increment 9 | `auth_rejections` signal (30 subjects / 15 min) in `infra/monitor/health_monitor.py`; delivery uses the approved email transport, with the journal + ledger as the P-C backup |
| W12 | Argon2id with recorded parameters | **Implemented** Increment 4 | 19,456 KiB / t=2 / p=1 measured at 8.7 ms median; recorded with each hash |
| W13 | Email verification: 6-digit code hashed, 15-minute TTL, five attempts | **Implemented** Increment 4 | `^\d{6}$`, SHA-256 at rest, single use (`params.ts`, auth service) |
| W14 | Password reset: long single-use hashed token, expiring, revoking all sessions | **Implemented** Increment 4, with two recorded defects | 32 random bytes base64url, SHA-256 in `auth_tokens`, 30-minute expiry, all sessions revoked on confirm. The plaintext delivery copy persists in `email_outbox.params` (KI-46) and confirm is a chain of independent transactions (KI-48) |
| W15 | EdDSA access tokens 10–15 minutes with `kid` and JWKS rotation overlap | **Implemented** Increment 4 | 15-minute lifetime, 24-hour key overlap, JWKS cached 5 minutes |
| W16 | Opaque rotating refresh bound to device; reuse revokes the family | **Implemented** Increment 4, with one recorded defect | `device_id` match required; sequential replay revokes the session family (attack suite). A concurrent rotation is not a compare-and-swap and can evade reuse detection (KI-49) |
| W17 | Roles read from the database, not the token | **Implemented** Increment 4 | Token carries identity and session only; a role change applies on the next request |
| W18 | 60-second clock skew bound | **Implemented** Increment 4 | `CLOCK_SKEW_SECONDS = 60` on `iat`, `nbf`, `exp` |
| W19 | Admin TOTP | **Implemented** in two parts | Secret storage and the verifier **Implemented** Increment 4; enrolment and enforcement **Scheduled** Increment 6 (no admin surface before D1) |
| W20 | `__Host-` cookie flags for the admin session | **Scheduled** Increment 6 | `__Host-dpa_admin`: Secure, HttpOnly, SameSite=Strict, Path=/, no Domain |
| W21 | CSRF protection | **Scheduled** Increment 6 | Double-submit token bound to the session; the student API is Bearer-only and carries no cookie |
| W22 | Step-up re-authentication for sensitive actions | **Scheduled** Increment 6 | Definition recorded: password + TOTP within 5 minutes before grant, refund, or role change |
| W23 | Consent record with version, time, IP, user agent, and text hash | **Implemented** Increment 4 | `consent_records` carries `policy_version`, `accepted_at`, `ip`, `user_agent`, `text_hash`; write path tested |
| W24 | Guardian seam present and flagged off | **Implemented** Increment 4 | `guardian_consents` exists; the seam is compiled but disabled by configuration, per the owner ruling |
| W25 | No birth date; a payload carrying `birthDate` is rejected | **Implemented** Increment 4 | No column exists (ADR-0011); strict object schemas reject unknown keys; test asserts `400 unrecognized_keys` |
| W26 | No user enumeration anywhere, identical body/status and comparable timing, proven with numbers | **Implemented** Increment 4; re-measured at the gate | ADR-0013 + ADR-0017 ordering; gate run: unknown 15.6 ms vs known-wrong 16.0 ms median (Δ0.4 ms, 2.5 %) |
| W27 | Attack the own code: 100 attempts vs login and reset, replay, expiry, cross-account token, tampered signature, expired token, revoked session, foreign object | **Implemented** Increment 4 | 12-row attack table in `docs/verification/INCREMENT-4.md`; re-run in the exit-gate suite |
| W28 | Email via transactional outbox and queue, retries, backoff with jitter, dead-letter; request returns immediately | **Implemented** Increment 4 | `email_outbox`, `claim_outbox`, worker retry loop; dead-letter runbook |
| W29 | SPF, DKIM, and DMARC recorded for the sending domain | **Owner action** — open | Brevo is unprovisioned: no account or API key exists. DMARC `p=quarantine` with Cloudflare reporting; SPF covers Cloudflare Email Routing only; no Brevo DKIM selector and no `brevo-code` record. Close-out procedure: `docs/verification/INCREMENT-9.md` §9. Gate: Brevo handover |
| W30 | Concurrency rule with a 50-concurrent-request test | **Implemented** Increment 5 | 50 same-key requests: one creation, 49 replays, one event, one audit row; 50-connection direct test; 50 distinct keys → 50 unique `seq` |
| W31 | Payments spec | **Scheduled** payment phase | Payment charging is a closed surface in Phase 1; the spec cannot precede the owner opening that phase |
| W32 | Platform decision recorded with a revisit trigger | **Implemented** | Node 26 + Hono + PostgreSQL on one node (ADR-0002, ADR-0003); revisit trigger: measured saturation or a second API node |
| W33 | Passkeys | **Deferred** | Trigger: Phase 3 mobile complete, or an explicit owner decision; no client integration exists before then |
| W34 | Graphify impact before code | **Implemented** per increment | Increment 3 receipt; repeated per increment; gate impact query recorded |
| W35 | Bounded static scanning with caps recorded | **Implemented** | Semgrep, Trivy, gitleaks, pnpm audit, shellcheck caps recorded in `docs/verification/INCREMENT-10-GATE.md` §4 |
| W36 | Auth may span two sessions; close at a PR boundary when context approaches the limit | **Process rule, followed** | Close-out updates STATE, handover, and the bank before stopping |

## Disposition counts (exit gate, 2026-12-11)

A "split" row is one whose Phase 1 obligation is implemented and whose remaining obligation belongs
to a later increment; it is counted separately so no row is double-counted.

| Matrix | Rows | Implemented | Split (remaining Scheduled) | Scheduled | Deferred | Rejected | Owner action | Not applicable |
|---|---|---|---|---|---|---|---|---|
| Requirements | 18 | 11 | 2 (row 6 API limits, row 14 admin surface) | 0 | 3 (7, 9, 10) | 2 (8, 11) | 0 | 0 |
| Brief v2 | 26 | 24 | 0 | 1 (V23) | 0 | 0 | 0 | 1 (V24) |
| Brief v3 | 36 | 28 | 2 (W4 API cap, W19 enrolment) | 4 (W20, W21, W22, W31) | 1 (W33) | 0 | 1 (W29) | 0 |
| **Total** | **80** | **63** | **4** | **5** | **4** | **2** | **1** | **1** |

63 + 4 + 5 + 4 + 2 + 1 + 1 = 80. No row is silently open: the single Owner-action row (W29)
names the missing credential, the gate it blocks, and the procedure that closes it; every
Scheduled and split row names its increment or its defect (KI-47 for the API limits).

## Standing constraints

- No Redis, no read replicas, no sharding, and no consistent hashing in Phase 1 unless the recorded trigger fires and the owner approves the change.
- No cache layer until the measured trigger above; caching rules may be cited, but no cache is built.
- The sequencing ruling in `AGENTS.md` is binding: backend increments finish before any frontend or design work, and the admin dashboard waits for the owner-approved design phase.
- Every deferred or rejected item is reopened by evidence, not by preference; the trigger and the measurement belong in the increment verification.

## Money discipline (recorded 2026-12-10 for the payment phase)

Charging stays closed in Phase 1; these rules are recorded now so no later code can drift from them.

1. **Integer minor units only.** Every amount is an integer count of piastres (`orders.amount_piastres`,
   `bigint`), never a float, never a decimal string, at every layer: API, database, reporting, client.
2. **The server computes every amount.** A client-supplied price or total is never trusted; the order
   amount derives from the server-side course price and the server-side order.
3. **Currency is an ISO-4217 code** (`EGP` default) with a check constraint; the pair
   `(amount, currency)` is what a provider call carries.
4. **Payment specification remains Scheduled (W31).** Spec 0004 cannot precede the owner opening the
   payment phase. This section records the arithmetic rules, not the provider flow.
5. **Payment events precede processing.** A provider webhook lands in `payment_events` with its unique
   provider event id before any ledger write (ADR-0005), and the ledger write will extend the append
   path with a system actor under its own ADR.
