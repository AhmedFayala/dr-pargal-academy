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
| 18 | EXPLAIN evidence for the five hottest queries | **Scheduled** Increment 3 | Select the five after the schema lands; capture `EXPLAIN (ANALYZE, BUFFERS)` in the increment verification |

## Standing constraints

- No Redis, no read replicas, no sharding, and no consistent hashing in Phase 1 unless the recorded trigger fires and the owner approves the change.
- No cache layer until the measured trigger above; caching rules may be cited, but no cache is built.
- The sequencing ruling in `AGENTS.md` is binding: backend increments finish before any frontend or design work, and the admin dashboard waits for the owner-approved design phase.
- Every deferred or rejected item is reopened by evidence, not by preference; the trigger and the measurement belong in the increment verification.
