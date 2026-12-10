# Verification receipt — Increment 5 entitlement ledger

**Date:** 2026-12-10 (Africa/Cairo).
**Branch:** `feat/phase1-increment5-entitlements-r2`, based on `main` `b4fd0b4`.
**Status:** merged as `4608385` via PR #18 (squash, 2026-12-10T20:43:35Z) under written owner approval. No deployment.
**ADRs:** ADR-0018 (new), ADR-0015 (§Amendment, owner-ratified four pre-auth seams).
**Spec:** 0004 rows 3, 14, W30 updated to Implemented.

## Claim ledger

| Claim | Grade | Evidence |
|---|---|---|
| `entitlement_events.seq` is a database-assigned, unique, immutable total order | **OBSERVED** | `pg_attribute.attidentity = 'a'`, `attnotnull = true` (db test `the ledger order is database-assigned…`); `count(distinct seq) = 50` for 50 concurrent inserts |
| Access is derived from events, never a mutable flag | **OBSERVED** | `entitlement_access` view only; no `has_access` column exists; reconciliation compares an independent re-derivation |
| 50 concurrent requests for one unit create exactly one event | **OBSERVED** | 1 × `201`, 49 × `200`, one `eventId`, one ledger row, one audit row, reconciliation `ok` |
| A duplicate idempotency key returns the original result and writes nothing | **OBSERVED** | SQL probe: second call `inserted = f`, `seq = 5`, row count 1 |
| Concurrent grant and revoke ordering is deterministic | **OBSERVED** | 50 distinct keys → 50 unique seqs; view = max-seq event = pure reference; 6,565-case permutation property test |
| The admin gate is inside the inserting statement (no check-then-write) | **SOURCE-DERIVED** | `packages/db/migrations/0004_bored_skaar.sql`, `INSERT … SELECT … FROM users WHERE role='admin' AND status='active' … ON CONFLICT DO NOTHING` |
| The append function is definer-only, path-pinned, granted to `dpa_app` only | **OBSERVED** | db test: `prosecdef = true`, `proconfig ∋ search_path=public, pg_temp`, `dpa_readonly` execute = false |
| Pagination is keyset on `seq` and stable while new events arrive | **OBSERVED** | 25 grants → 10/10/5 pages, disjoint union 25, page 2 unchanged after a new head grant; `limit=101` and a malformed cursor are `400` |
| Reconciliation detects an admin event without its audit row | **OBSERVED** | CLI `ok:false`, `admin_event_without_audit: 1`, exit 1 |
| Money is integer minor units with server-computed amounts | **SOURCE-DERIVED** | spec 0004 standing constraint; ADR-0005; no money code in this increment |

## Test counts (observed)

`pnpm exec turbo run test --force`, exit 0: **149 tests / 18 files, 0 failed, 14/14 turbo tasks**.

| Package | Tests | Note |
|---|---|---|
| api | 49 | 36 auth + **13 entitlement** |
| db | 23 | 21 Increment 3 + **2 Increment 5** |
| contracts | 29 | unchanged |
| contracts-gen | 17 | unchanged |
| guards | 7 | unchanged |
| i18n | 6 | unchanged |
| config | 5 | unchanged |
| core | 9 | 4 host + **5 derivation** |
| design-tokens | 4 | unchanged |
| **Total** | **149** | 129 → 149 (+20) |

## Concurrency evidence (verbatim test names and timings)

```text
✓ 50 concurrent requests for one unit: exactly one creates the event 57ms
✓ 50 concurrent direct calls through one key: the unique index decides, not the app 118ms
✓ 50 concurrent distinct keys keep a unique order and a deterministic final state 63ms
✓ concurrent grant and revoke on one subject: the last sequence decides, whatever the arrival order 6ms
✓ random grant/revoke/refund/chargeback sequences agree with the pure reference 121ms
✓ reconciliation fails on an admin event that has no audit row 297ms
```

What each asserts:

1. **One unit, 50 requesters.** 50 identical `POST /v1/admin/entitlements` with one
   `Idempotency-Key`: exactly **one creation** (`201`), **49 idempotent replays** (`200`), all 50
   responses carry the same `eventId`; exactly **one** `entitlement_events` row, exactly **one**
   `audit_log` row; totals reconcile.
2. **DB level, 50 connections.** A dedicated 50-connection `dpa_app` pool calls
   `app.append_entitlement` 50 times with one key: 50 rows returned, `inserted = true` exactly
   once, one distinct `seq`. The unique index, not the application, decides.
3. **50 distinct keys, alternating grant/revoke.** All 50 create, all 50 `seq` values are unique,
   and the view equals the pure reference and the max-`seq` event.
4. **A grant and a revoke raced on one subject.** The event with the greater `seq` decides; the
   assertion reads the actual order back from the database rather than assuming an arrival order.
5. **Property test.** 20 random sequences of length 1–6 over grant/revoke/refund/chargeback,
   compared to `deriveEntitlement` after every append; plus the pure 6,565-case
   sequence × arrival-order test in `packages/core`.

## Duplicate idempotency key (verbatim)

```text
--- 2. duplicate idempotency key: returns the original row, writes nothing ---
 inserted | seq | event_type |    idempotency_key
----------+-----+------------+-----------------------
 f        |   5 | grant      | evidence-algebra-0005
(1 row)
```

The first call created `seq 5`; the duplicate returned `inserted = f` with the same row, and the
ledger still holds six events.

## Event samples (verbatim)

```text
 inserted | seq | event_type | actor_type |          reason          | source | external_ref  |          key
----------+-----+------------+------------+--------------------------+--------+---------------+-----------------------
 t        |   1 | grant      | admin      | manual transfer verified | manual | transfer-0001 | evidence-algebra-0001
 t        |   2 | revoke     | admin      | refund requested…        | manual | refund-0001   | evidence-algebra-0002
 t        |   3 | refund     | admin      | refund settled           | manual | refund-0001   | evidence-algebra-0003
 t        |   4 | chargeback | admin      | bank chargeback…         | manual | cb-0001       | evidence-algebra-0004
 t        |   5 | grant      | admin      | re-enrolled after review | manual | transfer-0002 | evidence-algebra-0005
 t        |   6 | grant      | admin      | manual transfer verified | manual | transfer-0003 | evidence-geometry-0001
```

## Derived-state matrix (verbatim)

```text
           email           |   slug   | event_type | has_access | seq
---------------------------+----------+------------+------------+-----
 student.one@evidence.test | algebra  | grant      | t          |   5
 student.two@evidence.test | geometry | grant      | t          |   6
```

`student.one` passed through grant → revoke → refund → chargeback → grant; the view reports the
final grant only, because it is the event with the greatest `seq`. The HTTP matrix test asserts
`active` and `grantedAt` at every one of the five steps.

## Reconciliation evidence (verbatim)

Clean ledger, run as `dpa_readonly` (least privilege):

```json
{"level":"info","msg":"reconcile_complete","ok":true,"checks":[{"name":"view_mismatch","failures":0},{"name":"duplicate_seq","failures":0},{"name":"duplicate_idempotency_key","failures":0},{"name":"admin_event_without_audit","failures":0},{"name":"view_row_without_event","failures":0},{"name":"invalid_seq","failures":0}],"totals":{"events":6,"grants":3,"revokes":1,"refunds":1,"chargebacks":1,"subjects":2,"activeEntitlements":2}}
```

After a silent `admin` event inserted by the migrator, bypassing the function:

```json
{"level":"info","msg":"reconcile_complete","ok":false,"checks":[…{"name":"admin_event_without_audit","failures":1}…],"totals":{"events":7,…}}
```

Exit code 1. The check bites on the class of failure it names.

## Contract

`pnpm contracts:generate` then `pnpm contracts:check`:

| Artifact | sha256 |
|---|---|
| `packages/contracts/openapi.v1.json` | `99599e072d54c790fdb9409070f030b00fe3fc4eee2638400185d993a97a32b5` |
| `packages/contracts/src/generated/openapi.ts` | `96b79f4b04d38628c8c43f9587eeaef25c35bc1ef8009626222e8a5a16f0d562` |

New operation `appendEntitlement` (`POST /v1/admin/entitlements`): `security: admin`, CSRF required,
`Idempotency-Key` required, body ≤ 4 KiB, `201` created / `200` replay, `403` non-admin or bad
CSRF, `404` unknown user or course, `409` key reused with a different body.

## Artifact digests

| Artifact | sha256 |
|---|---|
| `packages/db/migrations/0004_bored_skaar.sql` | `ca92f5d33f5d111355e8c3cf92aa6b5515eea3b85bb86e585fe284517e6f5e02` |
| `packages/db/src/schema.ts` | `f44552f548f94cbafca923093e83ad14aa3dd075c67616c99397566f73b27fd0` |
| Schema dump | `7ea3314c21d469bbf1c9a9c19b26744c79940847b3fb4cca4f56e107f02917b4` |

Schema dump command (reproducible: PostgreSQL 18.7 `pg_dump`, fixed restrict key):

```text
docker exec drpargal-dev-postgres-1 pg_dump -U dpa -d dpa_inc5_probe \
  --schema-only --no-owner --restrict-key=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa | sha256sum
```

The restrict key is a fixed **non-secret constant** chosen with no entropy so that the secret
scanner does not misclassify the documented command as a credential (the previous value was a hex
string and gitleaks flagged it, correctly by its own rule and wrongly in fact). Without a fixed
key, `pg_dump` 18 writes a random `\restrict` line and the digest is not reproducible. The
Increment 3 digest (`a94f12af…`) used an unrecorded key and is not reproducible; this increment
records the key it used.

## Migration

`0004_bored_skaar.sql` applied from zero on PostgreSQL 18.7: `{"msg":"migrations_complete","applied":5}`.
Re-run is a no-op (db test `re-running the migration job is a no-op`). It adds:
`seq bigint GENERATED ALWAYS AS IDENTITY`, the `(user_id, course_id, seq desc)` index, the
idempotency-key length check, the `seq`-ordered view replacement, and `app.append_entitlement`.

## Static analysis (bounded, caps recorded)

| Tool | Cap | Result |
|---|---|---|
| gitleaks 8.30.1 | PR range `main..HEAD`, redacted | 5 commits, **no leaks** |
| gitleaks 8.30.1 | CI `security` workflow, full fetch (`fetch-depth: 0`), redacted | **pass** on the PR head |
| semgrep 1.182.1, `p/ci` | `--timeout 120 --max-target-bytes 1000000`, paths: `services/api/src/entitlements`, `packages/db/src`, `packages/db/migrations`, `packages/core/src`, `packages/contracts/src` | 18 rules, 41 files, **0 findings** |
| trivy 0.76.1 SBOM | CI `security` workflow on the PR | artifact, not run locally in this increment |

An earlier draft of this receipt documented a `pg_dump --restrict-key` as a 32-character hex
literal; gitleaks classified that shape as a generic API key (a false positive on a non-secret
constant). The key is now zero-entropy and the digest recomputed. The flagged literal exists only
in a superseded, deleted branch, never on this one.

## Change to an earlier test (disclosed)

`services/api/src/auth/attack.test.ts` — the non-enumeration timing test measured 30
unknown-account logins, then 30 known-account wrong-password logins. With the entitlement suite's
50-connection test in the same parallel vitest invocation, CI on a 2-vCPU runner reported 15.3% and
29.7% deltas across two attempts while the same tree measured 5.8% / 1.7% locally: a load change
between the two blocks, not a code asymmetry. The two cases are now interleaved one-for-one inside a
single loop so both sample the same load. **The 15% bound, the 30-sample count, and the claim are
unchanged**; only the instrument moved. Post-change local run: delta median 0.2 ms (1.7%).

## Not verified

- No staging or production deployment; no ingress, no TLS, no tunnel.
- The 50-request HTTP test runs in-process against a local PostgreSQL whose app pool is 6
  connections; genuine 50-way concurrency is proven at the SQL level by the 50-connection direct
  test, not by 50 simultaneous sockets.
- No throughput or p95 latency baseline under sustained load; timings above are single-run test
  durations, not a capacity measurement.
- Reconciliation cannot detect a defect shared by the view and its independent re-derivation; the
  pure reference function is the third opinion for the *definition*, not for the SQL engine.
- `ALTER TABLE … ADD COLUMN … IDENTITY` on a **populated** table was not exercised: every database
  in this increment started empty. A production backfill of an existing ledger is untested.
- Refund and chargeback are representable and tested, but have **no HTTP surface** until the payment
  phase opens (ADR-0018 item 7).
- `expiresAt` is always `null`; no expiry feature exists.
- RLS remains single-session in the denial matrix; concurrent RLS behaviour is not measured.
- Admin step-up re-authentication is Increment 6 (W22). A grant today requires a valid admin access
  token, the database role check, and the session-bound CSRF token; it does not require a fresh TOTP.
- The admin CSRF check is the double-submit token already used by logout; full CSRF middleware and
  cookie rotation remain Increment 6.
- Brevo transport, SPF/DKIM/DMARC: Increment 7. Strix static review: blocked, owed at the Phase 1
  exit gate.

## Open risks

- **Admin token lifetime.** A stolen admin access token plus its CSRF token can grant access for up
  to 15 minutes; step-up in Increment 6 narrows this to a fresh password + TOTP before a grant.
- **Global sequence.** `seq` is cluster-global for this table; gaps are normal after rollbacks and
  carry no meaning. Reports must not read a gap as a missing event.
- **Key discipline is the client's.** One key per intent; reuse with a different body is a `409`,
  which is correct but will surface as an error to a retrying client that mutates its payload.
- **Reconciliation is manual.** It proves consistency when run; no schedule exists until
  Increment 9.

## Next action

Owner review of the PR. Increment 7 (staging ingress) starts only after approval and merge.
