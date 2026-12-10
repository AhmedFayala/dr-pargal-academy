# ADR-0017: Rate limiting, store choice, and login-abuse resistance

**Status:** Accepted — adopted by the owner-approved merge of PR #14 (`2b4d5d5`); implementation landed in Increment 4, merged as `f506570` (PR #15)
**Date:** 2026-12-10
**Deciders:** Ahmed (Lead Architect), Hermes
**Relates to:** ADR-0003 (deployment topology), ADR-0013 (non-enumerating auth responses),
ADR-0014 (auth model), spec 0004 (requirements 6, 8, 12, 16)

## Context

Spec 0004 requirement 6 requires the rate-limiting design to be decided, in its own record, before
any auth code is written. Requirement 8 rejects Redis for Phase 1; the owner brief v3 adds the
remaining abuse controls that a limiter alone does not provide: cheap signals before expensive
hashing, a dummy hash for unknown accounts, breached-password rejection, a bounded hashing pool,
and rejection logging with alerting.

The relevant topology is fixed: one API node (`myai`, 8 vCPU, 15,430 MiB), one PostgreSQL 18.7
primary, no second API process, no cache layer (spec 0004 rows 7–11). Every auth endpoint is
unauthenticated, and every accepted password attempt costs an Argon2id verification — the most
expensive operation in the system. An unprotected endpoint therefore converts a cheap request flood
into CPU and memory exhaustion.

Non-enumeration (ADR-0013) constrains the design: a limiter that behaves differently for a known
and an unknown address reintroduces the account-existence signal that the contract removed.

## Decision

1. **Three counter dimensions, all always evaluated.** Every auth request is measured against a
   per-account key, a per-client key, and a per-IP key, in that order of cost.
   - **Account.** `acct:` + SHA-256 of the lowercased presented email, evaluated whether or not the
     account exists. Keying on the presented address (not on a resolved user id) is what keeps the
     limiter non-enumerating: an unknown address accrues the same counter and earns the same `429`.
   - **Client.** `client:` + SHA-256 of the request's `device.deviceId` when the body carries one
     (register, login). The device id is client-declared and spoofable; it is a cost signal, never
     an authorization signal.
   - **IP.** `ip:` + the client address resolved by the trusted-proxy rule in item 9.
   A request is rejected if **any** dimension is exhausted. Rejection reason codes name the
   dimension that fired, and the response body does not.
2. **Algorithm: GCRA (leaky bucket as a single theoretical-arrival-time row).** One row per key
   holds `tat` and `updated_at`. Admission is one statement:

   ```sql
   insert into rate_limit_buckets (scope, subject_hash, tat, updated_at)
   values ($1, $2, clock_timestamp() + $3::interval, clock_timestamp())
   on conflict (scope, subject_hash) do update
     set tat = greatest(rate_limit_buckets.tat, clock_timestamp()) + $3::interval,
         updated_at = clock_timestamp()
   returning tat, clock_timestamp() as now;
   ```

   The handler allows the request when the returned `tat` is at or before `now + burst_tolerance`,
   and otherwise answers `429` with `Retry-After = ceil((tat − now − burst_tolerance) / 1s)`,
   clamped to 1–3600 seconds. The decision uses the database clock from the same statement, so
   application clock skew cannot widen or close the window.
3. **Atomicity.** There is no read-then-write anywhere in the limiter. The increment and the
   decision inputs come from one statement, so two concurrent requests cannot both see the same
   remaining budget. The row is mutated even when the request is denied — denials are pressure and
   must be counted.
4. **No shared store beyond PostgreSQL.** PostgreSQL *is* the shared store: it is already the
   single coordination point, already backed up, already credentialed, and already in the request
   path. Measured on this host (table below): the atomic counter sustains **19,824 ops/s** across
   4,000 keys at 0.404 ms, while the password-verification pool it protects saturates at **~458
   verifications/s**. The limiter therefore runs at **2.3 % of its capacity when hashing is fully
   saturated**; a second store cannot move a bottleneck that sits two orders of magnitude above it.
   Revisit trigger: sustained limiter load above 60 % of measured capacity (≈11,900 ops/s), limiter
   p95 above 5 ms, or a measured need for cross-region coordination. A second API node does **not**
   trigger a revisit — the store is already shared.
5. **Global caps in two layers.** A per-process concurrency cap (item 8) bounds expensive work; a
   per-process token bucket bounds total admission at **50 auth requests/s with 100 burst** and
   **400 general requests/s with 800 burst**. The global *rate* bucket is deliberately a single row
   and is therefore the one contended key: measured at **3,958 ops/s** (2.02 ms) under 8-way
   contention, still ~8.6× the hash ceiling and ~80× the chosen 50/s global auth cap. The global cap
   is enforced in process, not by a database round trip per request, so the contended row is not on
   the hot path.
6. **Ordering: cheap signals before expensive work.** The handler evaluates, in order: body-size
   limit → schema validation → IP counter → client counter → account counter → account state
   (locked, disabled, unverified) → Argon2id. No request reaches Argon2id without passing every
   earlier gate, so a flood of malformed or rate-limited requests costs one database round trip and
   no hashing.
7. **Dummy verification for unknown accounts.** When the account key resolves to no user, the
   handler still performs one Argon2id verification against a dummy hash generated at process start
   with the **same parameters** as real hashes, then answers `401 INVALID_CREDENTIALS`. This makes
   the unknown-account path perform the same memory and time work as a known account with a wrong
   password. The dummy hash is generated at boot rather than embedded as a literal so a parameter
   change can never silently desynchronise the two paths.
8. **Bounded verification pool.** All Argon2id work runs through a fixed-size pool of
   `DPA_ARGON2_WORKERS` (default **4**, sized as `min(4, floor(vCPU / 2))`). A request waits at most
   **250 ms** for a slot; if no slot frees in that window the request is rejected immediately with
   `429 RATE_LIMITED` and `Retry-After: 1`. Saturation therefore becomes a fast, uniform rejection
   with a bounded queue, not unbounded latency and a memory spike. Worst-case pool memory is
   `workers × memoryCost`: 76 MiB at the working point below, 184 MiB at the heavier baseline.
9. **Client address resolution.** The per-IP counter trusts the socket address by default. A
   forwarded address is used only when the request originates from the loopback tunnel origin
   (`127.0.0.1`) **and** the header is the one the tunnel sets (`CF-Connecting-IP`); otherwise the
   header is ignored. Without this rule a client can choose its own limiter key.
10. **Argon2id is the only password KDF.** `Algorithm: Argon2id, version 0x13`, parameters recorded
    with the hash. The working point for Increment 4 is **m = 19 MiB, t = 2, p = 1** (measured
    8.7 ms median / 23.6 ms p95 here); `m = 46 MiB, t = 1, p = 1` (13.3 ms) is the fallback if the
    measured login p95 leaves headroom. Final values are recorded with the Increment 4 login-latency
    measurement. The pool size in item 8 is derived from the measured value, never assumed.
11. **Breached-password rejection by k-anonymity.** At registration and at password reset, the
    presented password is SHA-1 hashed and the **first five hex characters only** are sent to
    `https://api.pwnedpasswords.com/range/{prefix}` with `Add-Padding: true`; the returned suffixes
    are compared locally. A positive match rejects the password with `422 PASSWORD_BREACHED`. Only
    the five-character prefix leaves the host and no account identifier accompanies it; SHA-1 is
    used here as a public lookup index, not as a security function. Timeout 1,500 ms, one retry,
    circuit opens after five consecutive failures; **the check fails open** (registration and reset
    continue) and the event is logged and alerted, because a third party must not be able to deny
    registration. This is an authorized external send with a fixed, minimal payload.
12. **Limits are recorded, not improvised.** Initial values, all per subject, all tunable by a code
    constant with a recorded change:

    | Surface | Account | Client | IP |
    |---|---|---|---|
    | Login (failures) | 5 / 15 min, then exponential backoff to 1 h | 20 / 15 min | 20 / 15 min |
    | Register | n/a | 5 / h | 5 / h |
    | Email verify | 5 attempts (record) | 30 / h | 30 / h |
    | Email resend | 3 / 15 min | 10 / h | 10 / h |
    | Reset request | 3 / 15 min | 10 / h | 10 / h |
    | Reset confirm | 5 / token | 20 / h | 20 / h |
    | Refresh | 60 / h per session | 300 / h | n/a |
    | Authenticated API | 300 / min, burst 100 | n/a | 600 / min |
13. **Rejection logging with reason codes.** Every rejection writes one structured JSON line:
    `{level:"warn", msg:"auth_rejected", reason, dimension, subject_hash:<8 hex>, request_id}`.
    Reason codes: `rate_limited_ip`, `rate_limited_client`, `rate_limited_account`,
    `account_locked`, `invalid_credentials`, `email_unverified`, `token_invalid`, `token_expired`,
    `password_breached`, `pool_saturated`, `breach_check_unavailable`. No email, password, token,
    or full address is logged; the full address stays in the limiter row and `audit_log` only.
    A `rate_limit_rejections_total{reason}` counter is emitted per code.
14. **Alerting on rate.** Alert when any reason exceeds **200 rejections/min for 5 minutes**, when a
    single reason exceeds **50/min** for 5 minutes, when the breach-check circuit is open, or when
    pool saturation exceeds **10 % of auth requests over 5 minutes**. The counters and log lines are
    produced in Increment 4; the delivery transport is the email alerting approved for Increment 9,
    so until then the threshold is recorded and the signals are emitted.
15. **Retention.** Limiter rows are disposable. A sweep in the worker deletes rows with
    `updated_at < now() − 24 h` in bounded batches (1,000 rows per pass, every 10 minutes). The
    table is never part of a backup contract and may be truncated at any time; the cost of loss is
    one burst window of tolerance.
16. **Contract change.** `429` with `RATE_LIMITED` and a `Retry-After` header is added to every auth
    operation and to the authenticated API. No `X-RateLimit-*` quota headers are exposed: a client
    does not need remaining budget, and publishing it lets an attacker pace precisely.

## Measurement

Environment: this host (`myai`, 8 vCPU, 15,430 MiB), `postgres:18.7` dev container on
`127.0.0.1:55432` (the same image and version the project pins), Node 26.12.0,
`@node-rs/argon2` 2.2.2. Grades are OBSERVED; they describe this host and this dev topology, and no
production deployment exists to measure.

| Measurement | Method | Result |
|---|---|---|
| Atomic counter, 4,000 keys | `pgbench -c 8 -j 4 -T 15 -f counter.sql` | **19,824 tps**, 0.404 ms avg, 0 failed |
| Atomic counter, 4,000 keys, 4 clients | `pgbench -c 4 -j 2 -T 15` | 10,956 tps, 0.365 ms avg, 0 failed |
| Atomic counter, single hot row (worst case) | `pgbench -c 8 -j 4 -T 10` fixed subject | 3,958 tps, 2.021 ms avg, 0 failed |
| Argon2id m=19 MiB, t=2, p=1 | 15 hashes + 15 verifies, single process | hash 8.7 ms median / 23.6 ms p95; verify 8.4 / 16.6 ms; dummy 9.7 ms |
| Argon2id m=46 MiB, t=1, p=1 | same | hash 13.3 / 34.2 ms; verify 12.4 / 25.5 ms |
| Argon2id m=12 MiB, t=3, p=1 | same | hash 6.6 / 8.2 ms; verify 6.3 / 6.6 ms |
| Verification ceiling, 4 workers | derived from measured median | **458/s** at 19 MiB; 300/s at 46 MiB; 602/s at 12 MiB |

The counter-to-hash ratio (19,824 / 458 ≈ 43×) is the whole argument against a second store. The
p95 spread on Argon2id (8.7 → 23.6 ms) is host noise on a shared 8-vCPU guest and is why the pool,
not the latency, is the control that bounds CPU.

## Alternatives rejected

| Alternative | Reason |
|---|---|
| Redis or another store for counters | Measured counter capacity is 43× the hash ceiling it protects; a second store adds a failure domain, a credential, a backup obligation, and an operator for no throughput gain (confirms spec 0004 row 8) |
| In-process counters only | Lost on restart, not shared across processes, and a restart hands every attacker a fresh budget; the store is already shared and cheap |
| Fixed window with `count` per row | Simplest statement, but admits up to 2× the limit across a window boundary and needs a second read for a sliding approximation; GCRA gives smooth limiting in the same one statement |
| Sliding log (one row per attempt) | Unbounded growth under exactly the load it exists to absorb; the table becomes the attack surface |
| Rate-limit only at the edge (Cloudflare) | No per-account or per-session dimension, no access to the presented email, and no application reason codes; edge rules are a complement, not the control |
| Require client-supplied `Idempotency-Key` as the limiter key | Optional in the contract (ADR-0013); an attacker simply omits it |
| Reject unknown-account logins fast (no dummy hash) | Timing distinguishes registered from unregistered addresses, reintroducing the enumeration signal ADR-0013 removed |
| Unlimited hashing concurrency | Argon2 at 19 MiB per concurrent call turns request volume into memory pressure; memory is the first resource to fail, and failure is ungraceful |
| Fail closed when the breach-check API is down | Makes a third party a denial-of-service lever against registration; fails open with logging and alerting instead |
| Embed a fixed dummy hash literal | Silent desynchronisation when parameters change; generating at boot makes the parameter match structural |
| Publish remaining quota headers | Lets an attacker pace to the exact limit with no client need served |

## Consequences

- Increment 4 adds table `rate_limit_buckets` (`scope`, `subject_hash`, `tat`, `updated_at`,
  primary key `(scope, subject_hash)`) in a new forward-only migration, with an index on
  `updated_at` for the sweep. It has no user subject and is added to the exempt list in
  `docs/security/database-hardening.md` with the reason "limiter state, not user data".
- The contract gains `429 RATE_LIMITED` and `Retry-After` on the auth surface; the generated
  OpenAPI document and client are regenerated, never hand-edited.
- `DPA_ARGON2_WORKERS` and `DPA_RATE_LIMIT_PEPPER` join `.env.example`; the pepper is a runtime
  secret and never enters the repository.
- Breach checking introduces one external dependency with a bounded timeout, a circuit breaker, and
  a documented fail-open behaviour that the verification receipt must exercise (API forced
  unavailable, registration still succeeds, event logged).
- The limiter is deliberately not part of the authorization model: it shapes cost, it does not
  grant or deny access to any object.
- Registration and reset now perform an outbound HTTPS call when reachable; the privacy policy
  (ADR-0010, legal item) must state that a five-character password-hash prefix is sent to a public
  breach corpus. That statement is a pre-launch legal item, recorded now so it is not missed.
- The global auth cap of 50/s bounds the whole system's password throughput well below the 458/s
  hash ceiling; the intentional headroom absorbs bursts and leaves CPU for the rest of the API.

## Evidence

- `docs/specs/0004-backend-requirements.md` requirements 6, 8, 12, 16 and the brief v3 matrix
- ADR-0013 (non-enumeration, idempotency, body limits), ADR-0014 (auth model), ADR-0003 (topology)
- Measurement harness and raw output: retained in the session receipt `docs/verification/INCREMENT-4.md`;
  commands and numbers reproduced in the table above
