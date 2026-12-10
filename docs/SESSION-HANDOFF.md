# Session Handover — Increment 2 amended, owner-approved merge

**Date:** 2026-12-10, Increment 2 amendment (Africa/Cairo).
**Next session starts with:** the cold-start situation report, then Increment 3 — the first backend increment.
**Increment 2 PR:** https://github.com/AhmedFayala/dr-pargal-academy/pull/8 (branch `feat/phase1-increment2-contracts`; original code commit `dbf5696`; docs commit `3eeb399`; close-out `8ea0d07`; amendment commit on the same branch).
**Merge status:** owner approved the merge in the 2026-12-10 instruction; the agent merges PR #8 under that approval and records the merge commit on the PR.
**Increment 1:** merged to `main` as `1c7cbba` via PR #7.

## 1. What Increment 2 delivers

### Contract source — `packages/contracts`

- 18 operation descriptors: health; auth (register, login, refresh, logout, me, email verify, email resend, password-reset request, password-reset confirm); consent (requirements, acceptance); app config and version gate; entitlement list and read; admin login, logout, me.
- Strict objects everywhere: unknown fields, including a birth-date field, fail with `VALIDATION_ERROR` / `unrecognized_keys`; no field is silently stripped.
- Error envelope: `error` (12-code union), `messageKey` (`error.<CODE>`), optional `details[{path, code}]` (7 stable issue codes), optional `requestId`. No human-readable message is served.
- Constants: `CONTRACT_VERSION = "v1"`, `CONTRACT_DOC_VERSION = "1.0.0"`.

### Contract gaps closed in the amendment

- **No user enumeration:** register, email resend, and password-reset request always return `202 { "status": "accepted" }`; `EMAIL_TAKEN` is removed; login returns generic `401 INVALID_CREDENTIALS`; `403 EMAIL_NOT_VERIFIED` is documented as post-password only. Timing equalisation is an Increment 4 implementation requirement (ADR-0013).
- **Reset vs verification:** email verification uses a 6-digit code (15-minute TTL, five attempts, hashed); password reset uses a 43–128-character base64url token (32 random bytes, SHA-256 at rest, single use, 30-minute expiry, all sessions revoked on use). Each schema rejects the other's format.
- **Idempotency and bounds:** every POST documents optional `Idempotency-Key` and `409 IDEMPOTENCY_CONFLICT`; every body operation states `x-max-body-bytes` (4/8/16 KiB); `GET /v1/entitlements` is paginated (`limit` 1–100, default 20, opaque `cursor`, required `nextCursor`).

### Publication tool — `tools/contracts-gen`

- `@asteasolutions/zod-to-openapi` 9.1.0 builds the OpenAPI 3.1.0 document; `openapi-typescript` 7.13.0 derives the client.
- Committed artifacts: `packages/contracts/openapi.v1.json` and `packages/contracts/src/generated/openapi.ts` (exported as `@dr-pargal/contracts/client`).
- `pnpm contracts:generate` writes them; `pnpm contracts:check` regenerates and byte-compares; CI fails on drift.
- Tool pins TypeScript 5.9.3 locally for the `openapi-typescript` `^5` peer; the workspace compiler stays 6.0.3.

### Error localization — `packages/i18n`

- `error.*` entries for all 12 codes and `validation.*` entries for all 7 issue codes, in Arabic and English.
- A coverage test fails on a missing key in either language or a stale key in a catalog.

### Sequencing and requirements

- `AGENTS.md` §Sequencing ruling: backend first, completely; the admin dashboard moves after the backend increments and the owner-approved design phase **D1**; design tokens and i18n remain foundation only until D1.
- `docs/specs/0004-backend-requirements.md`: the owner brief adapted with implemented/scheduled/deferred/rejected statuses, including rate-limit design before Increment 4, no cache layer until measured, no Redis/replicas/sharding/consistent hashing now, Argon2id parameters, token hashing, per-object authorization, queue-backed email, circuit breakers/timeouts, structured logs with request ids, and EXPLAIN evidence for the five hottest queries in Increment 3.
- `docs/PROJECT-BOARD.md` and `docs/STATE.md` carry the same order.

### Guards and supply chain

- `tools/guards/src/no-birth-date.test.ts`: repository-wide assertion over `packages services apps tools scripts infra` (tests excluded) plus the committed OpenAPI document; 0 matches.
- pnpm gates: `minimumReleaseAge: 1440`, `trustPolicy: no-downgrade`, `blockExoticSubdeps: true`; Dependabot `cooldown.default-days: 7`.
- API not-found and unhandled-error responses carry `messageKey` alongside the code.

## 2. Evidence at close

| Item | Value |
|---|---|
| OpenAPI snapshot | `packages/contracts/openapi.v1.json`; OpenAPI 3.1.0; 18 paths; 31 schemas; sha256 `cdf0dbfb2c3a39b08accaccccd6a17249f20f97394ae81178f975c75145d7aca` |
| Generated client | `packages/contracts/src/generated/openapi.ts`; sha256 `4fe931c13723ded6b5b28c262187218a7e575fd12b9b80cd9074ad09086f7497` |
| Tests | **80 tests / 13 files**; 79 pass + 1 DB smoke skipped locally; CI runs the DB leg |
| New tests | contracts 29, contracts-gen 17, guards +2; API tests updated for `messageKey` |
| `pnpm check` | exit 0 (naming, docs, contract snapshot, build, boundaries, typecheck, lint, tests) |
| No-birth-date grep | 0 matching lines over code and artifacts; rejection test passes |
| Semgrep `p/ci` | 34 rules / 169 files / 1 accepted MEDIUM (7-day release-age vs pinned toolchain; 24h enforced) |
| Trivy | 0 HIGH/CRITICAL, 0 secrets |
| Gitleaks | no leaks (re-run after the amendment commit; see the PR check) |
| pnpm audit | no known vulnerabilities |
| Strix | blocked: no listener on `127.0.0.1:4100`; caps recorded `--max-budget 1.00 --max-turns 8`; not retried |
| Graphify | impact receipt `docs/architecture/graphify/increment-2-impact.md`; 667-node graph, query before code |
| Full report | `docs/verification/INCREMENT-2.md` |

## 3. Decisions recorded this round

- **ADR-0012 (Proposed)** — contracts stay zod-only; `tools/contracts-gen` owns the OpenAPI 3.1 document and generated client; committed artifacts with CI drift enforcement; strict objects; key-based error envelope; version constants.
- **ADR-0013 (Proposed)** — non-enumerating auth responses; 6-digit verification code vs long hashed single-use reset token; timing equalisation and idempotency storage assigned to Increment 4.
- **Spec 0003 (Proposed)** — Increment 2 scope, 18 operations, contract rules, acceptance criteria.
- **Spec 0004 (Adopted reference)** — backend requirements with statuses and measured triggers.
- **Sequencing ruling (owner)** — backend first; admin dashboard after D1.
- All ADRs are adopted by the owner-approved merge of PR #8.

## 4. Blocked and owed

| Item | Owner action | Gates |
|---|---|---|
| PR #8 merge | Approved in the 2026-12-10 instruction; the agent merges and records the commit | Increment 3 start |
| Timing equalisation (dummy hash for unknown accounts) | None; implementation in Increment 4 | Auth increment acceptance |
| Idempotency storage/replay, body-limit middleware | None; implementation in Increment 4 | Auth increment acceptance |
| Pagination enforcement | None; implementation in Increment 5 | Entitlement increment acceptance |
| Rate-limit ADR | None; decision before Increment 4 | Auth increment start |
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
5. Start **Increment 3 (database, roles, migrations)** on a branch from `main`, PR-only, with graphify impact first. Increment 3 is the first backend increment and includes EXPLAIN evidence for the five hottest queries.

No application code before the cold-start report. No production launch, no public student ingress, no payment charging.

## 6. Gates for later increments

- **Contract drift:** `pnpm contracts:check` runs in CI after build; any schema edit requires `pnpm contracts:generate` and a committed artifact update.
- **Error keys:** adding an `ErrorCode` or validation issue code requires `ar` and `en` entries; the coverage test fails otherwise.
- **Sequencing:** backend increments first; no frontend or design work before Increment 10; the admin dashboard waits for D1.
- **UI gate:** `tools/guards` rejects hex colors and raw user-facing strings in `apps/**`, but no UI is built before D1.
- **Theme/language:** visual tests land with the admin dashboard and Phase 3 mobile, after D1.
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
- Auth responses are non-enumerating; no reset flow uses a 6-digit code.
- Backend first, completely; the admin dashboard follows D1.

## 8. Memory bank index

Durable facts live in the `hermes-myai` bank under `project:dr-pargal-academy`. This round adds: the Increment 2 amendment, the three gap decisions, ADR-0013, the backend requirements statuses, the sequencing ruling, the new artifact digests, and the 80-test count. The merge commit is retained after the merge.

## 9. Cold-start checklist

- [ ] Read AGENTS, STATE, this handover, ADR index.
- [ ] `bash scripts/verify-state.sh` passes.
- [ ] Bank recall returns the current project facts.
- [ ] Situation report covers phase, deployed SHA, health, migration count, decisions, backup, issues, next action, signing fingerprint, storage bucket.
- [ ] No fact is accepted from conversation alone.

## 10. Known issues

- Strix static review blocked on the downed local endpoint; owed at the Phase 1 exit gate.
- No endpoint beyond `/health/live` is implemented; the contract is not exercised against a runtime.
- Non-enumeration timing, idempotency storage, body limits, and pagination enforcement are contract-only until Increments 4–5.
- The generated client is not yet consumed by admin or mobile.
- No real schema or migration yet; the smoke table is created and dropped inside the test.
- The API does not import `db` yet.
- Physical Android device unavailable; phone bridge down.
- Egyptian-network K1 leg not run.
- Two offline signing-key copies pending.
- One accepted semgrep MEDIUM (release-age policy vs pinned toolchain).
- Android registration deferred; the 2027 verification wave remains a post-launch risk.
