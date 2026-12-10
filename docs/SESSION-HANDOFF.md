# Session Handover — Increment 1 closed, Increment 2 next

**Date:** 2026-12-10, Increment 1 close (Africa/Cairo).
**Next session starts with:** the cold-start situation report, then Increment 2 (contracts).
**Increment 1 PR:** https://github.com/AhmedFayala/dr-pargal-academy/pull/7 (merged on owner approval; merge commit recorded on the PR).
**ADR-0011:** merged to `main` as `08b8d32` via PR #5.

## 1. What was decided this round

| ID | Decision |
|---|---|
| P-A | No birth date in Phase 1 identity data. ADR-0011 supersedes the clause in ADR-0006, ADR-0010, and spec 0002. |
| P-B | `staging.ahmedsaleh.pro` with a project-scoped Cloudflare Tunnel and Access, for Increment 7. No public port, no UFW change. |
| P-C | Email alerting for Increment 9. The destination is held privately outside this repository; local alerts remain the backup. |
| P-D | Light and dark mode, Arabic and English, are foundation capabilities, not retrofits. Recorded as owner ruling 9 in `AGENTS.md`. |

## 2. What Increment 1 delivers

### Workspace and runtime

- pnpm workspaces + Turborepo: `apps/{admin,site,mobile}`, `services/{api,worker}`, `packages/{contracts,core,config,db,design-tokens,i18n}`.
- Pinned toolchain: Node 26.12.0, pnpm 12.15.0, TypeScript 6.0.3, Hono 4.13.24, Drizzle 0.45.4, `postgres` 3.4.11, Vitest 5.1.2, ESLint 10.16.0, dependency-cruiser 18.9.1, Turborepo 2.11.14.
- API serves `GET /health/live` on `127.0.0.1:9081`; a non-loopback bind throws `NonLoopbackBindError`. `NOT_FOUND` and `INTERNAL_ERROR` are JSON and stack-free.
- Shutdown is bounded: `server.close` must complete within 10 seconds or the process exits non-zero.
- Disposable PostgreSQL 18.7 smoke proves `uuidv7()` and a Drizzle insert/select round trip.
- dependency-cruiser boundaries with a committed canary; the canary import must fail `contracts-purity`.

### Theme and language foundation

- `packages/design-tokens`: light and dark semantic tokens, WCAG AA body contrast, `cssVariables(mode)`.
- `packages/i18n`: key-identical `ar` and `en` catalogs, `t()` interpolation, `formatNumber`, `formatDate`, `plural` via `Intl`.
- `tools/guards/src/ui-scan.ts`: rejects hex colors and raw JSX text or user-facing attributes in `apps/**`; a canary at `tools/fixtures/ui-violation` proves the rule bites.
- The UI gate activates as admin (Increment 6) and mobile (Phase 3) interfaces land; visual tests for both themes and both languages land with those increments.

### CI

- Required `verify` check: Node 26.12.0, pnpm via Corepack from `packageManager`, `install --frozen-lockfile`, build, boundaries, typecheck, lint, tests, and a PostgreSQL 18.7 service pinned by digest.
- `timeout-minutes` on every job: verify 20, security 10, analyze 15.
- Local fixes: `.gitignore` no longer lets the media `*.ts` rule swallow TypeScript; `docs-check.sh` skips `node_modules` and generated directories.

## 3. Evidence at close

| Item | Value |
|---|---|
| Tests | **32 passed / 0 failed / 0 skipped** across 9 files: api 7, config 5, core 4, db 1, guards 5, design-tokens 4, i18n 6 |
| Build / typecheck | 11/11 build tasks, 15/15 typecheck tasks |
| Boundaries | 74 modules, 69 dependencies, 0 violations; canary rejected |
| Interface | `curl 127.0.0.1:9081/health/live` → 200 `{"status":"ok","service":"api","contractVersion":"v1"}`; `ss` loopback only; `DPA_API_HOST=0.0.0.0` exits 1 |
| PostgreSQL | `postgres:18.7@sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328` |
| Security | Strix **blocked** (local endpoint down); semgrep 24 rules / 0 findings; trivy 0 HIGH/CRITICAL incl. dev; gitleaks 0; pnpm audit 0 |
| Diagram | `docs/architecture/diagrams/increment-1-architecture.html`; all archify gates pass; not visually reviewed |
| Graph | baseline 176 nodes at `08b8d32`; after 559 nodes at `04e3f4d`; receipt `docs/architecture/graphify/increment-1-impact.md` |

## 4. Blocked and owed

| Item | Owner action | Gates |
|---|---|---|
| Strix static review | Start the local LLM endpoint, or authorize an alternative; caps `--max-budget 1.00 --max-turns 8` | Phase 1 exit gate |
| K1 Egyptian-network leg | One presigned PUT/GET from an Egyptian connection | Phase 2 acceptance |
| K3 physical-device leg | Start the phone bridge or attach devices | Phase 3 acceptance |
| Two offline signing-key copies | Copy keystore + passphrase record to two offline media | Before APK signing in Phase 3 |

Do not start the local LLM endpoint as part of a repository task.

## 5. Exact next action

A fresh session must:

1. Read `AGENTS.md`, `docs/STATE.md`, this handover, and `docs/adr/README.md`.
2. Run `bash scripts/verify-state.sh`.
3. Recall the `project:dr-pargal-academy` bank facts.
4. Produce the 10-line situation report and stop on any fact conflict.
5. Then start **Increment 2 (contracts)** on a branch from `main`, PR-only: Zod schemas, `@hono/zod-openapi` document, generated client, contract tests — including the no-birth-date rejection and the `NOT_FOUND` / `INTERNAL_ERROR` contract.

No application code before the cold-start report. No production launch, no public student ingress, no payment charging.

## 6. Gates for later increments

- **UI gate:** `tools/guards` runs in `pnpm test` and rejects hex colors and raw user-facing strings in `apps/**`.
- **Theme/language:** visual tests for light/dark and Arabic/English land with Increment 6 (admin) and Phase 3 (mobile).
- **Strix:** static review is owed at the Phase 1 exit gate with the caps above.
- **Backups:** the restore drill is the proof, not the backup job (Increment 8).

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

## 8. Memory bank index

The durable facts are in the `hermes-myai` bank under `project:dr-pargal-academy`. This round added: ADR-0011 (`d4130b85`), Increment 1 state (`1270fb8c`), the Strix blocker (`a3e4757a`), the conflict resolution (`71ac8ba9`), the theme/language ruling, the P-B/P-C approvals, and the private alert destination. Retrieve with `list_memories(tags=["project:dr-pargal-academy"], tags_match="all_strict")`.

## 9. Cold-start checklist

- [ ] Read AGENTS, STATE, this handover, ADR index.
- [ ] `bash scripts/verify-state.sh` passes.
- [ ] Bank recall returns the current project facts.
- [ ] Situation report covers phase, deployed SHA, health, migration count, decisions, backup, issues, next action, signing fingerprint, storage bucket.
- [ ] No fact is accepted from conversation alone.

## 10. Known issues

- Strix static review blocked on the downed local endpoint; owed at the Phase 1 exit gate.
- No real schema or migration yet; the smoke table is created and dropped inside the test.
- The API does not import `db` yet.
- Physical Android device unavailable; phone bridge down.
- Egyptian-network K1 leg not run.
- Two offline signing-key copies pending.
- Android registration deferred; the 2027 verification wave remains a post-launch risk.
