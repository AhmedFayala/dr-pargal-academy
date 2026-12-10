# Session Handover — Increment 2 open for owner approval

**Date:** 2026-12-10, Increment 2 close (Africa/Cairo).
**Next session starts with:** the cold-start situation report, then Increment 3 only after PR #8 is merged.
**Increment 2 PR:** https://github.com/AhmedFayala/dr-pargal-academy/pull/8 (branch `feat/phase1-increment2-contracts`; code commit `dbf5696`; docs commit `3eeb399`; close-out commit on the same branch).
**Increment 1:** merged to `main` as `1c7cbba` via PR #7.

## 1. What Increment 2 delivers

### Contract source — `packages/contracts`

- Zod schemas for auth (register, login, refresh, logout, me), consent (requirements, acceptance), app config and version gate, entitlement reads, admin auth, and health.
- `OPERATIONS`: 14 typed operation descriptors (method, path, operationId, security, request schemas, response schemas, status-to-error-code mapping).
- Strict objects everywhere: unknown fields, including a birth-date field, fail with `VALIDATION_ERROR` / `unrecognized_keys`; no field is silently stripped.
- Error envelope: `error` (10-code union), `messageKey` (`error.<CODE>`), optional `details[{path, code}]` (7 stable issue codes), optional `requestId`. No human-readable message is served.
- Constants: `CONTRACT_VERSION = "v1"`, `CONTRACT_DOC_VERSION = "1.0.0"`.

### Publication tool — `tools/contracts-gen`

- `@asteasolutions/zod-to-openapi` 9.1.0 builds the OpenAPI 3.1.0 document; `openapi-typescript` 7.13.0 derives the client.
- Committed artifacts: `packages/contracts/openapi.v1.json` and `packages/contracts/src/generated/openapi.ts` (exported as `@dr-pargal/contracts/client`).
- `pnpm contracts:generate` writes them; `pnpm contracts:check` regenerates and byte-compares; CI fails on drift.
- Tool pins TypeScript 5.9.3 locally for the `openapi-typescript` `^5` peer; the workspace compiler stays 6.0.3.

### Error localization — `packages/i18n`

- `error.*` entries for all 10 codes and `validation.*` entries for all 7 issue codes, in Arabic and English; update copy keys added.
- A coverage test fails on a missing key in either language or a stale key in a catalog.

### Guards and supply chain

- `tools/guards/src/no-birth-date.test.ts`: repository-wide assertion over `packages services apps tools scripts infra` (tests excluded) plus the committed OpenAPI document; 0 matches.
- pnpm gates: `minimumReleaseAge: 1440`, `trustPolicy: no-downgrade`, `blockExoticSubdeps: true`; Dependabot `cooldown.default-days: 7`.
- API not-found and unhandled-error responses now carry `messageKey` alongside the code.

## 2. Evidence at close

| Item | Value |
|---|---|
| OpenAPI snapshot | `packages/contracts/openapi.v1.json`; OpenAPI 3.1.0; 14 paths; 26 schemas; sha256 `2e63a4e7036c967981a4f3ab4aa20eec6bd8d53f4f5b991bc6c3df5fd751e4ae` |
| Generated client | `packages/contracts/src/generated/openapi.ts`; sha256 `5529dacb65b93c5df5df969d35da8c34683bbb023173f8a3ed0d005043ea35d0` |
| Tests | **66 tests / 13 files**; 65 pass + 1 DB smoke skipped locally; CI runs the DB leg |
| New tests | contracts 19, contracts-gen 13, guards +2; API tests updated for `messageKey` |
| `pnpm check` | exit 0 (naming, docs, contract snapshot, build, boundaries, typecheck, lint, tests) |
| No-birth-date grep | 0 matching lines over code and artifacts; rejection test passes |
| Semgrep `p/ci` | 34 rules / 169 files / 1 accepted MEDIUM (7-day release-age vs pinned toolchain; 24h enforced) |
| Trivy | 0 HIGH/CRITICAL, 0 secrets |
| Gitleaks | no leaks (18 commits at scan time) |
| pnpm audit | no known vulnerabilities |
| Strix | blocked: no listener on `127.0.0.1:4100`; caps recorded `--max-budget 1.00 --max-turns 8`; not retried |
| Graphify | impact receipt `docs/architecture/graphify/increment-2-impact.md`; 667-node graph, query before code |
| Full report | `docs/verification/INCREMENT-2.md` |

## 3. Decisions recorded this round

- **ADR-0012 (Proposed)** — contracts stay zod-only; `tools/contracts-gen` owns the OpenAPI 3.1 document and generated client; committed artifacts with CI drift enforcement; strict objects; key-based error envelope; version constants.
- **Spec 0003 (Proposed)** — Increment 2 scope, 14 operations, contract rules, acceptance criteria, out-of-scope list.
- Both are adopted by owner approval of PR #8.

## 4. Blocked and owed

| Item | Owner action | Gates |
|---|---|---|
| PR #8 approval | Review and merge for the explicit reason that it is the Increment 2 delivery and touches protected paths | Increment 3 start |
| Strix static review | Start the local LLM endpoint, or authorize an alternative; caps `--max-budget 1.00 --max-turns 8` | Phase 1 exit gate |
| K1 Egyptian-network leg | One presigned PUT/GET from an Egyptian connection | Phase 2 acceptance |
| K3 physical-device leg | Start the phone bridge or attach devices | Phase 3 acceptance |
| Two offline signing-key copies | Copy keystore + passphrase record to two offline media | Before APK signing in Phase 3 |
| One semgrep MEDIUM | Accepted: 7-day release age cannot coexist with the approved pinned toolchain (released 2026-12-06–09); 24h enforced | Recorded, not remediated |

Do not start the local LLM endpoint as part of a repository task.

## 5. Exact next action

A fresh session must:

1. Read `AGENTS.md`, `docs/STATE.md`, this handover, and `docs/adr/README.md`.
2. Run `bash scripts/verify-state.sh`.
3. Recall the `project:dr-pargal-academy` bank facts.
4. Produce the 10-line situation report and stop on any fact conflict.
5. Only after PR #8 is merged: start **Increment 3 (database, roles, migrations)** on a branch from `main`, PR-only, with graphify impact first.

No application code before the cold-start report. No production launch, no public student ingress, no payment charging.

## 6. Gates for later increments

- **Contract drift:** `pnpm contracts:check` runs in CI after build; any schema edit requires `pnpm contracts:generate` and a committed artifact update.
- **Error keys:** adding an `ErrorCode` or validation issue code requires `ar` and `en` entries; the coverage test fails otherwise.
- **UI gate:** `tools/guards` rejects hex colors and raw user-facing strings in `apps/**`.
- **Theme/language:** visual tests land with Increment 6 (admin) and Phase 3 (mobile).
- **Strix:** static review owed at the Phase 1 exit gate with the caps above.
- **Backups:** the restore drill is the proof (Increment 8).

## 7. Things that must not be re-litigated

- Registration is open to any age; guardian seam disabled; legal review pre-launch.
- No birth date unless counsel justifies it in writing.
- Public repository; no secrets, no student data, no course content, no license file.
- One signing key; never regenerated; no CI signing.
- Android registration deferred; a later package/key change and reinstall is accepted.
- 4K is capacity-gated, not a launch requirement.
- Light and dark, Arabic and English, are foundation capabilities.
- Projects board is optional.
- PR-only workflow; owner approves protected paths; agent admin-merges docs/CI-only with reason.
- Contracts stay zod-only; the OpenAPI document and client are generated artifacts, never hand-edited.

## 8. Memory bank index

Durable facts live in the `hermes-myai` bank under `project:dr-pargal-academy`. This round adds: Increment 2 delivery and PR #8, contract artifact digests, the ADR-0012 pipeline decision, the 66-test count, the accepted semgrep finding and supply-chain gates, and the unchanged Strix blocker.

## 9. Cold-start checklist

- [ ] Read AGENTS, STATE, this handover, ADR index.
- [ ] `bash scripts/verify-state.sh` passes.
- [ ] Bank recall returns the current project facts.
- [ ] Situation report covers phase, deployed SHA, health, migration count, decisions, backup, issues, next action, signing fingerprint, storage bucket.
- [ ] No fact is accepted from conversation alone.

## 10. Known issues

- Strix static review blocked on the downed local endpoint; owed at the Phase 1 exit gate.
- No endpoint beyond `/health/live` is implemented; the contract is not exercised against a runtime.
- The generated client is not yet consumed by admin or mobile.
- No real schema or migration yet; the smoke table is created and dropped inside the test.
- The API does not import `db` yet.
- Physical Android device unavailable; phone bridge down.
- Egyptian-network K1 leg not run.
- Two offline signing-key copies pending.
- One accepted semgrep MEDIUM (release-age policy vs pinned toolchain).
- Android registration deferred; the 2027 verification wave remains a post-launch risk.
