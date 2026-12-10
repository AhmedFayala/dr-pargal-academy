# Project State

**Phase:** Phase 1 in progress — Increment 2 delivered in PR #8, awaiting owner approval.
**Last updated:** 2026-12-10 (Increment 2 close, Africa/Cairo).
**Deployed application:** none. No production service exists.
**Repository:** https://github.com/AhmedFayala/dr-pargal-academy (public).
**Current handover:** `docs/SESSION-HANDOFF.md`.

## Phase 1 decisions (owner, 2026-12-10)

| ID | Decision | Status |
|---|---|---|
| P-A | No birth date in Phase 1 identity data. ADR-0011 supersedes the birth-date clause in ADR-0006, ADR-0010, and spec 0002. | Done |
| P-B | `staging.ahmedsaleh.pro` with a project-scoped Cloudflare Tunnel and Access, for Increment 7. No public port, no UFW change. | Approved |
| P-C | Email alerting for Increment 9. The destination is held privately outside this repository; local alerts remain the backup. | Approved |
| P-D | Light and dark mode, Arabic and English, are foundation capabilities (AGENTS.md owner ruling 9). | Law |

## Phase 1 approval conditions (owner, 2026-12-10)

| # | Condition |
|---|---|
| 1 | Scope: monorepo, auth, entitlement ledger, staging, backups, monitoring, API contract. |
| 2 | No production launch, no public student ingress, no payment charging. |
| 3 | K1 Egyptian-network leg gates **Phase 2 acceptance**. |
| 4 | K3 physical-device leg gates **Phase 3 acceptance**. |
| 5 | Two offline signing-key copies are the owner's action **before code depends on the key**. |
| 6 | **No direct commits to `main`.** Every change goes through a PR with green checks. Owner approves PRs touching infra, migrations, workflows, ADRs, and security; the agent may admin-merge docs/CI-only PRs with the reason recorded. |
| 7 | **Remove birth date from registration data** unless counsel justifies it. Do not collect personal data that serves no decision. |
| 8 | 4K capacity gate accepted for launch. |
| 9 | Projects board is optional; the documented fallback (`docs/PROJECT-BOARD.md`) is enough. |
| 10 | Sessions end at **350k–450k context**. The close procedure is project law. |

## Current facts

| Fact | Value | Verified |
|---|---|---|
| Host | `MyAi`, Ubuntu 26.04.1 LTS, kernel 7.0.0-43, 8 vCPU, 15,430 MiB RAM | 2026-12-10 |
| Docker | 29.9.1, Compose 5.6.0, cgroup v2 | 2026-12-10 |
| R2 buckets | `dpa-sources`, `dpa-media`, `dpa-artifacts`, `dpa-backup` | 2026-12-10 |
| Domain | `ahmedsaleh.pro` on Cloudflare; `app`, `academy`, `media`, `get` reserved | 2026-12-10 |
| Staging hostname | `staging.ahmedsaleh.pro` approved for Increment 7; **not created** | 2026-12-10 |
| Android package | `pro.ahmedsaleh.drpargal` (no production APK yet) | 2026-12-10 |
| Signing key | RSA 4096; SHA-256 `B0:42:FD:DD:D2:02:E7:1F:BB:8D:DA:96:AD:D3:F9:95:B6:06:84:CF:20:F9:B1:4F:CF:6B:A1:BB:AF:DB:89:01` | 2026-12-10 |
| Signing custody | Encrypted keystore `/etc/dr-pargal/keys/drpargal-release.p12.enc`; off-host R2 copy; owner-transfer copy; **two offline copies pending owner** | 2026-12-10 |
| Repository settings | Public; ruleset `main-protection` id 29192522; required checks `verify`, `security`, `analyze`; 1 review; no force push/deletion | 2026-12-10 |
| Secret scanning | Enabled + push protection enabled | 2026-12-10 |
| Code scanning | CodeQL `actions` workflow green; 0 alerts | 2026-12-10 |
| Dependabot | Alerts + security updates enabled; Actions ecosystem only | 2026-12-10 |
| Review workflow | PR-only; docs/CI-only may be admin-merged with reason recorded; protected paths need owner approval | 2026-12-10 |
| Phase 1 Increment 1 | Delivered in PR #7; branch `feat/phase1-foundation`; code commit `04e3f4d` | 2026-12-10 |
| Phase 1 Increment 2 | Delivered in PR #8; branch `feat/phase1-increment2-contracts`; awaiting owner approval | 2026-12-10 |
| Contract v1 | OpenAPI 3.1.0, 14 paths, 26 schemas; snapshot `2e63a4e7…`; client `5529dacb…` | 2026-12-10 |
| Error envelope | `error` code + `messageKey` + validation issue codes; `ar`/`en` coverage test | 2026-12-10 |
| Toolchain | Node 26.12.0, pnpm 12.15.0, TypeScript 6.0.3, Hono 4.13.24, Drizzle 0.45.4, PostgreSQL 18.7; contracts add zod 4.6.7, zod-to-openapi 9.1.0, openapi-typescript 7.13.0 (generator TS 5.9.3) | 2026-12-10 |
| Test suite | **66 tests / 13 files** (65 pass + 1 DB smoke skip locally; CI runs the DB leg) | 2026-12-10 |
| Theme foundation | `packages/design-tokens`: light + dark semantic tokens, WCAG AA body contrast | 2026-12-10 |
| Language foundation | `packages/i18n`: `ar` + `en` key-identical catalogs, Intl number/date/plural | 2026-12-10 |
| UI guard | `tools/guards` rejects hex colors and raw user-facing strings in `apps/**`; canary proven | 2026-12-10 |
| Alert destination | Approved for Increment 9; held privately outside the repository | 2026-12-10 |
| Production ingress | None. No public hostname for this project is live. | 2026-12-10 |
| Session limit | End sessions at 350k–450k context | 2026-12-10 |

## Phase 0 — closed

- [x] Public repository created; ruleset, secret scanning, push protection, CodeQL, Dependabot, labels, milestones.
- [x] `AGENTS.md`, ADRs 0001–0011, specs 0001–0002, cold-start runbook, verification template, legal drafts.
- [x] K1 storage: local PUT/GET/CORS/expiry/multipart pass; **Egyptian-network leg blocked**.
- [x] K2 transcode: 1080p full ladder 17:22, 466 MB peak, VMAF 93.96/96.78, text legible; **4K capacity-gated** (2160p 19:31, 1440p 10:29).
- [x] K3 player: emulator PASS (AES-128, position 625.411 s, pause/resume/seek, watermark, FLAG_SECURE); **physical/4G blocked**.
- [x] K4 signing key: RSA 4096, encrypted, fingerprint recorded; registration deferred.
- [x] Baseline load/disk + disk guard installed and tested.
- [x] Phase 0 gate report `docs/verification/PHASE0-GATE.md`; owner approved Phase 1 with conditions.

## Phase 1 — increments

| # | Increment | Status | Evidence |
|---|---|---|---|
| 1 | Monorepo skeleton + pinned-toolchain smoke | **Delivered in PR #7** | 32 tests; `docs/verification/INCREMENT-1-SECURITY.md`; archify + graphify receipts |
| 2 | Contracts | **Delivered in PR #8; awaiting owner approval** | 66 tests; `docs/verification/INCREMENT-2.md`; ADR-0012; spec 0003; graphify receipt |
| 3 | Database, roles, migrations | Planned | — |
| 4 | Auth (no birth date) | Planned; ADR-0011 done | — |
| 5 | Entitlement ledger | Planned | — |
| 6 | Admin skeleton (theme + ar/en) | Planned | — |
| 7 | Staging ingress (`staging.ahmedsaleh.pro`) | Planned; P-B approved | — |
| 8 | Backups + restore drill | Planned | — |
| 9 | Monitoring + email alerting | Planned; P-C approved | — |
| 10 | Phase 1 exit gate | Planned; Strix static review owed | — |

## Phase 1 — next actions

1. Owner reviews and merges PR #8 (Increment 2).
2. A fresh session performs the cold start, then Increment 3 (database, roles, migrations) only after PR #8 is merged.
3. Increments 4–10 proceed in dependency order; one increment per session.
4. Keep production launch, public student ingress, and payment charging closed.
5. Close K1 Egyptian leg before Phase 2 acceptance; K3 physical leg before Phase 3 acceptance.
6. Owner: copy the signing key + passphrase record to two offline media before any APK signing.

## Blocked / owner actions

| Item | Owner action | Gates |
|---|---|---|
| Strix static review | Start the local LLM endpoint or authorize an alternative; stay within `--max-budget 1.00 --max-turns 8` | Phase 1 exit gate |
| K1 Egyptian-network leg | Run one presigned PUT/GET from an Egyptian connection | Phase 2 acceptance |
| K3 physical-device leg | Start the phone bridge or attach a low-end and mid-range Android device | Phase 3 acceptance |
| Two offline signing-key copies | Copy encrypted keystore + passphrase record to two offline media | Before APK signing in Phase 3 |
| Projects v2 board | Optional; `gh auth refresh -s project` if wanted | Nothing |

## Known issues

- Strix static review is **blocked** on the downed local endpoint and **owed at the Phase 1 exit gate**; deterministic scans (semgrep, trivy, gitleaks, pnpm audit) are clean except one accepted semgrep MEDIUM on the 7-day release-age recommendation (24h enforced; rationale in `docs/verification/INCREMENT-2.md`).
- No endpoint beyond `/health/live` is implemented; the v1 contract is not exercised against a runtime.
- The generated client `@dr-pargal/contracts/client` is not yet consumed by admin or mobile.
- `tools/contracts-gen` pins TypeScript 5.9.3 locally for the `openapi-typescript` `^5` peer; the workspace compiler remains 6.0.3.
- No real database schema or migration exists; the PostgreSQL smoke creates and drops its own table inside the test.
- The API does not import `db` yet; persistence wiring is Increment 3/5.
- No physical Android device is attached (`adb devices` empty) and the phone reverse bridge is down (`127.0.0.1:2222` absent).
- The Egyptian-network leg of K1 cannot be run from Amsterdam; it needs an Egyptian vantage.
- Android developer registration is deferred by owner ruling; the 2027 verification wave remains a known post-launch risk.
- Theme and language foundations exist, but visual tests for both themes and both languages land with the admin (Increment 6) and mobile (Phase 3) increments.
