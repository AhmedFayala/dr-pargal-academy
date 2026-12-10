# Session Handover — Increment 3 delivered, owner approval pending

**Date:** 2026-12-10, Increment 3 delivery (Africa/Cairo).
**Next session starts with:** the cold-start situation report. Increment 4 begins only after the owner merges PR #11.
**Increment 3 PR:** https://github.com/AhmedFayala/dr-pargal-academy/pull/11 (open; branch `feat/phase1-increment3-database`; code commit `e829522a2ed573a45eeae871b97abeb1a01c5d3e`).
**Increment 2:** merged as `58d7b46` via PR #8. **Increment 1:** merged as `1c7cbba` via PR #7.

## 1. What Increment 3 delivers

### Schema — `packages/db/src/schema.ts`, `packages/db/migrations/`

- 14 tables: `courses`, `app_config`, `app_releases`, `consent_policies`, `users`,
  `consent_records`, `guardian_consents`, `entitlement_events`, `orders`, `payment_events`,
  `playback_sessions`, `playback_events`, `email_outbox`, `audit_log`.
- `entitlement_access` security-invoker view: latest event per `(user, course)`; `has_access` is
  true only for a `grant`.
- No birth-date column, derived age, or year of birth.
- Money in integer piastres, `timestamptz` UTC, UUIDv7 primary keys, text + CHECK enumerations.
- Unique idempotency keys on the ledger, orders, provider webhook events, and outbox dedupe.

### Roles and grants

- `dpa_owner` NOLOGIN; `dpa_migrator`, `dpa_app`, `dpa_readonly` LOGIN.
- None is superuser, can create databases/roles, or has `BYPASSRLS`.
- App: `INSERT`/`SELECT` on the ledger and playback events only; no `UPDATE`/`DELETE`.
- Triggers block `UPDATE`/`DELETE` on `entitlement_events`, `playback_events`, `audit_log` even
  for the table owner (`restrict_violation`).
- Full matrix: `docs/security/database-hardening.md`.

### RLS

- Enabled on all seven user-subject tables; 18 policies; default deny when `app.user_id` is unset.
- Denial matrix: user A cannot read, insert as, update, or delete user B; no-subject reads return
  zero rows.
- One pre-auth seam: `app.auth_user_by_email` (`SECURITY DEFINER`, pinned `search_path`).
- Exempt tables named with written reasons: global config/catalog/release/policy tables, payment
  webhook ledger, outbox queue, audit log, migration journal.

### Migrations

- `drizzle-kit` 0.31.11 generates SQL; `packages/db/src/migrate.ts` applies it as `dpa_migrator`.
- Three migrations: 0000 schema, 0001 functions/triggers/view, 0002 grants/RLS.
- Forward-only; no down migrations; rollback is restore or a new forward migration.
- Apply-from-zero and idempotent re-run are proven in the integration suite and CI.
- Migration hashes equal the hashes recorded in `drizzle.__drizzle_migrations`.

### Evidence

| Item | Value |
|---|---|
| Schema digest | `4f22b1576215b7198572103ab8ab46a6e9fe65c23aef690c38ca4a74881f9a36` (1,465 lines, 14 tables, 44 indexes) |
| Migration 0000 | `924c5fa73b7418044162980174e15c7b37d06e62946351341f1914c3935687ba` |
| Migration 0001 | `2b0a74e99a0615f735a33d78dadb78d404ec5929930c82c9a1800fb2fdc7177b` |
| Migration 0002 | `afc3b06ca04265e208d9d0edb9b6f1c79779466d325d4a170d04750e18731625` |
| Tests | **100 / 13 files**: 79 non-DB + 21 DB integration |
| EXPLAIN | 5 hot queries, 5 Index Scans; `docs/verification/explain-increment-3.txt` |
| SBOM | Trivy 0.76.1 CycloneDX, 330 components; local sha256 `20e62757…`; CI artifact + digest |
| Secret history | gitleaks 8.30.1, 27 commits, 0 leaks; only `.env.example` ever added |
| Static scans | Semgrep 29 rules/21 files/0 findings; Trivy runtime 0 vulns/0 secrets; 1 dev-only esbuild MEDIUM accepted |
| Database audit | `docs/verification/database-audit-increment-3.txt` |
| Full receipt | `docs/verification/INCREMENT-3.md` |

## 2. Decisions recorded this round

- **ADR-0014 (Proposed)** — auth model: EdDSA, `kid`, JWKS rotation with 24-hour overlap, roles
  read from the database per request, refresh bound to device, 60-second clock skew, `__Host-`
  admin cookie flags. Implementation is Increment 4.
- **ADR-0015 (Proposed)** — RLS as defense in depth; supersedes only the "No RLS in v1" clause of
  ADR-0005. One API remains the authorization owner.
- **ADR-0016 (Proposed)** — four roles and the forward-only migration pipeline; drizzle-kit
  dev-only; esbuild is the single approved install script.
- **Spec 0005 (Proposed)** — Increment 3 scope and acceptance criteria.
- **Spec 0004** — brief v2 applicability matrix, 26 rows; requirement 18 marked implemented.
- **AGENTS.md protected paths** — `packages/db/migrations/` and `packages/db/src/schema.ts` added.

All proposals are adopted by the owner-approved merge of PR #11.

## 3. Blocked and owed

| Item | Owner action | Gates |
|---|---|---|
| PR #11 | Review and approve; touches migrations, infra, workflows, ADRs, security | Increment 4 start |
| CI on PR #11 | None; watch the three checks | Merge condition |
| Rate-limit ADR | None; decision before Increment 4 | Auth increment start |
| Strix static review | Start the local LLM endpoint or authorize an alternative; caps `--max-budget 1.00 --max-turns 8` | Phase 1 exit gate |
| K1 Egyptian-network leg | One presigned PUT/GET from an Egyptian connection | Phase 2 acceptance |
| K3 physical-device leg | Start the phone bridge or attach devices | Phase 3 acceptance |
| Two offline signing-key copies | Copy keystore + passphrase record to two offline media | Before APK signing in Phase 3 |
| esbuild dev-only MEDIUM | Accepted; revisit when drizzle-kit moves off the legacy loader | No gate |
| Admin cross-user grant/refund path | Design in Increment 6; cannot reuse the user-scoped policy | Admin increment |

Do not start the local LLM endpoint as part of a repository task.

## 4. Exact next action

1. Owner reviews PR #11 and merges it if the evidence is acceptable.
2. A fresh session performs the cold start (`AGENTS.md`, `STATE.md`, this handover, ADR index,
   `verify-state.sh`, bank recall) and produces the 10-line situation report.
3. Increment 4 (auth) starts on a branch from the post-merge `main`, with the rate-limit ADR before
   auth code and the ADR-0014 implementation requirements.

No application code before the cold-start report. No production launch, no public student
ingress, no payment charging.

## 5. Gates for later increments

- **Migrations:** forward-only; `packages/db/migrations/` and `schema.ts` are owner-approved.
  Re-run generate; a drift check is a follow-up if churn grows.
- **RLS:** any new user-subject table needs RLS, policies, and an audit update; exempt tables need
  a written reason.
- **Roles:** no new role without an ADR; no superuser or `BYPASSRLS` for app roles.
- **Session context:** Increment 4 must set `app.user_id` per request and clear it in `finally`.
- **Outbox:** worker retry/backoff/jitter and dead-letter transition in Increment 4; replay
  procedure already recorded.
- **Auth:** ADR-0014 is the contract; JWKS, `kid`, skew, device binding, and admin cookie flags
  are acceptance criteria.
- **Contracts:** `pnpm contracts:check`; generated artifacts are never hand-edited.
- **Strix:** static review owed at the Phase 1 exit gate with the caps above.
- **Backups:** the restore drill is the proof (Increment 8).

## 6. Things that must not be re-litigated

- Registration is open to any age; guardian seam disabled; legal review pre-launch.
- No birth date unless counsel justifies it in writing.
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

## 7. Memory bank index

Durable facts live in the `hermes-myai` bank under `project:dr-pargal-academy`. This round adds:
the Increment 3 schema and role model, RLS decision and denial matrix, migration pipeline and
hashes, schema digest, EXPLAIN evidence, SBOM digest, secret-history result, the 100-test count,
ADR-0014/0015/0016, spec 0005, the brief v2 matrix, and PR #11.

## 8. Cold-start checklist

- [ ] Read AGENTS, STATE, this handover, ADR index.
- [ ] `bash scripts/verify-state.sh` passes.
- [ ] Bank recall returns the current project facts.
- [ ] Situation report covers phase, deployed SHA, health, migration count, decisions, backup,
      issues, next action, signing fingerprint, storage bucket.
- [ ] No fact is accepted from conversation alone.

## 9. Known issues

- PR #11 is open; Increment 3 is not merged.
- CI checks on PR #11 are the merge gate; the verification receipt marks them pending at writing.
- No endpoint beyond `/health/live`; the contract is not exercised against a runtime.
- The API still does not import `db`; persistence wiring is Increment 4/5.
- Auth, email worker retry/dead-letter execution, and the admin cross-user path are later
  increments.
- RLS concurrency under load is not measured.
- The schema digest is reproducible only with the same `pg_dump` major version and fixed restrict key.
- Physical Android device unavailable; phone bridge down. Egyptian-network K1 leg not run.
- Two offline signing-key copies pending. Android registration deferred.
- Strix static review blocked. One accepted semgrep MEDIUM from Increment 2; one accepted
  dev-only esbuild MEDIUM from Increment 3.
