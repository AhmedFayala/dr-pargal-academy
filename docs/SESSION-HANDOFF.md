# Session Handover — Increment 5 merged, Increment 7 next

**Date:** 2026-12-10, Increment 5 merge close (Africa/Cairo).
**State of the board:** `main` carries Increment 5 as `4608385` (PR #18, squash), with ADR-0018 and
the ADR-0015 amendment inside it. `main` checks are green on that SHA.
**Next session starts with:** the cold start, then **Increment 7** — staging ingress.

| Item | State |
|---|---|
| Merge | `4608385` (PR #18, squash-merged 2026-12-10T20:43:35Z under written owner approval) |
| Branch | `feat/phase1-increment5-entitlements-r2`, merged; safe to delete |
| `main` | `4608385`; `ci`, `security`, `codeql` green |
| Full gate | `pnpm check` exit 0 on the PR head; 149 tests / 18 files, 0 failed |
| ADRs | ADR-0018 added; ADR-0015 amended (owner-ratified four pre-auth seams) |

## 1. What Increment 5 delivers

### Migration `0004_bored_skaar.sql`

- `entitlement_events.seq bigint GENERATED ALWAYS AS IDENTITY` — the database assigns a unique,
  immutable total order per event. Gaps are permitted; uniqueness is the invariant.
- The `(user_id, course_id, seq desc)` index replaces the old time-ordered index.
- An idempotency-key length check (16–128), matching `idempotency_records`.
- `entitlement_access` is replaced on `seq desc` and now exposes `seq` as its last column.
- `app.append_entitlement(...)`: `SECURITY DEFINER`, migrator-owned, `search_path` pinned, granted
  to `dpa_app` only. The admin gate is the `WHERE` clause of the inserting statement; the audit row
  is written in the same transaction; a replay returns the stored row and writes nothing.

### Runtime

- `services/api/src/entitlements/`: `store.ts` (SQL + `withSubject`), `service.ts` (list, read,
  admin append, cursor codec), `routes.ts` (HTTP), `entitlements.test.ts` (13 tests).
- `packages/core/src/entitlement.ts`: `deriveEntitlement`, the pure reference used by the property
  test.
- `packages/db/src/reconcile.ts` + `reconcile-cli.ts`: six named checks (`view_mismatch`,
  `duplicate_seq`, `duplicate_idempotency_key`, `admin_event_without_audit`,
  `view_row_without_event`, `invalid_seq`), run by `pnpm db:reconcile`, exit 1 on any failure.

### Endpoints live

- `GET /v1/entitlements` — active entitlements, `limit` 1–100 default 20, opaque keyset cursor,
  `nextCursor`.
- `GET /v1/entitlements/{courseId}` — derived access for one course; `404` for an unknown course.
- `POST /v1/admin/entitlements` — grant or revoke; admin bearer, database role check, session-bound
  CSRF, required `Idempotency-Key`; `201` created / `200` replay / `409` key reuse with a different
  body.

## 2. Measured evidence

| Evidence | Value |
|---|---|
| Full gate | `pnpm check` exit 0 |
| Tests | 149 / 18 files (api 49, db 23, contracts 29, contracts-gen 17, guards 7, i18n 6, config 5, core 9, design-tokens 4) |
| 50 same-key requests | 1 × `201`, 49 × `200`, one `eventId`, **1 event, 1 audit row** |
| 50 direct calls, 50 connections | `inserted = true` exactly once, one distinct `seq` |
| 50 distinct keys | 50 events, 50 unique `seq`, view = max-`seq` event |
| Property test | 6,565 sequence × arrival-order cases + 20 randomized DB sequences |
| Reconciliation | clean `ok:true`; tampered `ok:false`, `admin_event_without_audit: 1`, exit 1 |
| Pagination | 10 / 10 / 5 pages, disjoint, cursor stable under a new head event |
| Contract | OpenAPI `99599e07…`, client `96b79f4b…`, 19 paths / 35 schemas |
| Security | gitleaks 5 commits on the PR range, no leaks (CI full-fetch scan pass); semgrep `p/ci` 18 rules / 41 files, 0 findings |

Full receipt: `docs/verification/INCREMENT-5.md`.

## 3. Blocked and owed

| Item | Owner action | Gates |
|---|---|---|
| Strix static review | Start the local LLM endpoint or authorize an alternative; caps `--max-budget 1.00 --max-turns 8` | Phase 1 exit gate |
| K1 Egyptian-network leg | One presigned PUT/GET from an Egyptian connection | Phase 2 acceptance |
| K3 physical-device leg | Start the phone bridge or attach devices | Phase 3 acceptance |
| Two offline signing-key copies | Copy keystore + passphrase record to two offline media | Before APK signing in Phase 3 |
| Breach-check live probe | Nothing; it stays off in Phase 1 | Before launch |

Do not start the local LLM endpoint as part of a repository task.

## 4. Exact next action

1. Increment 5 is merged as `4608385` (PR #18); nothing is awaiting approval.
2. A fresh session cold-starts **Increment 7** — `staging.ahmedsaleh.pro`, project-scoped Cloudflare
   Tunnel and Access, no public port, no UFW change; the service binds loopback and is reached
   through the tunnel.
3. No Increment 7 code starts before that cold start.

No production launch, no public student ingress, no payment charging.

## 5. Gates for later increments

- **Migrations:** forward-only. `0004` is applied from zero and re-run in CI; a populated-table
  backfill of the identity column is untested (no populated ledger exists).
- **Ledger writes:** table `INSERT` stays for the app's own subject only; every cross-subject write
  goes through `app.append_entitlement`. A new actor type (system/payment) needs its own ADR.
- **Ordering:** never order the ledger by `occurred_at`; `seq` is the only total order. Any new
  derived view or report must use `seq desc`.
- **Idempotency:** the HTTP `Idempotency-Key` is the ledger key on the append route; do not add a
  second app-level dedupe in front of the unique index.
- **Pagination:** keyset on `seq`, opaque cursor, `limit` 1–100. No offset paging.
- **Reconciliation:** `pnpm db:reconcile` runs as `dpa_readonly` or the migrator; it must stay at
  zero failures before any ledger migration.
- **RLS:** any new user-subject table needs RLS, policies, and an audit update. Exempt tables need a
  written reason in `docs/security/database-hardening.md`.
- **Roles:** no new role without an ADR; no superuser or `BYPASSRLS`.
- **Step-up:** admin grant/revoke currently requires a valid admin token + DB role check + CSRF.
  Fresh password + TOTP before a grant is Increment 6 (W22).
- **Contracts:** `pnpm contracts:check`; generated artifacts are never hand-edited. The
  `x-device-id` gap on `/v1/auth/email/verify` is still open.
- **Strix:** static review owed at the Phase 1 exit gate.
- **Backups:** the restore drill is the proof (Increment 8).
- **Session context:** every user-scoped statement goes through `withSubject`.

## 6. Things that must not be re-litigated

- Registration is open to any age; guardian seam disabled; legal review pre-launch.
- No birth date anywhere — `tools/guards` enforces it.
- Public repository; no secrets, no student data, no course content, no license file.
- One signing key; never regenerated; no CI signing.
- Android registration deferred; a later package/key change and reinstall is accepted.
- 4K is capacity-gated, not a launch requirement.
- Light and dark, Arabic and English, are foundation capabilities.
- Projects board is optional.
- PR-only workflow; owner approves protected paths; agent admin-merges docs/CI-only with reason.
- Contracts stay zod-only; the OpenAPI document and client are generated artifacts.
- Auth responses are non-enumerating; no reset flow uses a 6-digit code.
- Backend first, completely; the admin dashboard follows D1.
- One API owns authorization; RLS is defense in depth, not the primary boundary.
- Migrations are forward-only; a down migration is not the rollback.
- No Redis, no replicas, no sharding in Phase 1 without the recorded trigger.
- **Access is derived from events; there is no mutable access flag** (ADR-0005, ADR-0018).
- **`seq` is the ledger's only order**; `occurred_at` is transaction start and is not an order.
- **Refund and chargeback have no HTTP surface until the payment phase.**
- **`expiresAt` is `null` in Phase 1**; expiry is a future feature with its own ADR.
- **Money is integer piastres; the server computes every amount** (spec 0004 §Money discipline).

## 7. Memory bank index

Durable facts live in the `hermes-myai` bank under `project:dr-pargal-academy`. This session retained
five cards (status confirmed with `get_operation` before stopping):

| Card | operation_id |
|---|---|
| Increment 5 delivered on the branch; migration, endpoints, 149 tests | `f56374ea-2c3e-40d4-a781-cc2045c9311b` |
| Concurrency proof numbers (50 same-key, 50 connections, 50 distinct) | `9dfc273f-3581-411d-b5da-281292ed2c0f` |
| ADR-0015 amendment + ADR-0018 decision content | `5f4f1549-6386-486a-8ff7-f1cb4109799c` |
| Money discipline and Increment 5 scope constraints | `f8d7626c-6c75-44e0-a750-2d5419cfa89a` |
| Increment 5 merged as `4608385` via PR #18; Increment 7 next | `6f5cbaf3-ed40-4f79-8089-609cea6d5657` |

## 8. Cold-start checklist

- [ ] Read AGENTS, STATE, this handover, ADR index.
- [ ] `bash scripts/verify-state.sh` passes.
- [ ] Bank recall returns the current project facts.
- [ ] Confirm `main` is at `4608385` and checks are green.
- [ ] Situation report covers phase, deployed SHA, health, migration count, decisions, backup,
      issues, next action, signing fingerprint, storage bucket.
- [ ] No fact is accepted from conversation alone.

## 9. Known issues

- `x-device-id` is required on `/v1/auth/email/verify`; the contract has no device field there.
- Idempotent replay of a session-issuing auth operation re-issues an equivalent session.
- Admin TOTP enrolment UI, step-up, and full CSRF middleware are Increment 6.
- Email delivery is the log transport; Brevo, SPF/DKIM/DMARC are Increment 7.
- The breach-check fail-open path is unit-tested with a fake fetch only.
- Argon2 parameters are the OWASP working point; re-measure at the login endpoint before launch.
- Reconciliation is manual; no schedule until Increment 9.
- The 50-concurrent HTTP test uses a 6-connection app pool; the 50-way proof is the direct SQL test.
- `ALTER TABLE … ADD COLUMN … IDENTITY` on a populated ledger is untested.
- RLS concurrency under load is not measured.
- The schema digest is reproducible only with `pg_dump` 18.7 and the fixed non-secret
  `--restrict-key=aaaa…aaaa`.
- Physical Android device unavailable; phone bridge down; Egyptian K1 leg not run.
- Two offline signing-key copies pending; Android registration deferred.
- Strix static review blocked. One accepted semgrep MEDIUM from Increment 2; one accepted dev-only
  esbuild MEDIUM from Increment 3.
