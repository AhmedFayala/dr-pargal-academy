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
| 3 | Bounded pagination on list operations | **Implemented** in the contract (`limit` 1–100, default 20, opaque cursor, `nextCursor`); enforcement **Scheduled** Increment 5 | `GET /v1/entitlements` |
| 4 | Per-operation request body size limits | **Implemented** in the contract (`x-max-body-bytes`); middleware **Scheduled** Increment 4 | 4/8/16 KiB classes per operation |
| 5 | Password reset distinct from email verification | **Implemented** in the contract and spec (ADR-0013); token storage **Scheduled** Increment 4 | Long hashed single-use reset token vs 6-digit code |
| 6 | Rate-limiting design decided before the auth increment, including whether a shared store beyond PostgreSQL is needed | **Scheduled**: ADR before Increment 4 | Decision record required before auth code; candidates: PostgreSQL fixed/sliding window on the single API node vs external store |
| 7 | Caching rules adopted, but no cache layer until measured | **Deferred**; rules adopted now | No cache layer; PostgreSQL is the source of truth; auth and entitlement responses are `no-store`. Trigger: staging p95 read > 200 ms or DB CPU > 70% for 7 consecutive days |
| 8 | No Redis now | **Rejected** for Phase 1 | Reason: single API node, PostgreSQL present; a second store adds failure modes and operators. Revisit if measurement shows rate-limit or queue throughput beyond PostgreSQL |
| 9 | No replicas now | **Deferred** | Trigger: staging read saturation or an availability target the single primary cannot meet |
| 10 | No sharding now | **Deferred** | Trigger: single-primary data or throughput capacity exceeded; not expected in Phase 1 |
| 11 | No consistent hashing now | **Rejected** now | Reason: no multi-node cache or queue to place; the algorithm has no consumer |
| 12 | Argon2id parameters | **Scheduled** Increment 4 | Record parameters and a benchmark; baseline OWASP: m=19 MiB, t=2, p=1 (or m=46 MiB, t=1, p=1); final values with measured login latency |
| 13 | Token hashing at rest | **Implemented** as policy in ADR-0013; implementation **Scheduled** Increment 4 | Refresh tokens SHA-256; reset tokens SHA-256; verification codes SHA-256; never plaintext |
| 14 | Per-object authorization | **Scheduled** Increment 5 (entitlements) and the admin increment | One API owns authorization; no RLS in v1 (ADR-0005); every object read checks the authenticated subject |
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
| V13 | Bounded list queries | Contract **Implemented**; enforcement **Scheduled** Increment 5 | `limit` 1–100, opaque cursor; the DB index supports the page |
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

## Standing constraints

- No Redis, no read replicas, no sharding, and no consistent hashing in Phase 1 unless the recorded trigger fires and the owner approves the change.
- No cache layer until the measured trigger above; caching rules may be cited, but no cache is built.
- The sequencing ruling in `AGENTS.md` is binding: backend increments finish before any frontend or design work, and the admin dashboard waits for the owner-approved design phase.
- Every deferred or rejected item is reopened by evidence, not by preference; the trigger and the measurement belong in the increment verification.
