# Spec 0004 — Backend requirements (adapted from the owner brief)

**Status:** Adopted as reference material by the owner on 2026-12-10; statuses below are maintained with each increment.
**Source:** Owner brief of 2026-12-10, adopted as reference material with the three Increment 2 contract gaps.
**Sequencing:** `AGENTS.md` §Sequencing ruling — backend first, completely; the admin dashboard follows a separate owner-approved design phase.

## Status legend

| Status | Meaning |
|---|---|
| **Implemented** | In the contract and covered by tests today |
| **Scheduled** | Assigned to a named increment; the decision or code lands there |
| **Deferred** | Not now; a measured trigger reopens it |
| **Rejected** | Not adopted; the reason and the condition to revisit are recorded |

## Requirements

| # | Requirement | Status | Where / trigger |
|---|---|---|---|
| 1 | Non-enumerating register, login, resend, and reset-request responses | **Implemented** in the contract (ADR-0013, tests); timing equalisation **Scheduled** Increment 4 | `packages/contracts/src/contract.test.ts`; dummy-hash verification in Increment 4 |
| 2 | `Idempotency-Key` on retryable writes with replay semantics | **Implemented** in the contract; storage and replay **Scheduled** Increment 4 | `x-error-code: IDEMPOTENCY_CONFLICT`; key store in Increment 4 |
| 3 | Bounded pagination on list operations | **Implemented** (`limit` 1–100, default 20, opaque keyset cursor on `seq`, `nextCursor`; enforcement + tests in Increment 5) | `GET /v1/entitlements`; `packages/contracts/src/entitlements.ts` |
| 4 | Per-operation request body size limits | **Implemented** in the contract (`x-max-body-bytes`); middleware **Scheduled** Increment 4 | 4/8/16 KiB classes per operation |
| 5 | Password reset distinct from email verification | **Implemented** in the contract and spec (ADR-0013); token storage **Scheduled** Increment 4 | Long hashed single-use reset token vs 6-digit code |
| 6 | Rate-limiting design decided before the auth increment, including whether a shared store beyond PostgreSQL is needed | **Decided** in ADR-0017 (2026-12-10); implementation **Scheduled** Increment 4 | `docs/adr/0017-rate-limiting-and-login-abuse.md`; PostgreSQL counters measured at 19,824 ops/s against a 458/s hash ceiling; no store beyond PostgreSQL |
| 7 | Caching rules adopted, but no cache layer until measured | **Deferred**; rules adopted now | No cache layer; PostgreSQL is the source of truth; auth and entitlement responses are `no-store`. Trigger: staging p95 read > 200 ms or DB CPU > 70% for 7 consecutive days |
| 8 | No Redis now | **Rejected** for Phase 1 | Reason: single API node, PostgreSQL present; a second store adds failure modes and operators. Revisit if measurement shows rate-limit or queue throughput beyond PostgreSQL |
| 9 | No replicas now | **Deferred** | Trigger: staging read saturation or an availability target the single primary cannot meet |
| 10 | No sharding now | **Deferred** | Trigger: single-primary data or throughput capacity exceeded; not expected in Phase 1 |
| 11 | No consistent hashing now | **Rejected** now | Reason: no multi-node cache or queue to place; the algorithm has no consumer |
| 12 | Argon2id parameters | **Scheduled** Increment 4 | Record parameters and a benchmark; baseline OWASP: m=19 MiB, t=2, p=1 (or m=46 MiB, t=1, p=1); final values with measured login latency |
| 13 | Token hashing at rest | **Implemented** as policy in ADR-0013; implementation **Scheduled** Increment 4 | Refresh tokens SHA-256; reset tokens SHA-256; verification codes SHA-256; never plaintext |
| 14 | Per-object authorization | **Implemented** Increment 5 (entitlements); the admin surface follows in Increment 6 | One API owns authorization; RLS is defense in depth; every entitlement read checks the authenticated subject and is RLS-scoped |
| 15 | Queue-backed email | **Scheduled** Increment 4 | Transactional outbox + worker; no inline provider call on the request path; Brevo first |
| 16 | Circuit breakers and timeouts on external calls | **Scheduled** Increment 4 (Brevo) and Increment 9 (monitoring); rule adopted now | Every external call has a timeout, bounded retry, and an open-circuit state; no unbounded waits |
| 17 | Structured logs with request ids | **Partially implemented**: JSON error logs and contract `requestId`; request-id middleware **Scheduled** Increment 4 | One id per request, attached to logs and error envelopes |
| 18 | EXPLAIN evidence for the five hottest queries | **Implemented** Increment 3 | `docs/verification/explain-increment-3.txt`; five plans use indexes |

## Brief v2 applicability matrix (2026-12-10)

The folded second engineering brief is applied item by item. A row is not left implicit: every
item is implemented, scheduled with an increment, deferred with a trigger, rejected with a reason,
or not applicable with a reason.

| # | Brief v2 item | Status | Where / reason |
|---|---|---|---|
| V1 | PostgreSQL 18.7 schema per ADR-0005 plus consent, app config, audit, outbox | **Implemented** Increment 3 | 14 tables + `entitlement_access`; spec 0005 |
| V2 | Roles owner/migrator/app/readonly with least privilege | **Implemented** Increment 3 | `infra/postgres/bootstrap.sql`, migration 0002, ADR-0016 |
| V3 | Forward-only Drizzle migrations applied by a separate job | **Implemented** Increment 3 | `packages/db/src/migrate.ts`, drizzle-kit 0.31.11 |
| V4 | Apply-from-zero and idempotent re-run proven | **Implemented** Increment 3 | integration test + CI steps |
| V5 | No birth-date column anywhere | **Implemented** Increment 3 | schema, information_schema test, repository guard |
| V6 | Entitlement ledger append-only at the database level; app INSERT/SELECT only | **Implemented** Increment 3 | grants + `deny_mutation` trigger + denial tests |
| V7 | RLS default deny on every user-data table, explicit policies, audit query | **Implemented** Increment 3 | migration 0002, RLS audit test, ADR-0015 |
| V8 | App role for user A cannot read/insert/update/delete user B | **Implemented** Increment 3 | denial matrix in `database.test.ts` |
| V9 | Exempt tables named with a written reason | **Implemented** Increment 3 | `docs/security/database-hardening.md` |
| V10 | Indexes on every hot column | **Implemented** Increment 3 | 31 indexes/unique indexes; spec 0005 |
| V11 | `EXPLAIN (ANALYZE, BUFFERS)` for the five hottest queries with index usage | **Implemented** Increment 3 | `docs/verification/explain-increment-3.txt` |
| V12 | Unique constraints enforcing idempotency | **Implemented** Increment 3 | ledger key, order key, provider event id, outbox dedupe key |
| V13 | Bounded list queries | **Implemented** Increment 5 | `limit` 1–100, opaque keyset cursor on `seq`; the read index `(user_id, course_id, seq desc)` supports the page |
| V14 | Transactional outbox in the same transaction as the business row | DB mechanism **Implemented** Increment 3; worker **Scheduled** Increment 4 | transaction test; `claim_outbox` |
| V15 | Idempotent outbox handlers, bounded retries with backoff and jitter | **Scheduled** Increment 4 | Worker owns the retry loop; formula recorded in the dead-letter runbook |
| V16 | Dead-letter path with an owner and replay procedure | **Implemented** as procedure Increment 3 | `docs/runbooks/outbox-dead-letter.md`; transition executes in Increment 4 |
| V17 | SBOM generated in CI and archived with a digest | **Implemented** Increment 3 | Trivy CycloneDX step + artifact + sha256 in the security workflow |
| V18 | Full git history secret-pattern scan and no secret file ever committed | **Implemented** Increment 3 | gitleaks 27 commits, 0 leaks; filename audit; verification receipt |
| V19 | Auth model: asymmetric signing with `kid` and JWKS rotation plan | **Decision** Increment 3; implementation **Scheduled** Increment 4 | ADR-0014 |
| V20 | Roles read outside the token | **Decision** Increment 3; implementation **Scheduled** Increment 4 | ADR-0014; authorization from the database per request |
| V21 | Refresh bound to device | **Decision** Increment 3; implementation **Scheduled** Increment 4 | ADR-0014; device id on the refresh record |
| V22 | Clock skew bound | **Decision** Increment 3; implementation **Scheduled** Increment 4 | ADR-0014; 60 seconds |
| V23 | Admin session cookie flags | **Decision** Increment 3; implementation **Scheduled** Increment 6 | ADR-0014; `__Host-`, Secure, HttpOnly, SameSite=Strict |
| V24 | Flutter icon tooling | **Not applicable** | The client is Expo/React Native; no Flutter toolchain exists or is planned |
| V25 | Graphify impact before code; bounded static scanning with caps recorded | **Implemented** Increment 3 | `docs/architecture/graphify/increment-3-impact.md`; graphify budget 2000 tokens |
| V26 | One increment, PR only, green checks, migrations protected, context close | **Implemented** Increment 3 | PR and verification receipt; AGENTS.md protected paths updated |

## Brief v3 applicability matrix (2026-12-10)

The folded third engineering brief is applied item by item, with the same rule as the v2 matrix:
every item is implemented, scheduled with a named increment, deferred with a trigger, rejected with
a reason, or not applicable with a reason. Items already covered by a v2 row are restated here only
where v3 adds a new obligation.

| # | Brief v3 item | Status | Where / reason |
|---|---|---|---|
| W1 | Counters per account, per client, and per IP | **Decided** ADR-0017; implementation **Scheduled** Increment 4 | Key derivation is non-enumerating: the account key is the hash of the presented email, evaluated whether or not the account exists |
| W2 | Atomic counter operations (no read-then-write) | **Decided** ADR-0017; **Scheduled** Increment 4 | GCRA in one `insert … on conflict do update … returning` statement on `rate_limit_buckets` |
| W3 | `429` with `Retry-After` | **Decided** ADR-0017; contract change **Scheduled** Increment 4 | `RATE_LIMITED` error code; `Retry-After` 1–3600 s derived from the database clock |
| W4 | Global cap | **Decided** ADR-0017; **Scheduled** Increment 4 | Two layers: in-process token bucket (50 auth/s, 400 general/s) over the bounded verification pool |
| W5 | Decision on a shared store beyond PostgreSQL, with measured reasoning at our scale | **Implemented** ADR-0017 | Measured: counter 19,824 ops/s vs 458/s hash ceiling (43×). No second store. Revisit trigger recorded |
| W6 | Cheap signals before expensive hashing | **Scheduled** Increment 4 | ADR-0017 item 6: body limit → validation → IP → client → account → state → Argon2id |
| W7 | Dummy Argon2id verification so unknown accounts match known-account timing | **Scheduled** Increment 4 | ADR-0017 item 7; dummy hash generated at boot with the same parameters |
| W8 | Breached-password rejection at signup and password change (k-anonymity range check) | **Scheduled** Increment 4 | ADR-0017 item 11; 5-character SHA-1 prefix only, fail-open with alert, 1.5 s timeout and circuit breaker |
| W9 | Password verification bounded to a fixed worker pool that rejects fast when saturated | **Scheduled** Increment 4 | ADR-0017 item 8; `DPA_ARGON2_WORKERS` default 4, 250 ms bounded wait then `429` |
| W10 | Rejection logging with reason codes | **Scheduled** Increment 4 | ADR-0017 item 13; eleven reason codes, hashed subject, no credentials or addresses |
| W11 | Alerting on rejection rate | **Rule defined now; transport Scheduled** Increment 9 | Thresholds in ADR-0017 item 14; counters are emitted in Increment 4, delivery uses the approved email alerting |
| W12 | Argon2id with recorded parameters | **Working point decided** ADR-0017; final parameters **Scheduled** Increment 4 | 19 MiB / t=2 / p=1 measured at 8.7 ms median; recorded with each hash |
| W13 | Email verification: 6-digit code hashed, 15-minute TTL, five attempts | Contract **Implemented** (ADR-0013); storage **Scheduled** Increment 4 | `^\d{6}$`, SHA-256 at rest, single use |
| W14 | Password reset: long single-use hashed token, expiring, revoking all sessions | Contract **Implemented** (ADR-0013); implementation **Scheduled** Increment 4 | 32 random bytes base64url, SHA-256 at rest, 30-minute expiry, all sessions revoked on confirm |
| W15 | EdDSA access tokens 10–15 minutes with `kid` and JWKS rotation overlap | **Decided** ADR-0014; **Scheduled** Increment 4 | 15-minute lifetime, 24-hour key overlap, JWKS cached 5 minutes |
| W16 | Opaque rotating refresh bound to device; reuse revokes the family | **Decided** ADR-0014; **Scheduled** Increment 4 | `device_id` match required; reuse detection revokes the session family |
| W17 | Roles read from the database, not the token | **Decided** ADR-0014; **Scheduled** Increment 4 | Token carries identity and session only; a role change applies on the next request |
| W18 | 60-second clock skew bound | **Decided** ADR-0014; **Scheduled** Increment 4 | `CLOCK_SKEW_SECONDS = 60` on `iat`, `nbf`, `exp` |
| W19 | Admin TOTP | **Scheduled in two parts** | Secret storage and the verifier **Increment 4**; enrolment and enforcement **Increment 6** (no admin surface before D1) |
| W20 | `__Host-` cookie flags for the admin session | **Decided** ADR-0014; **Scheduled** Increment 6 | `__Host-dpa_admin`: Secure, HttpOnly, SameSite=Strict, Path=/, no Domain |
| W21 | CSRF protection | **Decided** ADR-0014; **Scheduled** Increment 6 | Double-submit token bound to the session; the student API is Bearer-only and carries no cookie |
| W22 | Step-up re-authentication for sensitive actions | **Scheduled** Increment 6 | Definition recorded: password + TOTP within 5 minutes before grant, refund, or role change |
| W23 | Consent record with version, time, IP, user agent, and text hash | Schema **Implemented** Increment 3; write path **Scheduled** Increment 4 | `consent_records` carries `policy_version`, `accepted_at`, `ip`, `user_agent`, `text_hash` |
| W24 | Guardian seam present and flagged off | Schema **Implemented** Increment 3; disabled seam **Scheduled** Increment 4 | `guardian_consents` exists; the seam is compiled but disabled by configuration, per the owner ruling |
| W25 | No birth date; a payload carrying `birthDate` is rejected | **Implemented** | No column exists (ADR-0011); strict object schemas reject unknown keys; an Increment 4 test asserts the rejection |
| W26 | No user enumeration anywhere, identical body/status and comparable timing, proven with numbers | Contract **Implemented**; timing **Scheduled** Increment 4 | ADR-0013 plus ADR-0017 ordering; the receipt records the measured timing delta |
| W27 | Attack the own code: 100 attempts vs login and reset, replay, expiry, cross-account token, tampered signature, expired token, revoked session, foreign object | **Scheduled** Increment 4 | Full suite with outputs in `docs/verification/INCREMENT-4.md`, including the block point and log line |
| W28 | Email via transactional outbox and queue, retries, backoff with jitter, dead-letter; request returns immediately | Table and claim **Implemented** Increment 3; worker **Scheduled** Increment 4 | `email_outbox`, `claim_outbox`; the retry formula is in `docs/runbooks/outbox-dead-letter.md` |
| W29 | SPF, DKIM, and DMARC recorded for the sending domain | **Scheduled** Increment 7 | Needs the real sending domain and Cloudflare DNS; development sends to a local sink, so no record exists to verify before then |
| W30 | Concurrency rule with a 50-concurrent-request test | **Implemented** Increment 5 | 50 same-key requests: one creation, 49 replays, one event, one audit row; 50-connection direct test; 50 distinct keys → 50 unique `seq`; evidence in `docs/verification/INCREMENT-5.md` |
| W31 | Payments spec | **Scheduled** payment phase | Payment charging is a closed surface in Phase 1; the spec cannot precede the owner opening that phase |
| W32 | Platform decision recorded with a revisit trigger | **Implemented** | Node 26 + Hono + PostgreSQL on one node (ADR-0002, ADR-0003); revisit trigger: measured saturation of the single node or a second API node |
| W33 | Passkeys | **Deferred** | Trigger: Phase 3 mobile complete, or an explicit owner decision; no client integration exists before then |
| W34 | Graphify impact before code | **Implemented** per increment | Increment 3 receipt; Increment 4 repeats the impact query before any auth code |
| W35 | Bounded static scanning with caps recorded | **Implemented** | Semgrep, Trivy, and gitleaks caps recorded in each verification receipt |
| W36 | Auth may span two sessions; close at a PR boundary when context approaches the limit | **Process rule, followed** | Close-out updates STATE, handover, and the bank before stopping |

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
