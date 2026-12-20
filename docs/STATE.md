# Project State

**Current state (2026-12-20, Layer 3 complete — internal release 3 live):** code PR **#105** merged as **`3401a0de3226034b3679b58399e24a2ce45d1009`** (head `955b4941200d1e26863714f42c14905e740254dd`; verify/security/analyze/CodeQL green; admin merge comment `7882439777`), docs close-out PR on `docs/layer3-closeout`; forced `pnpm check` 20/20 cached 0 — **766 tests / 102 files** (mobile 257/45; +8/+0 vs 758/102); **eight review mediums resolved** (runtime jump dropped with evidence; pure `authFrame` centre-exact with measured top row; direction guard + App test; `Animated` 180ms IME lift with Android bar inset and focus reveal; Brand shrink chain + top-row geometry 320/359/360/393; font-retry single-flight busy test; Layer 2 record correction and HANDOFF checkpoint retrofit); **trial seed** one marker-aware transaction with assertions, staging verified (login 200, 3 courses, 2 entitlements; sessions 0/0; password in chat only); **receipts** 56 recaptured (98 kept) + 14 proofs, manifest/README reconciled; **release 3:** 1.0.2 / versionCode 3, arm64-v8a, 25,932,592 B, SHA-256 `d592c262805b3627d89935fd2fecce7426cfc67ab8831a48da7e2d322aabfdbe`, Phase-0 cert `b042fddd…89:01`, identical on `/srv/drpargal/releases/`, GitHub prerelease `v1.0.2-internal.3` and `https://pargal.ahmedsaleh.pro/downloads/`; site row + staging row `01a29252-6f7c-76ee-9ac2-8d20fd6ef2f8`; gate v1/v2 available→3, v3 false; x86_64 install-over + release embedded cold start verified; **next: large in-app update flow.**
**Previous close-out:** 2026-12-20 (Layer 2 auth-screen composition: branch `feat/layer2-auth-composition` on `d8008c1`, PR #104; forced `pnpm check` 20/20, cached 0, 758 tests / 102 files (mobile 249/45); ADR-0041; 98 receipts; debug APK 162,942,636 B sha256 `e381cc38…`; staging untouched.)
**Previous close-out:** 2026-12-20 (first-impression polish + internal release 2: tags `staging-2026.12.20.2` → `fe6ebc4`; PRs #93–#101 and site PR #37 merged with verify/security/analyze/CodeQL green; forced `pnpm check` 20/20, cached 0, 725 tests / 99 files (mobile 216/42); release 1.0.1 / versionCode 2 Phase-0 signed arm64-v8a 25,925,432 B SHA-256 `0647cc16813dff1004e141d27ab2e9d3fe3c5c29895d750325fcc675328a90a3`, identical on server/GitHub prerelease/site; staging `app_releases` v2 min 1 essential false; 94 receipts + launch-motion + icon proof + credit receipts; trial account seeded; ADR-0039; full record `docs/verification/INCREMENT-FIRST-IMPRESSION-POLISH.md`. Physical POCO verification remains owner action.)
**Earlier phase history:** Increment 3 merged as `35fdcb9` (PR #11); ADR-0017 merged as `2b4d5d5` (PR #14); Increment 4 (auth) merged as `f506570` (PR #15); Increment 5 (entitlement ledger) merged as `4608385` (PR #18); **Increment 7 (staging ingress) merged as `4d1fe3a3df3b8231214053f1760d6f717747e723` via PR #20 under owner approval.** **Increment 8 (backups and restore drill) is merged as `fee7e2764851d729413fa1244f7c3a6cfb7a46f1` via PR #22 under owner approval.** **Increment 9 (monitoring and email alerting) is merged as `eebc7bf5985928eec68ac01865f0b4043049df92` via PR #24 under owner approval (ruleset bypass, recorded).** **Increment 10 (Phase 1 exit gate) is merged as `f712f18` via PR #26 under owner approval (conditional; ruleset bypass, recorded).** **Increment 11 (security hardening, KI-46–KI-49) is merged as `3c8efe3` via PR #27 under owner approval and deployed as `staging-2026.12.11.2`; security acceptance is effective (gate §16).** **Increment 12 (multi-provider email transport) is merged as `df3d03b` via PR #33 under owner approval and deployed as `staging-2026.12.11.3`; ADR-0023 is owner-ratified and accepted; live Resend and Mailjet sends, the forced-failure drill, both backup warm-ups, and the monitor alert path are observed; 22/22 tunnel smoke and nine monitor signals green; received Authentication-Results remain unverified (no inbox access).** **D1 is approved (2026-12-15) with the six rulings recorded in `docs/design/D1-APPROVAL-2026-12-15.md`; Increment 6 code is merged — tokens `0aa1579` (PR #39), admin auth foundation `68e0d79` (PR #42), section API `457840f` (PR #43), SPA `75b6a12` (PR #44) — and task 2 deployed it to staging behind a single-owner Access gate as `staging-2026.12.15.1` (`d9607a9…`) with a removable synthetic seed; **task 3 first half prepared gate-bound owner self-enrolment on `staging-2026.12.15.2` (`22e214f…`, migration 0007, ADR-0025); the owner completed enrolment (password + confirmed TOTP, 1 active admin `31d6722c2d8f`; 1 locked placeholder `12b35d6d6da4`), completed the positive step-up checkpoint 2026-12-15 20:16 Africa/Cairo (`report.export`, CSV 45 rows), and task 4 live acceptance found F1 (`GET /v1/admin/audit` 500 after four append-only refusal rows carried `target_id=''`); PR #52 fixed it at the root (create paths write NULL, legacy empty targets normalised to null on the read path, contract unchanged, regression tests) and `staging-2026.12.15.3` (`2aeddfb…`) deployed it with live retest green; task 5 step-up elevation window (ADR-0026) is merged as `69af18d` via PR #54 under owner approval and deployed as `staging-2026.12.15.4` (`69af18d…`, migration 0008); the 36/36-check synthetic-identity live proof passed and the owner checkpoint is prepared; task 5 visual review is not started and nothing is public.** **Part 1 of the 2026-12-18 follow-up (subscription upgrade rule, expiry, plan-scoped counts; ADR-0027/spec 0008) is merged as PR #61 (squash; owner assignment and ruleset bypass recorded); Part 2 (definition labels) is merged as PR #62 and Part 3 (paste code, 320/390 overflow, header, definition rows) is merged as PR #63 — 2026-12-18; 371 tests / 42 files, receipts 0 failures; deployed as `staging-2026.12.18.2` (`f649b6f`, PR #64 close-out) with migration 0010 and live verification green.** **The 2026-12-18 correction round (11 owner-assigned defects) is merged as PR #69 `844258d` (search/course detail/Overview KPI/dialog gating), PR #70 `25a02b6` (audit `denied` before execution, migration 0011), PR #71 `f7a93be` (table token integrity, wide desktop, design-tokens 0.4.0) and PR #72 `9516a5f` (in-system date control, numeral policy, course/lecture affordances); 401 tests / 48 files, all receipts 0 failures; deployed as `staging-2026.12.18.4` (receipt `20261218T184352Z`, 12 migrations, health 200/200, deployed-bundle probe 0 failures).**
**Previous close-out:** 2026-12-20 (**A1 final fix — PR #90; H1–H3 and M1–M7 fixed with regression tests, M8 recorded for the glass-gate pass; forced `pnpm check` 20/20, cached 0, 686 tests / 89 files (mobile 184/34, worker 13/4; source truth corrected from the PR #89 684/91 claim after removing 12 duplicated compiled worker tests / 3 dist files); typecheck, lint, boundaries, guards, docs-check, naming green; contract unchanged `e96bb757…`/`aa1cfcbd…`; no rendered surface changed so 88 receipts remain untouched; ADR-0037, spec 0014 amended; graphify 4,578 / 10,881 / 240 at 6565ba5 (402/402 modeled code files); staging untouched; full record `docs/verification/INCREMENT-A1-FINAL-FIX.md`.**)
**Previous close-out:** 2026-12-20 (**A1 hardening — PR #89; H1–H7 + M1–M8 fixed with regression tests; forced `pnpm check` 20/20, cached 0, 684 tests / 91 files recorded (+46/+11 vs 638/80; mobile 171/34; later corrected to 672/88 source truth — 684/91 double-counted 12 compiled worker tests in 3 dist files); typecheck, lint, boundaries, guards, docs-check, naming green; contract unchanged `e96bb757…`/`aa1cfcbd…`; debug APK rebuilt 51,957,568 bytes sha256 `b4557441…` (x86_64, debug keystore; no release APK); merged release manifest only INTERNET + AndroidX self-defined permission (debug adds template SYSTEM_ALERT_WINDOW); 88 emulator receipts (21 screens × ar/en × light/dark + 4 at 320dp/font-1.3 verify/home) with `apps/mobile/receipts/manifest.json`, changed surfaces recaptured; verify/security/analyze/CodeQL green on the final head; staging untouched, no backend change; ruleset bypass recorded in PR #89; graphify 4,555 / 10,825 / 239 at 8895cc7; ADR-0036; spec 0014 amended; full record `docs/verification/INCREMENT-A1-HARDENING.md`.**)
**Previous close-out:** 2026-12-20 (**A1 student Android app shell — PR #88; forced `pnpm check` 20/20, 638 tests / 80 files (+125/+23 vs 513/57; mobile 125/23); contract unchanged `e96bb757…`/`aa1cfcbd…`; debug APK 51,957,452 bytes sha256 `467b1b26…`; 84 emulator receipts (20 screens × ar/en × light/dark + 4 at 320dp/font-1.3 verify/home); verify/security/analyze/CodeQL green on the final head; staging untouched, no backend change; ruleset bypass recorded in PR #88; graphify 4,378 / 10,460 / 222; full record `docs/verification/INCREMENT-A1-APP-SHELL.md`.**)
**Previous close-out:** 2026-12-19 (**B1–B4 hardening increment live on annotated tag `staging-2026.12.19.6` → `23a0d61fe62b2d756d2c8179efae4495028a2167`; PR #86 squash; verify, security, analyze, CodeQL green on head `262850a`; forced `pnpm check` 19/19, 513 tests / 57 files (+15/+1 vs 498/56); 16 migrations (`0015_slug_length` checks only, 28 tables unchanged); contract OpenAPI `e96bb757…` / client `aa1cfcbd…`; live probe 18/18 steps, baseline restored exactly from post-deploy dump; pre-deploy dump `90bea585…`; post-deploy baseline `425d68a8…`; receipt `20261219T174850Z-staging-2026.12.19.6.json`; code rollback to `.5` is safe for normal traffic, full rollback restores pre-deploy dump or drops 0015 checks; graphify 3,862 / 8,746 / 200; full record `docs/verification/INCREMENT-B1-B4-HARDENING.md`.**)
**Previous close-out (B4):** 2026-12-19 ( entitlement read enrichment, entitlement history, and student subscription quote live on annotated tag `staging-2026.12.19.5` → `200327e`; PR #84; forced `pnpm check` 19/19, 498 tests / 56 files; 15 migrations (no schema change); contract OpenAPI `f8923d12…` / client `06d22b40…`; live probe 22/22 steps, baseline restored from the post-deploy dump; pre-deploy dump `8a3d0cf9…`; rollback to `.4` needs no dump restore; graphify 3,785 / 8,732 / 187; full record `docs/verification/INCREMENT-B4-ENTITLEMENTS.md`. Previous: **student app B3: student catalog read API, bilingual course titles and lesson publication metadata live on annotated tag `staging-2026.12.19.4` → `d8cae8d`; PR #81; forced `pnpm check` 19/19, 481 tests / 55 files; 15 migrations; contract OpenAPI `0fede297…` / client `127b8e30…`; live probe 20/20 steps, baseline restored from the post-deploy dump; pre-deploy dump `a410fddf…`; rollback to `.3` needs no dump restore; graphify 3,724 / 8,575 / 192; full record `docs/verification/INCREMENT-B3-STUDENT-CATALOG.md`. Previous: **student app B2b: profile update and consent read-back live on annotated tag `staging-2026.12.19.3` → `0eb1bd6`; PR #79; forced `pnpm check` 19/19, 465 tests / 53 files; 14 migrations (no schema change); contract OpenAPI `06ada16a…` / client `588d17c6…`; live probe 25/25 steps, baseline restored from the post-deploy dump; pre-deploy dump `4dc29a14…`; rollback to `.2` is code-only; graphify 3,666 / 8,391 / 196; full record `docs/verification/INCREMENT-B2B-PROFILE-CONSENT.md`. Previous: **student app B2: device registry, three-device cap and scoped device-management session live on annotated tag `staging-2026.12.19.2` → `db76701`; PR #77; forced `pnpm check` 19/19, 453 tests / 52 files; 14 migrations; contract OpenAPI `f18c4462…` / client `21196f7f…`; live probe 21/21 steps, baseline restored from the post-deploy dump; pre-deploy dump `a3a39f53…`; rollback to `.1` is code-only and drops cap enforcement; graphify 3,823 / 8,301 / 214; full record `docs/verification/INCREMENT-B2-DEVICE-REGISTRY.md`. Previous: **student app B1: app-config update gate live on annotated tag `staging-2026.12.19.1` → `b78ff86`; PR #75; forced `pnpm check` 19/19, 423 tests / 50 files; 13 migrations; contract OpenAPI `f754d240…` / client `81b54411…`; live probe 14/14 cases, baseline restored; pre-deploy dump `9c4a62bc…`; rollback to `.4` needs no dump restore; graphify 3,734 / 8,045 / 205; S0 blocked on a low-end device; full record `docs/verification/INCREMENT-B1-APP-CONFIG.md`.** Previous: correction round deployed as annotated tag `staging-2026.12.18.4` → `9516a5f`; forced `pnpm check` 19/19, 401 tests / 48 files; contrast 332/0, matrix 20+8/0, parity 0 px, usability 60 layout / 40 state / 16 parser / 5 races / 15 surfaces / 7 privacy / 84 button sweep / 16 topbar / 8 focus / 2 keyboard / 6 zoom / 4 forced colours / 5 motion / 0 failures, corrections 160/0, consistency 0, action labels 36/0; receipt `20261218T184352Z`, previous `.3`, static `15c4a7f8…` = fresh build, pre-deploy dump `16ed286f…`, 12 migrations, gate unchanged 1 allow / 0 service tokens, deployed-bundle probe 0 failures; full record `docs/verification/INCREMENT-6-DASHBOARD-CORRECTIONS.md`**).
**Deployed application:** staging only — API at `https://staging.ahmedsaleh.pro` and admin dashboard at `https://dashboard.ahmedsaleh.pro` (single-owner Cloudflare Access gate), from tag `staging-2026.12.20.2` (`fe6ebc4`).
**Repository:** https://github.com/AhmedFayala/dr-pargal-academy (public).
**Current handover:** `docs/SESSION-HANDOFF.md`.

## Phase 1 decisions (owner, 2026-12-10)

| ID | Decision | Status |
|---|---|---|
| P-A | No birth date in Phase 1 identity data. ADR-0011 supersedes the birth-date clause in ADR-0006, ADR-0010, and spec 0002. | Done |
| P-B | `staging.ahmedsaleh.pro` with a project-scoped Cloudflare Tunnel and Access, for Increment 7. No public port, no UFW change. | Approved |
| P-C | Email alerting for Increment 9. The destination is held privately outside this repository; local alerts remain the backup. | Approved |
| P-D | Light and dark mode, Arabic and English, are foundation capabilities (AGENTS.md owner ruling 9). | Law |
| P-E | Brand naming (2026-12-11): Arabic short form for UI and logo, full Arabic form for legal documents, English unchanged. `pargal.ahmedsaleh.pro` canonical; `bergel.ahmedsaleh.pro` retired. | Done; O-1 closed 2026-12-11 |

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

## Sequencing ruling (owner, 2026-12-10)

Backend first, completely: all backend increments finish before any frontend or design work. The admin dashboard follows the backend and a separate design phase **D1**, where the owner approves brand, style, and design system. `packages/design-tokens` and `packages/i18n` remain foundation only until D1.

| Order | Increment |
|---|---|
| 1 | Increment 3 — database, roles, migrations |
| 2 | Increment 4 — auth (no birth date; non-enumeration timing, reset tokens, idempotency) |
| 3 | Increment 5 — entitlement ledger and paginated reads |
| 4 | Increment 7 — staging ingress |
| 5 | Increment 8 — backups and restore drill |
| 6 | Increment 9 — monitoring and email alerting |
| 7 | Increment 10 — Phase 1 exit gate |
| 8 | **D1 — owner design phase** (brand, style, design system) |
| 9 | Increment 6 — admin dashboard |

Increment numbers are stable; the order is the ruling.

## Current facts

| Fact | Value | Verified |
|---|---|---|
| Host | `MyAi`, Ubuntu 26.04.1 LTS, kernel 7.0.0-43, 8 vCPU, 15,430 MiB RAM | 2026-12-10 |
| Docker | 29.9.1, Compose 5.6.0, cgroup v2 | 2026-12-10 |
| R2 buckets | `dpa-sources`, `dpa-media`, `dpa-artifacts`, `dpa-backup` | 2026-12-10 |
| Domain | `ahmedsaleh.pro` on Cloudflare; `app`, `academy`, `media`, `get` reserved | 2026-12-10 |
| Brand site hostname | `pargal.ahmedsaleh.pro` **canonical**, proxied CNAME → tunnel `bf47c098…`, origin `127.0.0.1:8080`; `bergel.ahmedsaleh.pro` retired 2026-12-11 (NXDOMAIN, rule and Access app removed) | 2026-12-11 |
| Arabic brand | Short form (UI/logo) `د. برجل اكاديمي`; full form (legal) `أكاديمية الدكتور برجل` | 2026-12-11 |
| Staging hostname | `staging.ahmedsaleh.pro` live behind Cloudflare Access; tunnel `drpargal-stg-ingress` (`23306e9b…`), 4 QUIC connections | 2026-12-10 |
| Dashboard hostname | `dashboard.ahmedsaleh.pro` proxied CNAME → same `drpargal-stg-ingress` tunnel and loopback origin; Access app `91500ada…` with one allow policy (owner alert email only); tag `staging-2026.12.19.6` | 2026-12-19 |
| Android package | `pro.ahmedsaleh.drpargal` (no production APK yet) | 2026-12-10 |
| Student app A1 | Debug APK only: **51,957,568 bytes**, sha256 `b4557441198c9fb6ee0d85067aba3207d93b6214df9f5a43e7f0e8e1fda08c6b`, x86_64, `pro.ahmedsaleh.drpargal` 1.0.0/1, debug keystore; no release APK (release key untouched; template release block still points at the debug keystore — blocked until replaced, verification §2.6); **88 emulator receipts** + `apps/mobile/receipts/manifest.json`; merged release manifest only `INTERNET` + AndroidX self-defined permission; staging untouched | 2026-12-20 |
| A1 hardening | PR #89 on `fix/a1-hardening` from `9a3b9ae`: commits `e3aca6b` checkpoint, `79f7b7c` code+tests, `8895cc7` receipts; H1–H7 and M1–M8 fixed/refuted with regression tests; 171 mobile tests / 34 files (684/91 recorded; corrected source truth 672/88); ADR-0036, spec 0014 amended, `docs/verification/INCREMENT-A1-HARDENING.md` §2; staging untouched | 2026-12-20 |
| A1 final fix | PR #90 on `fix/a1-final-fixes` from `6b63519`: commits `1cacbf6` checkpoint, `f3e04ce` H1 splash, `fe8c087` H2/M1/M2 consent, `23a22e3` H3 store queue, `7b5b72a` M4 retry identity, `7d9feb6` M3 OTP cap, `30705cf` M5 history dedupe, `40d23cf` M7 loopback guard, `6565ba5` M6 worker runner; 184 mobile tests / 34 files (686/89 total); ADR-0037, spec 0014 amended, `docs/verification/INCREMENT-A1-FINAL-FIX.md`; no receipts changed; staging untouched | 2026-12-20 |
| Layer 1 launch/preferences | PR #103 on `fix/layer1-launch-preferences` from `49c5b7f`: `f0d9bf1` checkpoint, `56be172` implementation + tests + receipts + ADR-0040, docs close-out; 228 mobile tests / 42 files (737/99 total; +12/+0 vs 725/99); launch receipts + handoff.json + 5 motion frames + manifest/README; debug APK 162,942,640 B sha256 `9f4e395d…`; staging untouched | 2026-12-20 |
| Layer 2 auth composition | PR #104 on `feat/layer2-auth-composition` from `d8008c1`: `1cc1862` checkpoint, `c389141` implementation + tests + receipts + ADR-0041, docs close-out; mobile 249 tests / 45 files (758/102 total; +21/+3 vs 737/99); 98 receipts (84 matrix + 14 extras) with 40 matrix recaptured, 8 320dp extras, `auth-proof/` keyboard + scrolled + geometry; debug APK 162,942,636 B sha256 `e381cc38…`; staging untouched | 2026-12-20 |
| Layer 3 review + release 3 | PR #105 merged as `3401a0d` (head `955b494`); 766 tests / 102 files (mobile 257/45, +8/+0); ADR-0042; 56 recaptured shots (98 kept) + `auth-proof/` 5, `top-row/` 5, `keyboard-lift/` 4; trial seed atomic/marker-aware verified live; release 3 1.0.2/3 25,932,592 B sha256 `d592c262…` identical server/GitHub/site; staging `app_releases` row `01a29252-6f7c-76ee-9ac2-8d20fd6ef2f8`; gate v1/v2 available, v3 false; install-over + release cold start verified | 2026-12-20 |
| Signing key | RSA 4096; SHA-256 `B0:42:FD:DD:D2:02:E7:1F:BB:8D:DA:96:AD:D3:F9:95:B6:06:84:CF:20:F9:B1:4F:CF:6B:A1:BB:AF:DB:89:01` | 2026-12-10 |
| Signing custody | Encrypted keystore `/etc/dr-pargal/keys/drpargal-release.p12.enc`; off-host R2 copy; owner-transfer copy; **two offline copies pending owner** | 2026-12-10 |
| Repository settings | Public; ruleset `main-protection` id 29192522; required checks `verify`, `security`, `analyze`; 1 review; no force push/deletion | 2026-12-10 |
| Secret scanning | Enabled + push protection enabled | 2026-12-10 |
| Code scanning | CodeQL `actions` workflow green; 0 alerts | 2026-12-10 |
| Dependabot | Alerts + security updates enabled; Actions ecosystem only | 2026-12-10 |
| Review workflow | PR-only; docs/CI-only may be admin-merged with reason recorded; protected paths need owner approval | 2026-12-10 |
| Phase 1 Increment 1 | Delivered in PR #7; branch `feat/phase1-foundation`; code commit `04e3f4d` | 2026-12-10 |
| Phase 1 Increment 2 | Merged in PR #8 as `58d7b46`; branch `feat/phase1-increment2-contracts`; 18 paths, three gaps closed | 2026-12-10 |
| Phase 1 Increment 3 | **Merged in PR #11 as `35fdcb9`** (squash, 2026-12-10T17:27:36Z); 14 tables + 1 view, 4 roles, 3 migrations, RLS on 7 tables | 2026-12-10 |
| Phase 1 Increment 4 | **Merged as `f506570` via PR #15** (squash, 2026-12-10); 4 auth tables, 4 pre-auth seams, RLS on 9 tables, Argon2id pool, EdDSA+JWKS, device-bound refresh, GCRA limiter, outbox worker; 129 tests / 15 files; `docs/verification/INCREMENT-4.md` | 2026-12-10 |
| Phase 1 Increment 5 | **Merged as `4608385` via PR #18** (squash, 2026-12-10T20:43:35Z); migration `0004` adds `seq` identity + `app.append_entitlement`; admin grant/revoke, derived reads, reconciliation CLI; 149 tests / 18 files; `docs/verification/INCREMENT-5.md` | 2026-12-10 |
| Rate-limit ADR | ADR-0017 **merged as `2b4d5d5` via PR #14**; measured counters 19,824 ops/s vs 458 hashes/s; PostgreSQL only, revisit trigger recorded | 2026-12-10 |
| Contract v1 | OpenAPI 3.1.0, 20 paths, 36 schemas; snapshot `defbb17c…`; client `8f26f24…`; 12 error codes; `/health/ready` added | 2026-12-10 |
| Auth contract | Non-enumerating register/resend/reset request; 6-digit verification code vs long hashed single-use reset token; `Idempotency-Key` on every POST; body limits | 2026-12-10 |
| Error envelope | `error` code + `messageKey` + validation issue codes; `ar`/`en` coverage test | 2026-12-10 |
| Toolchain | Node 26.12.0, pnpm 12.15.0, TypeScript 6.0.3, Hono 4.13.24, Drizzle 0.45.4, drizzle-kit 0.31.11, PostgreSQL 18.7; contracts add zod 4.6.7, zod-to-openapi 9.1.0, openapi-typescript 7.13.0 (generator TS 5.9.3) | 2026-12-10 |
| Test suite | **686 tests across 89 files** on the forced workspace run (mobile 184/34, api 234/22, email 34/4, core 32/5, contracts 47/1, db 43/3, worker 13/4, contracts-gen 22/2, config 12/1, design-tokens 15/3, admin 29/6, i18n 14/1, guards 7/3; DB leg runs with `DPA_TEST_ADMIN_URL`; `TURBO_FORCE=true pnpm check` 20/20 tasks, cached 0; 89 test files verified by `git ls-files`; source truth after excluding 3 compiled worker dist test files / 12 tests) | 2026-12-20 |
| Database | 28 tables + `entitlement_access` view; **16 forward-only migrations** (`0007` `admin_enrolments`; `0008` `admin_sessions.elevated_until` + column UPDATE grant; `0009` `admin_audit_total`; `0010` subscription upgrade; `0011` `audit_log_outcome_ck` accepts `denied`; `0012` `app_releases.release_notes_url` + `app_releases_notes_url_ck`; `0013_device_registry` `device_notices` + widened `auth_tokens_kind_ck` + one-time device trim; `0014_bilingual_catalog` `courses.title_ar`/`title_en` + checks + copy-not-translation backfill, `lessons.published_at` + `lessons_published_at_ck` + `app.set_lesson_published_at()` trigger; `0015_slug_length` `courses_slug_len_ck` + `plans_slug_len_ck`); staging has **16 applied**; applies from zero and re-runs as a no-op | 2026-12-19 |
| Database roles | `dpa_owner` NOLOGIN; `dpa_migrator`, `dpa_app`, `dpa_readonly` LOGIN; none superuser/BYPASSRLS | 2026-12-10 |
| RLS | Enabled on **14** tables (all user-subject tables incl. `device_notices`, admin tables); **43** policies; audit `unprotected_user_data_tables=0`; denial matrix 21 DB tests | 2026-12-19 |
| Entitlement ledger | Append-only; `seq` is a database-assigned identity total order; app `INSERT`/`SELECT` only; trigger blocks UPDATE/DELETE for owner (`23001`); cross-subject writes only through `app.append_entitlement` | 2026-12-10 |
| EXPLAIN | Five hot queries, five Index Scan plans; `docs/verification/explain-increment-3.txt` | 2026-12-10 |
| SBOM | Trivy 0.76.1 CycloneDX, 330 components, CI artifact + sha256; local digest `20e62757…` | 2026-12-10 |
| Secret history | gitleaks 8.30.1, 46 commits, no leaks; only `.env.example` secret-named file ever added | 2026-12-10 |
| Theme foundation | `packages/design-tokens`: light + dark semantic tokens, WCAG AA body contrast | 2026-12-10 |
| Language foundation | `packages/i18n`: `ar` + `en` key-identical catalogs, Intl number/date/plural | 2026-12-10 |
| UI guard | `tools/guards` rejects hex colors and raw user-facing strings in `apps/**`; canary proven | 2026-12-10 |
| Alert destination | Approved for Increment 9; held privately outside the repository | 2026-12-10 |
| Staging runtime | Compose `drpargal-stg`; Caddy `127.0.0.1:18080`, API/worker/Postgres unpublished; caps per ADR-0003; units enabled | 2026-12-10 |
| Staging deploy | Tag **`staging-2026.12.19.6`** (`23a0d61fe62b2d756d2c8179efae4495028a2167`); previous tag `staging-2026.12.19.5` (`200327e…`); receipt `/srv/drpargal/staging/receipts/20261219T174850Z-staging-2026.12.19.6.json`; images api `sha256:7cb3cdee…`, worker `sha256:52737b0a…`, admin `sha256:a88ba3c5…`; static index `01a63db3…`; health loopback 200/200, edge staging 302 / dashboard 302 / pargal 200; **16 migrations, 28 tables**; staging counts 15 users / 3 courses / 9 lessons (5 published) / 4 plans / 21 events / 102 audit max 102 / 0 sessions / 16 tokens / 1 outbox / 7 buckets / consent 0/0 / releases 0; synthetic probe rows 0 after baseline restore; tunnel config sha unchanged `e5620f01…`; monitor 9 signals, 0 open; pre-deploy dump `/root/.hermes/backups/drpargal-hardening-deploy-20261219T174733Z/dpa_stg-pre-0015.dump` sha256 `90bea585…`; post-deploy baseline dump `425d68a8…`; **code rollback to `.5` is safe for normal traffic; full rollback restores the pre-deploy dump or drops `courses_slug_len_ck` / `plans_slug_len_ck`** | 2026-12-19 |
| Step-up elevation window (task 5) | **Live on `staging-2026.12.15.4`; ADR-0026, spec 0006 §2.3a.** One confirmation opens a 10-minute session-bound window (`admin_sessions.elevated_until = now + 600 s`) for the 9 routine actions; 6 per-action actions (`payment.refund`, `report.export`, `student.disable`, `student.enable` ambiguous→per-action, `settings.security.update`, `owner.session.revoke`) always need fresh single-use 5-min confirmation inside the window; consuming a per-action action never extends the window; presented tokens still validated/consumed as before; refusal shape unchanged; window cleared on logout/idle/reuse/owner revoke; new session starts empty. Synthetic live proof 36/36 checks: one confirmation → all 9 routine actions across sections inside one window, read-backs, per-action refused then allowed with fresh confirmation without extension, second session refused, audit delta 16/16 reconciled, seed restored, zero temporary artefacts, real owner/Mohamed/gate untouched; owner checkpoint prepared (verification doc §8) | 2026-12-15 |
| Owner enrolment (task 3) | **Completed by the owner 2026-12-15T15:28:16Z**: active admin `31d6722c2d8f` (`$argon2id$`, `password_changed_at` set, 1 confirmed sealed TOTP, `last_used_step` 18:16:00Z), 2 consumed enrolments, 0 open; locked placeholder `12b35d6d6da4` disabled, sentinel, 0 TOTP/session/enrolment | 2026-12-15 |
| Positive step-up checkpoint (task 4) | Owner export `report.export` success **2026-12-15T18:16:33Z (20:16 Africa/Cairo)**, `details {format: csv, rows: 45}`; audit sequence: refusal `step_up_required` 18:15:54Z → `admin.step_up` 18:16:33.549Z target `report.export` → export success 18:16:33.759Z; 1 `admin_step_ups` row, 300 s TTL, consumed in 0.192 s; TOTP step 18:16:00Z; active session from 18:14:57Z | 2026-12-15 |
| Audit list F1 | **Fixed in PR #52 (`2aeddfb`) and live on `staging-2026.12.15.3`**: create paths (`payment.verify`, `course.create`) write NULL for a missing target; legacy empty `target_id` rows are normalised to null on the read path (`nullif`); contract unchanged; 4 legacy rows (ids 9, 11, 23, 25) remain untouched in the append-only table and list as `targetId: null`; new refusal id 37 is NULL and listed; 37/37 DB rows returned | 2026-12-15 |
| Backups | `pg_dump -Fc` every 6 h via `drpargal-backup.timer` (UTC 00:15/06:15/12:15/18:15, `Persistent=true`); restic S3 to R2 `dpa-backup`; retention 7 six-hourly / 4 weekly / 6 monthly with `--group-by ''`; secrets in every snapshot | 2026-12-11 |
| Backup status signal | `/var/lib/dr-pargal-backup/status.json` (`last_success_epoch`, snapshot id, dump SHA-256, retention); `drpargal-backup-age` fails past 7 h | 2026-12-11 |
| Git bundle | `git bundle --all` daily via `drpargal-gitbundle.timer` (03:30 UTC), verified, restic tag `git-bundle`; retention 7 daily / 4 weekly / 6 monthly | 2026-12-11 |
| Restore drill | Scratch-DB restore, 19/19 tables row-count + checksum equal, 24/24 RLS policies, secrets restored, `restic check` + `--read-data` clean, corrupted dump rejected, 23.5 s vs 14,400 s RTO | 2026-12-11 |
| R2 usage | Account 4,461,861,334 B = 41.55 % of the 10 GiB free tier; `dpa-backup` 873,925 B (25 objects); restic raw 854,827 B across 12 snapshots | 2026-12-11 |
| Production ingress | None. `staging.ahmedsaleh.pro` and `dashboard.ahmedsaleh.pro` are the live staging hostnames and both are Access-gated. | 2026-12-15 |
| Structured logs | JSON line per request with `x-request-id`; two-sided redaction (secret keys, JWT, Bearer, `xkeysib-`, PEM, DSN, email local part); query string and headers never logged; 19 tests | 2026-12-11 |
| Log rotation | `json-file` 10 MB × 3 on all five staging services (ADR-0009) | 2026-12-11 |
| Health monitor | `drpargal-monitor.timer` every 2 min; 8 signals; 3 consecutive failures; 6-hour re-notify; state `/var/lib/dr-pargal-monitor/state.json`, ledger `alerts.jsonl` | 2026-12-11 |
| Reconciliation schedule | `drpargal-reconcile.timer` 04:15 UTC (`Persistent=true`); live run `ok:true`, six checks at 0; mismatch raises a monitor alert; DSN passed by env name only | 2026-12-11 |
| Outbox sealing | `params` sealed AES-256-GCM under `DPA_KEY_KEK` (32 bytes, in `/etc/dr-pargal/secrets/staging.env` 0600); API and worker refuse to start without it; dedupe keys carry no secret | 2026-12-11 |
| Authenticated API limits | `apiUser` 300/min burst 100, `apiIp` 600/min, global 400/s applied to both student entitlement reads; `429` + `Retry-After` in the contract | 2026-12-11 |
| Reset/refresh atomicity | Reset applied in one conditional transaction; refresh rotation is compare-and-swap with family revocation on a lost race | 2026-12-11 |
| Alert channel | Shared provider chain (ADR-0023): Resend primary, Mailjet backup, Brevo third by configuration; the monitor invokes `/usr/local/sbin/drpargal-alert-send`; destination only in `/etc/dr-pargal/secrets/alert.env`; live alert-path send observed through Resend (`0b6f8b19…`), file ledger `email=sent` | 2026-12-11 |
| Email transport | `DPA_EMAIL_TRANSPORT=chain` live on staging; ordered failover, Resend idempotency key, ambiguous results dead-lettered for non-idempotent providers, 3-failure circuit, 90% soft caps; 34 email tests + 18 worker tests | 2026-12-11 |
| Email attempt ledger | `email_delivery_attempts`, `email_provider_daily`, `email_provider_health` (migration `0005`); global tables, RLS-exempt with written reason; grants `INSERT`/`SELECT`/`UPDATE`, no `DELETE` | 2026-12-11 |
| Email warm-up | `drpargal-email-warmup.timer` weekly Monday 03:40 UTC; sends through the backup provider only; receipt `/var/lib/dr-pargal-email/warmup.jsonl` 0600; post-deploy installed-script send `1152921547775805700` | 2026-12-11 |
| DNS authentication | SPF `include:spf.mailjet.com`, `include:_spf.mx.cloudflare.net`, `include:spf.sendinblue.com`; DMARC `p=quarantine`; `mailjet._domainkey` and `resend._domainkey` published; `send.ahmedsaleh.pro` returns through Resend's SPF; no Brevo DKIM selector | 2026-12-11 |
| Session limit | End sessions at 350k–450k context | 2026-12-10 |

## Brand and public site (2026-12-11)

**Owner ruling (P-E).** The Arabic brand uses a short form in the UI and logo and the full Arabic
form in legal documents; English is unchanged. The correction is copy, not identifiers.

| Item | Value | Status / evidence |
|---|---|---|
| Full Arabic form (legal) | `أكاديمية الدكتور برجل` | `packages/i18n/src/messages.ts` `app.name` (corrected 2026-12-11) |
| Short Arabic form (UI and logo) | `د. برجل اكاديمي` | Owner ruling 2026-12-11, written exactly (no hamza on `اكاديمي`); O-1 closed |
| English | `Dr. Pargal Academy` | Unchanged |
| Canonical hostname | `pargal.ahmedsaleh.pro` | Live 200, 2026-12-11 |
| Old hostname | `bergel.ahmedsaleh.pro` | **Retired 2026-12-11:** DNS record deleted (NXDOMAIN at the authoritative NS), ingress rule removed, Access application deleted |

**Product shape (owner ruling 2026-12-11).** The public site is a landing, download and waitlist
page only. It has no administration and never will: the dashboard belongs to the new project and
lives on its own protected site. The legacy operator surface was **removed**, not guarded.

**Ingress (host state, not repository state).** `pargal.ahmedsaleh.pro` and the random
`bergel-5bdbdbcb1f23` hostname (ADR 0021) route to `http://127.0.0.1:8080` on tunnel
`bf47c098-cde7-4bd5-b194-7fb731600a28`. No connection-level path rule remains: the origin answers
404 for every admin variant. Config sha256 `15dc8473…`, mode 0600. Backups:
`bergel-ingress.yml.bak-20261211T091300Z`, `…091406Z`, `…091941Z`, `…094901Z`, `…094936Z`.

**Admin surface — removed.** The site edge has no `/admin` route: nginx answers 404 for normal,
case-folded, encoded-separator and dot-segment variants on any hostname, and the admin build is no
longer mounted (`apps/admin/dist` deleted; the compose mount removed). Both Access applications
(`944bd25c…` pargal, `7c555203…` bergel) were deleted after the origin proof. The API's `/v1/admin/*`
routes are the new project's contract, not a public page, and are unchanged.

**Verification (OBSERVED, 2026-12-11).**

| Check | Result |
|---|---|
| `https://pargal.ahmedsaleh.pro/` | 200, 5,449 B, `<title>Dr. Pargal Academy</title>`; `canonical` and `og:url` = `https://pargal.ahmedsaleh.pro/`; `alternateName` = `أكاديمية الدكتور برجل` |
| Rendered Arabic UI | header lockup `د. برجل اكاديمي`; aria-label and footer `أكاديمية الدكتور برجل`; no `بارجال`, no `د. برجل أكاديمي` |
| `pargal` `/admin`, `/admin/`, `/admin/index.html`, `/admin/assets/…` | 404 at the origin and the edge |
| `pargal` `/ADMIN/`, `/admin%2F`, `/%2Fadmin/`, encoded asset, `/foo/../admin/`, `/%2e/admin/` | 404 |
| `bergel.ahmedsaleh.pro` | `NXDOMAIN` at `ajay.ns.cloudflare.com`; `curl` exit 6; no DNS record |
| Access applications | pargal `944bd25c…` and bergel `7c555203…` deleted (`GET` 404) |
| landing, download, waitlist | `/` 200; `/v1/releases` 200; APK range 206; download and waitlist routes render |
| `staging.ahmedsaleh.pro` / random 5.1b | 302 → Access / 200 |
| UFW / listeners | 22/tcp only; no new public listener |
| Tunnel `bergel-dev-ingress` | healthy, 4 connections |
| Edge certificate | `CN=ahmedsaleh.pro`, SAN `ahmedsaleh.pro` + `*.ahmedsaleh.pro`, expires 2027-01-15 |

**Open item.**

| ID | Item | Next action |
|---|---|---|
| O-1 | **Closed 2026-12-11 by owner ruling.** Short form `د. برجل اكاديمي`; full form `أكاديمية الدكتور برجل`; the `بارجال` spelling is rejected. | Applied in `AGENTS.md`, this file, and the i18n catalog (`app.name`). |

**Conversion (owner instruction 2026-12-11) — complete.**

1. O-1 closed in law, STATE, handover, and the i18n catalog (`أكاديمية الدكتور برجل`).
2. Site identity and hostname references moved to pargal: `canonical`, `og:url`, `og:image` and the
   sitemap resolve to `https://pargal.ahmedsaleh.pro/`; the UI/logo uses `د. برجل اكاديمي`; the
   dictionary, footer, title and structured data use `أكاديمية الدكتور برجل`; the API manifest
   `apkUrl` and the CORS origin name pargal.
3. **Admin surface removed, not guarded.** The site has no `/admin` route; nginx answers 404 for
   every variant on any hostname; the admin build mount was removed and `apps/admin/dist` deleted.
   The cached admin objects were purged. Proof at the origin came before any retirement; the public
   matrix was re-proven after each deletion.
4. `bergel.ahmedsaleh.pro` retired: DNS record deleted, ingress rule removed, Access application
   deleted. The shared tunnel object was not deleted or restarted; the random 5.1b hostname and the
   staging tunnel are untouched.

**Decision.** The public site is landing, download and waitlist only, with no administration. The
dashboard belongs to the new project and will live on its own protected site with its own login. The
legacy console was removed at the root, not protected.

**Destructive-step rollback.** The bergel DNS record was `CNAME bergel.ahmedsaleh.pro →
bf47c098-cde7-4bd5-b194-7fb731600a28.cfargotunnel.com`, proxied, `ttl: 1` (id `87442c97…`; earlier
id `828f5c98…`; both recorded in `/root/.hermes/backups/bergel-dns-final-20261211T0950Z.json`).
Both Access apps are preserved in `/root/.hermes/backups/admin-access-apps-20261211T0940Z.json`.
Ingress backups: `…bak-20261211T091300Z`, `…091406Z`, `…091941Z`, `…094901Z`, `…094936Z`. Restoring
the old hostname requires all three (DNS, rule, Access app) and is an owner decision.

## D1 — design directions (2026-12-11)

The owner changed D1 to an **images-only direction review**: the code-based direction build in session
`dpa-d1-dashboard-20261211` was stopped (admission `terminal / interrupted`), no further direction
code is to be written, and the existing mockups are frozen. Three directions — **A The Ledger,
B The Majlis, C The Console** — were captured in Arabic RTL light mode on the overview and students
list screens. Six review images and a contact sheet are under
`design/d1/images-2026-12-11/` (local working-tree artifacts; not committed). The full record,
including the owner rulings on two owners only, sign-in, approved sections, brand, and the two
app-phase update types, is `docs/design/D1-DIRECTIONS-2026-12-11.md`. The owner has not chosen a
direction; no final design system is approved.

## D1 — design system approved (2026-12-15)

The design discussion round is complete and the dashboard design system is **approved by the owner**
on 2026-12-15 as the binding design contract for Increment 6. The proposal was delivered via
**PR #36**, merged as `cc2bde4cfc570b6365e3fd2b0109e19fe244c7a7`. Two documents carry the
deliverable: `docs/design/D1-DISCUSSION-2026-12-12.md` (ten
findings, rejected alternatives, panel results) and `docs/design/D1-DESIGN-SYSTEM-2026-12-12.md`
(tokens, components, responsive rules, motion, performance, accessibility, sign-in/session UX). The
approval and the six rulings are recorded in `docs/design/D1-APPROVAL-2026-12-15.md`; the
architecture is ADR-0024 and the build contract is spec 0006.

Measured evidence (2026-12-12): **278 contrast pairs** (139 per mode), **0 failures**; light/dark
parity **0.00 px** across 8 cells; **0** horizontal overflow; **0** visible targets below 44 px;
**2** blurred surfaces on desktop / **1** on mobile; glass cost at 1024 **33.2 ms p95** with glass vs
**16.7 ms** opaque, at 390 not measurable. The accessibility review's BLOCK on the glass material is
closed by `focus-on-primary`, `video-scrim`, the no-text-on-`track` and no-control-on-primary rules,
and the 278-pair re-measure (specification §5.5). Verification receipt:
`design/d1/system/receipts/verification-2026-12-12.txt` (46/46 checks).

Panel: the accessibility and comparative reviews completed; the design-director route failed with
HTTP 402 (`tokenharbor` / `mimo-v2.6-pro`) and remains an open gap; a substitute design-director
review ran on `river` / Nemotron 3.5 Super VL and is labelled a substitute in discussion §6. It found
no new palette or typography defect; it flagged the undecided mobile navigation and the unstated
phone sign-in composition. The latter is now stated in specification §12.2.

**Six owner rulings (2026-12-15):** mobile navigation is a four-destination bottom bar plus More;
chart time runs left to right; overview density is four KPI cards plus chart plus table; desktop
sign-in is a centered card only; bronze stays small touches; the mobile primary action is fixed only
in sections with a repeated action. The implementation interpretation is in the approval record §3.
Increment 6 is open; it may implement mobile navigation now.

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
| 2 | Contracts | **Merged in PR #8 as `58d7b46`** | 18 paths; non-enumeration, reset tokens, idempotency, pagination, body limits; `docs/verification/INCREMENT-2.md`; ADR-0012, ADR-0013, specs 0003/0004 |
| 3 | Database, roles, migrations | **Merged in PR #11 as `35fdcb9`** | 14 tables + view; 4 roles; RLS on 7 tables; 3 migrations; `docs/verification/INCREMENT-3.md` |
| 4 | Auth (no birth date) | **Merged as `f506570` (PR #15)** | ADR-0011/0013/0014/0017; 129 tests; attack suite: 100 attempts blocked at 6, timing Δ0.0–0.5 ms after equalising the unknown-account path; `docs/verification/INCREMENT-4.md` |
| 5 | Entitlement ledger | **Merged as `4608385` (PR #18)** | `0004` seq + append function; admin grant/revoke; derived reads; reconciliation CLI; 149 tests; `docs/verification/INCREMENT-5.md` |
| 6 | Admin dashboard | **Deployed to staging behind the gate; owner enrolment, task 4 checkpoint, F1 fix, task 5 step-up window, and Parts 1–3 (subscriptions, labels, UI) complete.** Tokens `0aa1579`; admin auth `68e0d79`; section API `457840f`; SPA `75b6a12`; deploy tags `staging-2026.12.15.1` → `.2` → `.3` (F1 fix) → **`.4` (`69af18d…`, PR #54, ADR-0026 step-up window, migration 0008)** → `staging-2026.12.18.1` (`cb69e3e`); Parts 1–3 merged 2026-12-18 as PR #61 `338f294` (subscription upgrade, migration 0010), PR #62 `d8c7c1a` (definition labels), PR #63 `71960c7` (paste code, 320/390 overflow, header, definition rows) and deploy is pending at close-out. Owner enrolled (active admin `31d6722c2d8f`, confirmed TOTP; Mohamed locked placeholder); positive step-up export completed 20:16 Africa/Cairo; synthetic live proof 36/36; audit list 84/84 rows; synthetic seed intact; task 5 visual review not started | `docs/verification/INCREMENT-6-TOKENS.md`; `docs/verification/INCREMENT-6-ADMIN-FOUNDATION.md`; `docs/verification/INCREMENT-6.md`; `docs/verification/INCREMENT-6-DEPLOY.md`; `docs/verification/INCREMENT-6-ENROLMENT.md`; `docs/verification/INCREMENT-6-TASK4-F1.md`; `docs/verification/INCREMENT-6-TASK5-STEPUP.md`; `docs/verification/INCREMENT-6-UI-FIXES.md`; `docs/verification/INCREMENT-6-UPGRADE-LABELS-UI.md` |
| 7 | Staging ingress (`staging.ahmedsaleh.pro`) | **Merged as `4d1fe3a3…` via PR #20** | Tag `staging-2026.12.10.4`; 22/22 HTTPS smoke; rollback receipt; `docs/verification/INCREMENT-7.md`; ADR-0019 |
| 8 | Backups + restore drill | **Merged as `fee7e27` via PR #22** | 5 units/scripts + guard; 8 `staging-db` + 4 `git-bundle` snapshots; drill receipt `drill-20261211T054059Z`; `docs/verification/INCREMENT-8.md`; ADR-0020 |
| 9 | Monitoring + email alerting | **Merged as `eebc7bf` via PR #24 under owner approval** | 8 signals live; 8 forced-failure + recovery transcripts; 46 guard assertions; 228 tests; `docs/verification/INCREMENT-9.md`; ADR-0021. Brevo live send and DNS authentication close at Increment 10 on the owner key |
| 10 | Phase 1 exit gate | **Merged as `f712f18` via PR #26 under owner approval (conditional)** | `docs/verification/INCREMENT-10-GATE.md`; tag `staging-2026.12.11.1`; 228 tests; five scans; OWASP matrix; independent review; spec 0004 80/80 dispositioned |
| 11 | Security hardening (KI-46–KI-49) | **Merged as `3c8efe3` via PR #27; live on `staging-2026.12.11.2`** | Four attack tests RED→GREEN; 236 tests; sealed outbox; API limits; atomic reset/rotation; ADR-0022; `docs/verification/INCREMENT-11.md` |
| D1 | Design phase — brand, style, design system | **Approved 2026-12-15 with the six rulings;** approval `docs/design/D1-APPROVAL-2026-12-15.md`; ADR-0024; spec 0006; token layer merged as `0aa1579` | `docs/design/D1-DISCUSSION-2026-12-12.md`; `docs/design/D1-DESIGN-SYSTEM-2026-12-12.md` |
| A1 | Student Android app shell | **In PR #88; staging untouched** | Expo SDK 58/RN 0.88 (`pro.ahmedsaleh.drpargal`); 125 mobile tests / 23 files (638/80 total); debug APK 51,957,452 B; 84 emulator receipts + manifest; ADR-0035, spec 0014; `docs/verification/INCREMENT-A1-APP-SHELL.md` |
| A1 hardening | Hardening of A1 shell | **PR #89; staging untouched** | H1–H7 + M1–M8 fixed; 171 mobile tests / 34 files (684/91 recorded; corrected source truth 672/88); debug APK 51,957,568 B sha256 `b4557441…`; 88 emulator receipts + manifest; ADR-0036, spec 0014 amended; `docs/verification/INCREMENT-A1-HARDENING.md` §2 |
| A1 final fix | Final review fixes for A1 shell | **PR #90; staging untouched** | H1–H3 + M1–M7 fixed, M8 deferred to glass-gate pass; 184 mobile tests / 34 files (686/89 total); ADR-0037, spec 0014 amended; `docs/verification/INCREMENT-A1-FINAL-FIX.md` §2; no receipt change |

## Phase 1 — next actions

**Immediate (Layer 2 close-out, 2026-12-20):**

1. **PR / merge:** PR #104 on `feat/layer2-auth-composition` from `d8008c1` under the owner's 2026-12-20 layered assignment; checkpoint `1cc1862`, implementation/tests/receipts/ADR-0041 `c389141`, docs close-out commit; verify, security, analyze, CodeQL green on final head; admin merge per precedent with ruleset bypass recorded; staging untouched.
2. **Delivered:** Layer 1 medium findings 1–3 fixed with regression tests (unsupported real platform language stays Arabic-first without Intl fall-through; window-background plugin executed against styles fixture with mutation proof; font-error Retry reloads through `loadAsync`); auth family composition for sign-in/create-account/reset-password with Welcome (top-row back, compact top row <360dp, centred h2 block 6/12/24 rhythm, pinned switch footer, keyboard lift, no-scrollbar-when-fitting, truthful disabled primaries, checkbox beside agreement, raw version/hash removed from Register and ConsentGate, logical-start Arabic alignment, consistent placeholders); consent-gate/device-limit/device-manage/session-expired/register-closed inherit; receipts 98 shots + auth-proof; ADR-0041; full record `docs/verification/INCREMENT-AUTH-COMPOSITION.md` §1–§2; mobile 249/45, full 758/102.
3. **Not verified / next:** release APK not built/signed (Layer 3); physical POCO verification owner action; emulator-only; keyboard proof one cell; intermediate widths not individually captured; graphify not rebuilt; non-auth Arabic alignment left unchanged by scope. **Next session: Layer 3 (trial-seed assertions, top-row brand column shrink chain, internal release 3) from this written state.**

**Previous immediate (Layer 1 close-out, 2026-12-20):**

1. **PR / merge:** PR #103 on `fix/layer1-launch-preferences` from `49c5b7f` under the owner's 2026-12-20 layered assignment; checkpoint `f0d9bf1`, implementation/receipts/ADR-0040 `56be172`, docs close-out commit; verify, security, analyze, CodeQL green on final head; admin merge per precedent with ruleset bypass recorded; staging untouched.
2. **Delivered:** launch/preferences defects 1–5 fixed with regression tests; 737 tests / 99 files (+12/+0 vs 725/99; mobile 228/42); receipts recaptured (launch ar/en × light/dark, launch-handoff, launch-motion); ADR-0040; full record `docs/verification/INCREMENT-LAUNCH-PREFERENCES.md` §1–§3.
3. **Not verified / next:** release APK not built/signed (Layer 3); physical POCO verification owner action; release cold-start black gap not built; debug Metro pre-JS interval recorded; staging untouched. **Next session: Layer 2 auth-screen composition from this written state.**

**Previous immediate (A1 final fix, 2026-12-20):**

1. **PR / merge:** PR #90 on `fix/a1-final-fixes` from `6b63519` under the owner's 2026-12-20 final A1 fix assignment; checkpoint `1cacbf6`; implementation commits `f3e04ce` (H1), `fe8c087` (H2/M1/M2), `23a22e3` (H3), `7b5b72a` (M4), `7d9feb6` (M3), `30705cf` (M5), `40d23cf` (M7), `6565ba5` (M6); docs close-out; verify, security, analyze, CodeQL green on the final head; staging untouched.
2. **Fix delivered:** H1 splash hides when fonts settle (error included); H2 route-aware consent landing + overlay cleared on every outcome; M1 consent sequence/identity guard; M2 offline retry clears overlay; H3 serialized session store with generation-checked writes (deferred-store tests); M4 request retry identity guard; M3 native OTP no maxLength cap; M5 Subscription history composite dedupe; M6 worker runner source-only + corrected count 672/88 → 686/89 (mobile 184/34, worker 13/4); M7 loopback/unspecified host predicate in runtime + Expo config. M8 scoop interruption offset/velocity recorded for glass-gate pass. No rendered surface changed: 88 receipts unchanged.
3. **Not verified / next:** no physical device (S0/K3 blocked); release APK not built/signed; physical font-error splash hide and real Android IME grouped paste not device-observed; long consent timer only unit/App tested; release boot refusal unit-proven. Next: backend consent-requirements contract fix so create-account opens truthfully, then student plan-options read; glass-gate pass includes scoop interruption settle-offset/velocity continuity.

**Previous immediate (A1 hardening, 2026-12-20):**

1. **PR / merge:** PR #89 on `fix/a1-hardening` from `9a3b9ae` under the owner's 2026-12-20 close-out assignment; commits `e3aca6b` (checkpoint), `79f7b7c` (implementation + tests), `8895cc7` (receipts + manifest), docs close-out; verify, security, analyze, CodeQL green on the final head; ruleset bypass recorded in PR #89; staging untouched.
2. **Hardening delivered:** H1 loader identity ref; H2 fail-closed consent recheck (offline stays usable + retries, server error retry screen, `consent_required` on resume); H3 hardware back table; H4 terminal cursors; H5 boot/font/splash retry truth; H6 adopted scoop/lens geometry (scoop corner-clamped, lens segment−8 × 60 r22 full width rendered, 8dp widening, settle, interruption anchor); H7 production URL null-extra → release boot refusal / build throws on insecure supplied URL + `app.json` declares INTERNET only and blocks 8 permissions; M1–M8 fixed/refuted. 684 tests / 91 files recorded (corrected 672/88); debug APK 51,957,568 B sha256 `b4557441…`; 88 receipts; release merged manifest only INTERNET + AndroidX self-defined permission; graphify 4,555 / 10,825 / 239 at `8895cc7`.
3. **Not verified / next:** no physical device (S0/K3 blocked); no release APK signed; Gradle release manifest task needs pnpm's `NODE_PATH` for transitive `babel-preset-expo`; clipboard sheet UI not exercised. Smallest next unchanged: backend consent-requirements contract fix so create-account opens truthfully; then student plan-options read.

**Previous immediate (A1 student Android app shell, 2026-12-20):**

1. **PR / merge:** PR #88 (squash) under the owner's 2026-12-19 A1 assignment; verify, security, analyze, CodeQL green on the final head; ruleset bypass recorded in PR #88; branch `feat/a1-app-shell` from `1dcdf35` (`e52d0c9` checkpoint/ADR-0035/spec-0014, shell + receipts, docs close-out).
2. **Delivered:** `apps/mobile` Expo SDK 58 shell (design foundation, auth/session/API/navigation logic, all A1 screens, scoop bar); 125 mobile tests / 23 files (638/80 total, forced `pnpm check` 20/20); 84 emulator receipts (80 = 20 screens × ar/en × light/dark at 393dp + 4 at 320dp/font-1.3 `verify`/`home`) + `apps/mobile/receipts/manifest.json`; debug APK 51,957,452 bytes sha256 `467b1b26…` (x86_64, debug keystore; no release APK; release signing gate recorded in verification §2.6); staging untouched, no backend change.
3. **Diagnosis:** register "return to Welcome" = RN dev-only double-tap-R reload from the harness password (`DoubleTapReloadRecognizer.kt`), not an app defect; `RegisterScreen.test.tsx` added; register→verify→Home proven on emulator. Emulator-only defects fixed: Hermes `Intl.PluralRules` absent (explicit CLDR plural), splash hide retry, `src/app` Expo-Router detection (`src/runtime/services.tsx`), dev Metro monorepo root (`EXPO_NO_METRO_WORKSPACE_ROOT=1`), Arabic year grouping. Full record `docs/verification/INCREMENT-A1-APP-SHELL.md`.
4. **Smallest next:** backend consent-requirements contract fix (empty `items` vs `min(1)` → 404) so create-account can open truthfully; then student plan-options read for an upgrade UI; physical low-end device (S0 glass gate) still blocked.

**Previous immediate (B1–B4 hardening increment live on `staging-2026.12.19.6`, 2026-12-19):**

1. **PR / merge:** PR #86 squash `23a0d61fe62b2d756d2c8179efae4495028a2167`; head `262850a`; verify, security, analyze (actions), CodeQL green; protected paths (`packages/db/src/schema.ts`, `packages/db/migrations/`, `docs/adr/`) under owner assignment + ADR-0034; admin merge comment recorded. Branch commits `594496b`, `f068900`, `e9edfc6`, `9035cb9`, `5bc73ff`, `c77184b`, `d622c8d`, `11f28b0`, `7233d4f`, `b859735`, `262850a`.
2. **Fixed:** H1 canonical ar/en consent + requirements mirror; H2 GCRA debt advances only when admitted; H3 active session required for unscoped device-route tokens + `openStudentSession` `sid` equals inserted session id; H4 slug ≤160 (`SlugSchema` + migration 0015 checks); H5 generator nullable refs `anyOf` + regenerated artifacts; L1 consent read `limit 500`; L2 display-name controls/bidi/format rejected; L3 consent routes under global auth bucket; L4 dead `adminLogin`/`issueSession`/`ADMIN_AUDIENCE`/`csrfSecret`/unused `createSession` helpers removed (`csrfTokenFor` kept); L5 two-active-releases ordering test. Full record `docs/verification/INCREMENT-B1-B4-HARDENING.md`.
3. **Tests / contract:** forced `pnpm check` 19/19, cached 0, **513 tests / 57 files** (+15/+1 vs 498/56); contract OpenAPI `e96bb757…` / client `aa1cfcbd…`; graphify update 3,862 / 8,746 / 200 (307/307 code files).
4. **Deploy:** annotated tag `staging-2026.12.19.6` → `23a0d61`; previous `.5` → `200327e`; receipt `20261219T174850Z-staging-2026.12.19.6.json`; pre-deploy dump `dpa_stg-pre-0015.dump` sha256 `90bea585…`; post-deploy baseline dump `425d68a8…`; 16 migrations, 28 tables; counts equal preimage; static index `01a63db3…`; health 200/200; units active; tunnel sha unchanged; edge 302/302/200.
5. **Live probe:** 18/18 steps (synthetic `hprobe.*@demo.invalid`, worker paused): H1 ar precedence + en fallback + requirements mirror; L5 max active release; L2 bad names 400 on register/patch; H3 revoked token 401, active/scoped tokens work; H4 160-char cursor 220 + 161 rejected by DB check; H5 null plan read/history; L1 500 newest of 503; H2 admitted 308 then 1 admitted/24 denied with tat delta 0.1 = admitted×interval; L3 111×200 / 139×429; DB read-back `16|6|3|2`; first attempt H2 harness assertion corrected after harness-only failure, baseline restored before rerun. **Baseline restored exactly** from post-deploy dump (rehearsed on dev scratch exit 0/0 warnings; staging restore exit 0/0 warnings; counts 16/28/15/3/9/5/4/21/102 max 102/0/16/1/7/0/0; synthetic 0; worker/API unpaused; monitor 9 signals 0 open; `verify-state: PASS`).
6. **Rollback:** `DPA_DEPLOY_PREVIOUS=staging-2026.12.19.6 bash infra/scripts/deploy-staging.sh staging-2026.12.19.5` (normal traffic; old-code >160 slug insert hits 0015 check → 500); full rollback restores `dpa_stg-pre-0015.dump` or drops `courses_slug_len_ck` / `plans_slug_len_ck`.
7. **Smallest next:** next owner-sequenced student-app increment, or S0 once a low-end physical Android device is attached.

**Previous immediate (student Android app programme — B4 live on `staging-2026.12.19.5`, 2026-12-19):**

1. **Merged:** PR #84 squash `200327efe599e96e96db21037bed6fac714d0669`; verify (rerun after known 5 s `boundaries.test.ts` cold-start timeout, no code change) / security / analyze (actions) / CodeQL green on head `28bd30a8`; owner B4 assignment 2026-12-19; protected `docs/adr/` path carries ADR-0033; admin merge comment recorded.
2. **Contract / API:** enriched `GET /v1/entitlements` + `GET /v1/entitlements/{courseId}` with nested `plan {id, slug, name{ar,en}, durationDays}` (ledger snapshot), `grantedAt`, `expiresAt`, server-computed `daysRemaining` (null only lifetime; 0 expired/revoked); new `GET /v1/entitlements/history` (`listEntitlementHistory`, keyset `h1:<seq>:<rank>`, kinds grant/upgrade/renewal/revoke/refund/chargeback/expired, derived expiry entry, strict safe projection with no reason/actor/source/externalRef/idempotencyKey/seq); new `GET /v1/entitlements/{courseId}/subscription-quote?planId=` (`studentSubscriptionQuote`) using one shared `computeSubscriptionQuoteInTx` helper with admin quote/payment/grant paths; identical 404 for unheld/archived/foreign probes; 409 rule refusals; API limits; disabled/scoped 401. Admin `EntitlementSummary` unchanged. OpenAPI `f8923d12…` / client `06d22b40…`; `contracts:check` OK.
3. **Tests:** forced `pnpm check` 19/19, **498 tests / 56 files** (+17/+1 vs B3: api +13 new `entitlement-read-history-quote.test.ts`, contracts +3, contracts-gen +1); no migration (15 migrations / 28 tables).
4. **Deploy:** annotated tag `staging-2026.12.19.5` → `200327e`; previous `.4` → `d8cae8d`; receipt `20261219T164115Z`; pre-deploy dump `/root/.hermes/backups/drpargal-b4-deploy-20261219T163958Z/dpa_stg-pre-b4.dump` sha256 `8a3d0cf9…`; post-deploy baseline dump `523f65da…`; 15 migrations, 28 tables; counts equal preimage; static index `c3dfb657…`; health 200/200; units active; tunnel sha unchanged.
5. **Live probe 22/22 (synthetic, worker paused, baseline restored exactly):** 8 synthetic courses / 15 plans / 13 events + two synthetic students; enriched list/read truth for active (days 20), expiring (1), lifetime (null), expired (plan + 0), revoked (null plan + 0); stranger empty; history 14 entries all 7 kinds, upgrade amounts 96,633/33,267/20, renewal, expiry placement, exact 11-key projection with canary absent, pagination 5 pages, bad inputs 400; quote worked example (deducted 33,267 / due 96,633 / full 129,900), renewal expiry exact, cheap clamp to 0, lifetime/equal-duration 409, seven no-oracle 404s, validation 400s; D4 refusal → scoped token 401 on all four routes; disabled 401; DB read-back `15|8|15|13`; restore rehearsed on dev scratch (exit 0, 0 warnings) and applied in place (exit 0, 0 warnings); post-restore counts equal baseline exactly (15/28/15/3/9/5/4/21/102 max 102/0/16/1/8/0/0; synthetic 0; worker unpaused; health 200/200; edge 302/302/200; `verify-state: PASS`; monitor 9 signals 0 open).
6. **Rollback:** `DPA_DEPLOY_PREVIOUS=staging-2026.12.19.5 bash infra/scripts/deploy-staging.sh staging-2026.12.19.4` (code-only; no schema change; pre-deploy dump is the data restore path).
7. **S0 blocked:** still no physical device; nothing simulated (`docs/verification/STUDENT-APP-S0.md`).
8. **Smallest next:** the next owner-sequenced student-app increment, or S0 once a low-end device is attached.

**Immediate (student Android app programme — B3 live on `staging-2026.12.19.4`, 2026-12-19):**

1. **Merged:** PR #81 squash `d8cae8d`; verify / security / analyze (actions) / CodeQL green on head `f0cdbaa` (verify rerun after the known 5 s `boundaries.test.ts` cold-start timeout, no code change); owner B3 assignment; protected paths carry ADR-0032; admin merge comment recorded.
2. **Contract / API:** `GET /v1/courses` and `GET /v1/courses/{id}` — published courses only, owned-first (`hasAccess DESC, slug ASC`), keyset cursor `v1:<0|1>:<slug>`, limit 1–100 default 20; published lessons ordered by position with `{id, position, title:{ar,en}, durationSeconds, publishedAt, state:available|locked}`; access truth from `entitlement_access`; server-side bilingual title fallback (`title_ar ?? title_en ?? title`); identical 404 for unknown/draft/archived; full student token only, disabled/scoped/wrong-audience 401; no ratings/counts/discounts/progress/playback; subject metadata deliberately not added (objection in ADR-0032); `terms_privacy` consent unchanged. OpenAPI `0fede297…` / client `127b8e30…`; `contracts:check` OK.
3. **Migration / tests:** `0014_bilingual_catalog` (15th migration, 28 tables): `courses.title_ar`/`title_en` + checks + `title_en = title` backfill, `lessons.published_at` + `updated_at` backfill for published + check + `app.set_lesson_published_at()` trigger; forced `pnpm check` 19/19, **481 tests / 55 files** (+16/+2 vs B2b: api +6 new `catalog.test.ts`, db +8 new `catalog-migration.test.ts`, contracts +2; admin `createCourse` asserts `title_en`); graphify 3,724 / 8,575 / 192, 303/303 tracked code files covered.
4. **Deploy:** annotated tag `staging-2026.12.19.4` → `d8cae8d`; previous `.3` → `0eb1bd6`; receipt `20261219T153145Z`; pre-deploy dump `/root/.hermes/backups/drpargal-b3-deploy-20261219T153035Z/dpa_stg-pre-0014.dump` sha256 `a410fddf…`; post-deploy baseline dump `7ba120ed…`; 15 migrations, 28 tables; counts 15/3/9(5 published)/21/102 max 102/0 sessions/16 tokens/1 outbox/8 buckets/consent 0/0; constraints + trigger + path-pinned function verified; health 200/200; units active; tunnel sha unchanged; edge 302/302/200.
5. **Live probe 20/20 (synthetic, worker paused, baseline restored exactly):** synthetic `b3probe-*` courses/lessons/plans/ledger + two synthetic students; list owned-first with active/lifetime/expired/revoked truth and bilingual fallback; stranger all locked; detail lesson order/state/duration 0+600/publishedAt with draft omitted; draft + archived + unknown identical 404; malformed id 400; cursor pages disjoint and complete; invalid cursor / limit 101 → 400; D4 refusal → scoped token 401 on both routes; disabled account 401; DB read-back 15|6|3|2; restore rehearsed on dev scratch `dpa_b3_restore_rehearsal` (exit 0, 0 warnings) and applied in place (exit 0, 0 warnings); post-restore counts equal baseline exactly (15 migrations, 28 tables, 15 users, 3 courses, 9 lessons, 5 published, 21 events, audit 102 max 102, 0 sessions, 16 tokens, 1 outbox, 8 buckets, consent 0/0, 0 synthetic rows); worker unpaused; health 200/200; `verify-state: PASS`.
6. **Rollback:** `DPA_DEPLOY_PREVIOUS=staging-2026.12.19.4 bash infra/scripts/deploy-staging.sh staging-2026.12.19.3` (code-only; migration 0014 additive, trigger maintains `published_at`; pre-deploy dump is the data restore path).
7. **Host alert resolved:** monitor `disk` was open since 15:22:02Z (82.1 % used, 21.5 GiB free at last pre-cleanup run); owner-authorized cleanup (`docker builder prune -af`, `docker image prune -af` only) reclaimed 34.71 GB build cache + 26.98 GB unused images; `df /` 86 % / 22 GiB free → 50 % / 76 GiB free (57.7 GB freed); all 12 containers still running, health 200/200, `verify-state: PASS`; scheduled monitor run 15:42:02Z reports 9 signals 0 open, disk 47.5 % / 75.3 GiB free; no volumes, containers, backups, database files or configuration touched.
8. **S0 blocked:** still no physical device; nothing simulated (`docs/verification/STUDENT-APP-S0.md`).
9. **Smallest next increment:** the next owner-sequenced student-app increment, or S0 once a low-end device is attached.

**Immediate (student Android app programme — B2b live on `staging-2026.12.19.3`, 2026-12-19):**

1. **Merged:** PR #79 squash `0eb1bd6`; verify / security / analyze (actions) / CodeQL green on head `020bd738`; owner assignment 2026-12-19; protected docs paths carry ADR-0031; ruleset bypass recorded.
2. **Contract / API:** `PATCH /v1/auth/me` (`name` trimmed 1–80 or null, `locale` ar|en, strict keys — email/password/role rejected; `auth.profile_updated` audit of field names only); `GET /v1/consent/records` (per-policy `{policyKind,textVersion,textSha256,acceptedAt}`, newest first, own rows only); both full-student-token only with API limits; existing consent accept/requirements unchanged. OpenAPI `06ada16a…` / client `588d17c6…`; `contracts:check` OK.
3. **Tests:** forced `pnpm check` 19/19, **465 tests / 53 files** (+12/+1 vs B2); new `profile-consent.test.ts` 9 DB HTTP (round-trip, partial/clear, validation matrix, scoped/disabled/wrong-audience refusal, consent read-back ordering, cross-user RLS), contracts +2, i18n +1.
4. **Deploy:** annotated tag `staging-2026.12.19.3` → `0eb1bd6`; previous `.2` → `db76701`; receipt `20261219T151727Z`; pre-deploy dump `/root/.hermes/backups/drpargal-b2b-deploy-20261219T151618Z/dpa_stg-pre-b2b.dump` sha256 `4dc29a14…`; post-deploy baseline dump `96352e2f…`; 14 migrations, 28 tables; health 200/200; units active; tunnel config shas unchanged; monitor 9 signals 0 open.
5. **Live probe 25/25 (synthetic, worker paused, baseline restored exactly from the post-deploy dump):** seeded synthetic consent policy rows → register/verify user1 → consent read-back returns the terms + privacy rows with exact hashes; second user with unseeded version reads empty; PATCH validation (`email` key, `{}`, bad locale, over-long name → 400); PATCH name/locale round-trip and null clear with GET/DB agreement and field-names-only audit; D4 refusal → scoped device token 401 on both new surfaces; disabled account 401 on both; post-restore counts equal baseline (users 15, consent_policies 0, consent_records 0, auth_sessions 0, auth_tokens 16, email_outbox 1, buckets 8, audit 102 max 102, migrations 14, tables 28).
6. **Rollback:** `DPA_DEPLOY_PREVIOUS=staging-2026.12.19.3 bash infra/scripts/deploy-staging.sh staging-2026.12.19.2` (code-only; adds no migration, removes only the two new endpoints); pre-deploy dump is the restore path.
7. **S0 blocked:** still no physical device; nothing simulated (`docs/verification/STUDENT-APP-S0.md`).
8. **Smallest next increment:** B3 as the owner sequences it, or S0 as soon as a low-end device is attached.

**Immediate (student Android app programme — B2 live on `staging-2026.12.19.2`, 2026-12-19):**

1. **Merged:** PR #77 squash `db76701`; verify / security / analyze (actions) / CodeQL green on head `ffbbf9b4`; owner assignment 2026-12-19; protected paths carry ADR-0030; ruleset bypass recorded.
2. **Contract / API:** `DEVICE_LIMIT_REACHED` + `device_management` scoped session; `POST /v1/auth/device-management/verify`, `GET /v1/devices`, `DELETE /v1/devices/{deviceId}`; atomic cap at login and email/verify (`pg_advisory_xact_lock` per user); migration `0013` (`device_notices` RLS own-row SELECT, `auth_tokens_kind_ck` widened, one-time trim of over-cap accounts to the 3 most recently active with notice + audit rows). OpenAPI `f18c4462…` / client `21196f7f…`; `contracts:check` OK.
3. **Tests:** forced `pnpm check` 19/19, **453 tests / 52 files** (+30/+2 vs B1); device HTTP 14, migration/trim 7, contract +6, i18n +2, unit +1.
4. **Deploy:** annotated tag `staging-2026.12.19.2` → `db76701`; previous `.1` → `b78ff86`; receipt `20261219T143427Z`; pre-deploy dump `/root/.hermes/backups/drpargal-b2-deploy-20261219T143318Z/dpa_stg-pre-0013.dump` sha256 `a3a39f53…`; post-deploy pre-probe baseline dump `82ebf86b…`; 14 migrations, 28 tables; health 200/200; units active; tunnel config unchanged; monitor 9 signals 0 open.
5. **Live probe 21/21 (synthetic, worker paused, baseline restored exactly from the post-deploy dump):** register → verify (D1), login D2/D3, D4 refused 403 `DEVICE_LIMIT_REACHED`; code rejected from another device; redeemed from D4 → 600 s token `scope=device_management` with no refresh token; code replay 422; scoped token lists 3 devices, 401 on me/entitlements/consent; DELETE D1 204 frees slot; fresh D4 login 200; DB distinct active devices 3; post-restore counts equal baseline (users 15, auth_sessions 0, auth_tokens 16, email_outbox 1, buckets 9, audit 102, notices 0, migrations 14, tables 28).
6. **Rollback:** `DPA_DEPLOY_PREVIOUS=staging-2026.12.19.2 bash infra/scripts/deploy-staging.sh staging-2026.12.19.1` (code-only; removes cap enforcement — emergency only); full rollback restores `dpa_stg-pre-0013.dump`; schema rollback drops `device_notices` and restores the 0003 `auth_tokens_kind_ck`.
7. **S0 blocked:** still no physical device; nothing simulated (`docs/verification/STUDENT-APP-S0.md`).
8. **Smallest next increment:** B3 as the owner sequences it, or S0 as soon as a low-end device is attached.

**Immediate (student Android app programme — B1 live on `staging-2026.12.19.1`, 2026-12-19):**

1. **Merged:** PR #75 squash `b78ff86`; verify / security / analyze (actions) / CodeQL green on head `b9f50641`; owner assignment 2026-12-19; protected paths carry ADR-0029; ruleset bypass recorded.
2. **Deploy:** annotated tag `staging-2026.12.19.1` → `b78ff86`; previous `staging-2026.12.18.4` (`9516a5f`); receipt `20261219T140055Z`; pre-deploy dump `/root/.hermes/backups/drpargal-b1-deploy-20261219T135945Z/dpa_stg-pre-0012.dump` sha256 `9c4a62bc…`; 13 migrations; health 200/200; units active; gate/tunnel config unchanged; monitor 9 signals, 0 open (16:02 EET).
3. **Live probe 14/14 (synthetic rows removed, baseline restored):** no release 404; validation 400; v2 required; v3/v4 normal update; v5/v6 none; essential blocks v4; draft/revoked ignored; maintenance on/off with localized message; malformed maintenance 500.
4. **Rollback:** `DPA_DEPLOY_PREVIOUS=staging-2026.12.19.1 bash infra/scripts/deploy-staging.sh staging-2026.12.18.4`; migration 0012 additive (old API ignores the column); schema rollback drops `app_releases_notes_url_ck` then `release_notes_url`.
5. **S0 blocked:** no physical device; needs a low-end physical Android device attached and USB-debugging authorised (`docs/verification/STUDENT-APP-S0.md`); nothing simulated.
6. **Smallest next increment:** B2 device registry / three-device cap, or S0 as soon as a device is attached.

**Immediate (correction round live on `staging-2026.12.18.4`, 2026-12-18):**

1. **PRs merged:** #69 `844258d` (search, course detail, Overview pending KPI, dialog gating), #70 `25a02b6` (audit `denied` before execution; migration 0011), #71 `f7a93be` (table token integrity, wide desktop, design-tokens 0.4.0), #72 `9516a5f` (in-system date control, numeral policy, course/lecture affordances). Heads, check results and changed-file counts are in the PRs; ADR-0028 and `docs/verification/INCREMENT-6-DASHBOARD-CORRECTIONS.md` carry the decisions and the item-by-item evidence.
2. **Deploy:** annotated tag `staging-2026.12.18.4` → `9516a5f`; receipt `20261218T184352Z`; previous `.3`; static `15c4a7f8…` = fresh build; pre-deploy dump `16ed286f…`; 12 migrations applied; health 200/200; gate 1 allow / 0 service tokens; deployed-bundle corrections 160/0, consistency 0, action labels 36/0.
3. **Owner browser re-check remains:** seven exact steps in the work record §4.3 (search, KPI 2, tables, Reports calendar, course affordances, audit **Denied** after cancelling Export CSV, unchanged surfaces).
4. **Rollback:** `DPA_DEPLOY_PREVIOUS=staging-2026.12.18.4 bash infra/scripts/deploy-staging.sh staging-2026.12.18.3`; migration 0011 is additive, so no dump restore is needed for a code rollback.
5. **Not verified:** Safari/Firefox date-dialog and scrollbar rendering; empty Upcoming card against a live empty API; real owner actions in the deployed dashboard.

**Immediate (Increment 6 — Parts 1–3 live on `staging-2026.12.18.2`, 2026-12-18):**

1. **Part 1 merged as PR #61 (`338f294`):** subscription upgrade rule, plan association, expiry, per-plan counts; migration `0010` (11th migration); documented legacy-access ruling preserves **11 active accesses / 10 active students**; plan counts 5/2/3/1 = 11; worked example 49,900/30d 20 days in → upgrade 129,900/120d: deducted 33,267, due 96,633; ADR-0027, spec 0008, architecture diagram; graphify 3384 nodes / 7601 links / 174 communities.
2. **Part 2 merged as PR #62 (`d8c7c1a`):** labels now state true definitions in both locales — Overview/Reports **Active accounts** / **الحسابات النشطة** (8, `status='active'`; 3 pending not folded in; not-disabled would be 11); Plans **Students with active access** / **الطلاب الذين لديهم وصول نشط** (10; holders 8 active + 1 pending + 1 disabled); i18n 11/11; rendered 4-cell probe 0 problems.
3. **Part 3 merged as PR #63 (`71960c7`):** paste-code button on `/signin` step 2, step-up modal, `/enrol` (6/6 surfaces; denied/invalid localized messages; refused code; no log/store); 320/390 overflow on Students/Settings fixed at root (snapshot 16/16 narrow states 0 px, was 5/87/17/70; 28/28 desktop 0; desktop DOM structure unchanged); Students active-access header one line; Settings `.defs` visual text gap 16.0 px (was 59.1–150.6). Full gates: **371 tests / 42 files**, forced 18/18; receipts 282 contrast pairs/0, 20+8 matrix/0, parity 0 px, motion 0, performance pass (JS 141.7 KB gzip, p95 16.7 ms), rulings 28+4/0, usability 24+6/0; graphify 3414 nodes / 7642 links / 185 communities at `71960c7`.
4. **Deployed as annotated tag `staging-2026.12.18.2` → `f649b6f`** (docs close-out PR #64 `f649b6f`): receipt `20261218T144922Z`; static index `83b9367b…` byte-identical to the fresh build; health 200/200; **pre-deploy dump** `/root/.hermes/backups/drpargal-parts123-deploy-20261218T144810Z/dpa_stg-pre-0010.dump` sha256 `54a38829…` (153,022 B; 372 TOC / 28 table-data) with previous admin bundle/config; **rollback** to `staging-2026.12.18.1` requires restoring the pre-0010 dump or recreating the old `app.append_entitlement` signature (spec 0008 §6). Live read-only verification: 11 migrations, 27 tables; 11 active accesses / 10 students; per-plan **5/2/3/1 = 11**; 18/18 grants plan-assigned; audit 86 unchanged; labels/numbers verified ar/en 4 cells; deployed bundle **0 overflow** at 320/390 and 24+6 usability 0 failures; gate 1 allow/1 include/0 service tokens unchanged; edge 302; monitor 9/9 failing 0 (16:50:02 EEST).
5. **Remaining owner action:** browser re-check steps in `docs/verification/INCREMENT-6-UPGRADE-LABELS-UI.md` §Deploy (labels/numbers, paste button with a real code — never shared with the agent, 320/390 layout); task 5 step-up owner checkpoint still pending. Out-of-scope pre-existing: `/signin` step 2 at 320 px overflows 49 px (six fixed 48 px OTP cells; unchanged).

**Immediate (Increment 6 — dashboard UI defect fixes live on `staging-2026.12.18.1`, 2026-12-18):**

1. Four owner-assigned UI defect tasks were merged as separate PRs — #56 `e3e66c2` (chart axes), #57 `330f401` (display rules), #58 `1812fd1` (tables), #59 `cb69e3e` (plans/dialogs) — and deployed as annotated tag `staging-2026.12.18.1` (receipt `20261218T123855Z`, previous tag `staging-2026.12.15.4`, health 200/200, 10 migrations, static index sha256 `00ebc628…` byte-identical to a fresh build). Staging counts unchanged (13 students / 3 courses / 9 lessons / 4 plans / 21 orders / 21 events / 11 active entitlements / 85 audit / 3 sessions); no writes by the work; seed marker intact; gate/owner/Mohamed untouched.
2. Fixes live: chart y-axis labels + five LTR x labels in both directions; muted pill `muted-soft` token (0.3.0, 280 pairs), single-line dates, localized `DateField`, audit total (`صفحة ١ من ٤` / `Page 1 of 4`), spacing + spelled units in Settings; Payments newest-first with search and 10-row pagination, balanced audit columns with no mid-word breaks, outlined course actions, adjacent schedule durations; plan access counts `7/3/1/7` with course titles, student-search dialogs resolving ids internally, `dir="auto"` course selector.
3. Full record: `docs/verification/INCREMENT-6-UI-FIXES.md` (four tasks + deploy/live verification + owner browser re-check steps). Rollback: `DPA_DEPLOY_PREVIOUS=staging-2026.12.18.1 bash infra/scripts/deploy-staging.sh staging-2026.12.15.4` (migration 0009 additive).
4. Out-of-scope pre-existing finding resolved by Part 3 (2026-12-18): 320 px overflow on `/students` (ar, 5 px) and `/settings` (87/70/17 px) — fixed at root; snapshot 0 px across 16 narrow states. Remaining out-of-scope: `/signin` step 2 at 320 px (49 px, fixed 48 px OTP cells).

**Immediate (Increment 6 — admin dashboard; task 5 step-up window live, owner checkpoint pending):**

1. **Owner enrolment completed** by the owner 2026-12-15T15:28:16Z: active admin `31d6722c2d8f` (Argon2id password, confirmed sealed TOTP, 2 consumed enrolments, 0 open); Mohamed placeholder `12b35d6d6da4` stays disabled with sentinel hash and no TOTP/session/enrolment. ADR-0025, spec 0007; evidence `docs/verification/INCREMENT-6-ENROLMENT.md`.
2. **Positive step-up checkpoint completed** by the owner at 20:16 Africa/Cairo (18:16:33Z): `report.export` CSV with 45 rows, preceded by `admin.step_up`; one `admin_step_ups` row, action `report.export`, 300 s TTL consumed in 0.192 s; TOTP step 18:16:00Z; active session from 18:14:57Z. Evidence `docs/verification/INCREMENT-6-TASK4-F1.md`.
3. **Task 4 live acceptance found F1 and PR #52 fixed it at the root** (`2aeddfb`, live on `staging-2026.12.15.3`): create refusals write NULL, legacy empty targets list as null, contract unchanged, regression tests green; live retest returns 37/37 audit rows 200 including the four legacy rows and export row 36 plus new NULL-target refusal row 37; seed 12/3/9/4/21 unchanged; gate 1 person / 0 service tokens.
4. **Task 5 step-up ruling implemented and live on `staging-2026.12.15.4` (`69af18d`, PR #54, ADR-0026, migration 0008):** one confirmation opens a 10-minute session-bound window for the 9 routine section mutations; the 6 per-action actions (refunds, export, settings/security, disabling accounts, plus ambiguous `student.enable`) always need fresh single-use confirmation and never extend the window. Classification is recorded in ADR-0026 §1 and spec 0006 §2.3a. Forced gates 18/18, 338 tests / 40 files; live synthetic-identity proof 36/36 checks (all 9 routine actions in one window, read-backs, per-action refusal/fresh allow without extension, session binding, audit 16/16 reconciled, seed restored, zero temporary artefacts); audit list 200 with 84/84 rows; gate 1 person / 0 service tokens; Mohamed locked; production untouched. Evidence `docs/verification/INCREMENT-6-TASK5-STEPUP.md`.
5. **Owner checkpoint prepared** (verification doc §8): one confirmation on the first routine action, a second routine action with no prompt, one per-action action (export) that still prompts inside the window, plus expected UI/audit observations.
6. **What remains:** task 5 visual review has **not started** (owner decision); owner browser checkpoint steps await the owner; remaining `docs/verification/INCREMENT-6.md` gaps stay open.
7. Public launch stays closed.

**Immediate (Increment 12 — email transport, deployed):**

1. Owner authorizes Gmail inbox access (connector or sealed app password); the agent reads the test
   messages and records `spf=pass`, `dkim=pass`, `dmarc=pass` from `Authentication-Results`
   (KI-02/KI-03). This is the only open live-evidence item.
2. **Merged and deployed:** PR #33 merge `df3d03b`, tag `staging-2026.12.11.3`, receipt
   `20261211T155431Z`, 22/22 tunnel smoke, nine monitor signals green.
3. The keys are sealed in `/etc/dr-pargal/secrets/email.env` (`0600`); the staging bundle was
   shredded. Brevo remains absent until an owner API key exists.

**Standing sequence:**

1. **Increment 11 is merged (`3c8efe3`) and live on `staging-2026.12.11.2`; security acceptance is effective.** Evidence: `docs/verification/INCREMENT-11.md`, gate §16, deploy receipt `20261211T074734Z`.
2. **D1 is approved (2026-12-15).** The approval and six rulings are `docs/design/D1-APPROVAL-2026-12-15.md`; the architecture is ADR-0024 and the build contract is spec 0006.
3. **Increment 6 is deployed to staging behind the gate** (task 2 complete; owner enrolment completed 2026-12-15T15:28:16Z; task 4 checkpoint completed 18:16:33Z; F1 fixed by PR #52 on tag `staging-2026.12.15.3`; task 5 step-up window (ADR-0026) merged as `69af18d` via PR #54 and live on tag `staging-2026.12.15.4` with migration 0008); task 5 visual review is not started; owner checkpoint steps are prepared in `docs/verification/INCREMENT-6-TASK5-STEPUP.md` §8.
4. **Brevo is absent as a chain entry, not a missing transport.** When an account + API key exist, add `DPA_BREVO_API_KEY` and include `brevo` in `DPA_EMAIL_PROVIDER_ORDER`; no `DPA_EMAIL_TRANSPORT` change is needed. The DKIM/SPF records and received-header evidence follow the same path as Resend and Mailjet.
5. Increment 6 delivered the TOTP enrolment seam, the `__Host-` cookie, CSRF, step-up (now a ten-minute routine elevation window plus per-action fresh confirmation, ADR-0026), the gate, and the seven sections; the owner has completed enrolment and the positive step-up export checkpoint, and the agent live-proved positive routine mutations across the sections on a temporary synthetic identity with the seed restored and zero artefacts remaining. The owner's own browser checkpoint remains his action.
6. Keep production launch, public student ingress, and payment charging closed.
7. Close K1 Egyptian leg before Phase 2 acceptance; K3 physical leg before Phase 3 acceptance.
8. Owner: copy the signing key + passphrase record to two offline media before any APK signing.

## Blocked / owner actions

| Item | Owner action | Gates |
|---|---|---|
| D1 design approval | **Closed 2026-12-15** — six rulings recorded | Increment 6 |
| Dashboard owner onboarding | **Closed 2026-12-15** — owner enrolled (active admin `31d6722c2d8f`, confirmed TOTP; 0 open tokens); Mohamed placeholder locked/disabled with no token or gate access | Task 4 complete |
| Owner TOTP enrolment | **Closed 2026-12-15** — owner completed enrolment and the positive `report.export` step-up checkpoint at 20:16 Africa/Cairo | Task 5 visual review |
| Owner step-up checkpoint (ADR-0026) | Confirm once in the dashboard: first routine action (`course.create`) → modal; second routine action (`lesson.create`) → no modal; one per-action action (`report.export`) → modal inside the window; expected views in `docs/verification/INCREMENT-6-TASK5-STEPUP.md` §8 | Task 5 close |
| Strix static review | Start the local LLM endpoint or authorize an alternative; stay within `--max-budget 1.00 --max-turns 8` | Phase 1 exit gate |
| K1 Egyptian-network leg | Run one presigned PUT/GET from an Egyptian connection | Phase 2 acceptance |
| K3 physical-device leg | Start the phone bridge or attach a low-end and mid-range Android device (re-probed 2026-12-19: `adb devices` empty, bridge 127.0.0.1:2222 refused, no USB phone — `docs/verification/STUDENT-APP-S0.md`) | Phase 3 acceptance |
| Two offline signing-key copies | Copy encrypted keystore + passphrase record to two offline media | Before APK signing in Phase 3 |
| Offline restic-password copy | Copy `/etc/dr-pargal/secrets/restic-password` to offline media | Disaster recovery if the host is lost |
| Brevo API key and sending domain | Create/authorize a Brevo account and hand over the API key through secure entry; confirm the sending domain (`ahmedsaleh.pro` or a subdomain) | Increment 10: live alert delivery + SPF/DKIM/DMARC |
| Gmail inbox access | Connect Gmail in the Hermes app or provide an app password through the sealed staging channel; the agent reads the four test messages' `Authentication-Results` | Increment 12: received SPF/DKIM/DMARC evidence (KI-02/KI-03) |
| Projects v2 board | Optional; `gh auth refresh -s project` if wanted | Nothing |

## Known issues

Numbered register, reconciled at the Phase 1 exit gate (2026-12-11). Each entry carries exactly one
class so the count is decidable. A closed item is removed rather than left as history; history lives
in the increment verification receipts.

**54 entries — 8 owner actions, 22 open engineering, 6 scheduled, 18 accepted (design or instrument limit).**
KI-46 to KI-49 are **closed in Increment 11**; their IDs are retired, not reused (evidence: `docs/verification/INCREMENT-11.md`).

| ID | Class | Issue |
|---|---|---|
| KI-01 | Owner | **Strix static review not performed.** The configured endpoint `http://127.0.0.1:4100/v1` has no listener; deterministic scanners plus a source-derived OWASP matrix substitute. Any dynamic scan needs per-target owner authorisation. Blocks production launch. |
| KI-02 | Owner | **Mailjet/Resend inbox placement and received authentication unverified.** Both providers accept live sends on the sealed keys; no inbox is reachable from the host, so `Authentication-Results` is unread and Gmail access is an owner action. |
| KI-03 | Owner | **SPF/DKIM/DMARC published; received headers unread.** DMARC `p=quarantine` with Cloudflare reporting; SPF includes Mailjet, Cloudflare, and Sendinblue; `mailjet._domainkey` and `resend._domainkey` exist; no Brevo DKIM selector. Live sends are accepted; received authentication results need inbox access. |
| KI-04 | Owner | **Owner interactive one-time-PIN login on staging not exercised**; only the policy shape, the deny-by-default 302, and the service-token path are verified. |
| KI-05 | Owner | **No physical Android device attached** (`adb devices` empty) and the phone reverse bridge is down (`127.0.0.1:2222` absent). |
| KI-06 | Owner | **K1 Egyptian-network leg cannot run from Amsterdam**; needs an Egyptian vantage. Gates Phase 2 acceptance. |
| KI-07 | Owner | **Offline restic-password copy** — the host copy is the only copy today. |
| KI-08 | Owner | **Two offline signing-key copies pending** — required before APK signing in Phase 3. |
| KI-09 | Open | **Admin-surface controls absent until Increment 6**: TOTP enrolment/enforcement, `__Host-` cookie, CSRF, step-up. The student API is Bearer-only and carries no cookie. |
| KI-10 | Open | **Outbox carries no recipient locale**, so transactional email renders `DEFAULT_LOCALE`; the Arabic catalog is tested but unused until the column exists. |
| KI-12 | Open | **`expiresAt` is always `null`** in entitlement responses; no expiry feature exists. |
| KI-13 | Open | **`ALTER TABLE … ADD COLUMN … IDENTITY` on a populated ledger is untested**; every database started empty. Trigger: first ledger backfill. |
| KI-14 | Open | **Staging boot proven by unit stop/start, not a host reboot** (foreign workloads share the host). |
| KI-15 | Scheduled | **Refund and chargeback** are tested at the ledger level but have no HTTP surface until the payment phase. |
| KI-16 | Scheduled | **Visual tests for both themes and both languages** land with Increment 6 (admin) and Phase 3 (mobile). |
| KI-17 | Scheduled | **Android developer registration deferred** by owner ruling; the 2027 verification wave remains a known post-launch risk. |
| KI-18 | Accepted | **Tunnel signal accepts an Access `302`**; no service token is provisioned, so origin health rests on the loopback readiness probe. |
| KI-19 | Accepted | **Monitor reads the database as the container superuser** over the local socket; no dedicated monitoring credential (ADR-0021 records the rejected alternative). |
| KI-20 | Accepted | **The unhandled-error log line carries the error name only**; a diagnosis that needs the message must reproduce it, by design. |
| KI-21 | Accepted | **The generated client `@dr-pargal/contracts/client` is not consumed** by admin or mobile yet. |
| KI-22 | Accepted | **`tools/contracts-gen` pins TypeScript 5.9.3 locally** for the `openapi-typescript` peer; the workspace compiler remains 6.0.3. |
| KI-23 | Accepted | **Runtime SQL is hand-written `postgres.js`** in service store modules; `@dr-pargal/db` is imported for the reconciliation helper, not as a runtime ORM layer. |
| KI-24 | Accepted | **50-concurrent HTTP test runs in-process with a 6-connection pool**; the 50-way proof is the direct SQL test on a 50-connection pool. |
| KI-25 | Accepted | **The non-enumeration timing test is load-sensitive** — an instrument, not a contract; samples are interleaved, but a contended runner can move the medians. |
| KI-26 | Accepted | **Staging image IDs are not reproducible across rebuilds**; the tag and commit are the deployment identity, and each receipt records the image IDs actually running. |
| KI-27 | Accepted | **Access `options_preflight_bypass` is required** for browser CORS preflights because preflights carry no Access credentials; every non-preflight request still requires Access. |
| KI-28 | Accepted | **Cloudflare Access needs ~30 s to propagate a new service-token policy**; the authenticated smoke must settle before it runs (10/22 at 0 s, 22/22 at 30 s — propagation, not a service fault). |
| KI-29 | Accepted | **`esbuild <=0.24.2` moderate advisory** (GHSA-67mh-4wv8-2f99) via `drizzle-kit → @esbuild-kit/esm-loader`; dev-only, no production path. Trigger: drizzle-kit major upgrade. |
| KI-30 | Accepted | **One semgrep MEDIUM**: `pnpm minimumReleaseAge` 1440 min (24 h enforced) against the rule's 10 080 min recommendation; rationale in `docs/verification/INCREMENT-2.md`. |
| KI-31 | Accepted | **Backup retention keeps one extra oldest snapshot** while the 4-week / 6-month buckets fill (restic's documented "keep the oldest"); grouping disabled with `--group-by ''`. |
| KI-32 | Accepted | **`status.json` retains the 05:36:12Z lock-collision failure as history**; the alert key is `last_success_epoch` (age), not `last_failure_epoch`. |
| KI-33 | Accepted | **`docker system df` holds reclaimable images and build cache**; no prune was run without authorisation. |
| KI-34 | Open | **`auth_rejections` counts limiter rows, not distinct subjects** (`select count(*)` over `rate_limit_buckets`; the PK is `(scope, subject_hash)`, and one actor is charged in several scopes), so the threshold of 30 is reached by roughly 5–10 actors. Over-alerts (fail-closed) and contradicts ADR-0021 item 6. Fix: `count(distinct subject_hash)` plus a test, next code increment. |
| KI-35 | Open | **No restore-drill timer.** ADR-0009 requires a monthly drill; `restore-drill.sh` exists as a manual script only, and no monitor signal covers drill age. Unmet ADR obligation; close before production. |
| KI-36 | Open | **`/health/startup` is required by ADR-0009 but absent** from the app and the OpenAPI contract. Implement it or amend ADR-0009; close before production. |
| KI-37 | Open | **Rollback is a source rebuild, not an artifact rollback.** `rollback-staging.sh` delegates to the deploy script (fetch → build → migrate), so it needs GitHub and registry reachability, produces different image IDs, and does not check schema drift; `git fetch --tags --force` trusts tag immutability, which is not enforced. |
| KI-38 | Open | **The git-bundle leg fails silently.** It records only success keys in `status.json`; no failure key and no bundle-age signal, so a broken off-host repository copy is invisible. |
| KI-39 | Open | **Monitor mail has no retry/dead-letter.** `last_alert_at` is stamped even when the send fails, so a transient failure at the third strike is retried only at the 6-hour re-notify. Compounded by KI-02 (no Brevo key). |
| KI-40 | Open | **A failed deploy leaves the new stack running**; the health `curl` has no `--max-time`, and no automatic rollback or post-failure cleanup runs. |
| KI-41 | Open | **Three low-severity monitor/log defects:** (a) `read_env_file` catches only `FileNotFoundError`, so a permission error on `alert.env` aborts before `save_state()` and resets strikes; (b) `DPA_MONITOR_SYSLOG` is dead (`syslog` not in `DEFAULTS`); (c) the logger spreads caller fields after the header, so a field named `ts`/`level`/`msg` overwrites the line header, and `state.tmp` is created before `chmod 600`. |
| KI-42 | Open | **No worker healthcheck or heartbeat**; `queue_age` detects a wedge only while mail is pending. |
| KI-43 | Open | **`status.json` is rewritten non-atomically**; `backup-age.sh` dies with a raw traceback on a corrupt file instead of a bounded error. |
| KI-44 | Accepted | **Guards are grep assertions on source text** (presence, not behaviour); the Python unit suite is the behavioural leg. Prefer behavioural checks as code evolves. |
| KI-45 | Open | **`pg_dump` is database-scoped:** cluster roles are not in the dump, the restore drill runs in the same cluster where the roles already exist, and the host-rebuild order (bootstrap → secrets → roles → DB → restore → migrate → verify) is undocumented and unexercised. |
| KI-50 | Open (LOW) | **An idempotent replay of a login/verify rotates the session and returns a different token**, so the stored-response contract of ADR-0013 §8 does not hold and the client's earlier token becomes a reuse trigger. |
| KI-51 | Open (LOW) | **The lockout escalation branch is unreachable.** `strikes` is capped at `LOCKOUT_MAX_STRIKES = 4` while the predicate needs `strikes + 1 > 5`, so the documented 15 min × 2ⁿ escalation to 1 h never engages; the GCRA emission interval is the only bound (≈20 attempts/hour). |
| KI-52 | Scheduled | **The admin session cannot be established** (Increment 6 fix). Login returns no access token in the body, the refresh token is cookie-bound while `/v1/auth/refresh` reads the body and requires the device id that login generated privately, and the minted audience is `dr-pargal-app` while admin routes require `dr-pargal-admin`. Fail-closed, but the admin/CSRF surface is unreachable until Increment 6. |
| KI-53 | Scheduled | **The CSRF secret is derived from the public `kid`** (`HMAC("dpa-csrf", kid)`), so the double-submit token is a function of public data plus the session id, and it is compared with `!==` rather than `timingSafeEqual`. Fix with a dedicated `DPA_CSRF_SECRET` in Increment 6. |
| KI-54 | Scheduled | **`payment_events` is RLS-exempt, readable by `dpa_app`, and invisible to the RLS audit** (the audit keys on `user_id`; the table has `order_id`). No exposure today; a payment-phase query that forgets the ownership join would return another payer's payload. Fix when the payment phase opens. |
| KI-55 | Open (LOW) | **Auth and worker logs bypass the redacting logger**: the auth runtime sink and two route `console.error` calls are outside `createLogger`, and the default `log` mail transport writes the full recipient address to stdout. Current fields carry no credential, but the redaction rules are bypassed by construction in the credential-handling subsystems. |
| KI-56 | Open (LOW) | **Access tokens outlive revocation and disablement by up to 15 minutes**, and entitlement reads never check the session or `users.status`; ADR-0014 §5 says every request resolves `sub` and `sid` and re-reads status, which is true of `me` only. Either add the check or state the bound in the ADR and SECURITY.md. |
| KI-57 | Accepted | **Register and reset-request paths are not work-equalised** (a duplicate email returns before the token/outbox/consent writes); the difference sits far below the measured noise floor and is not a practical enumeration channel. |
| KI-58 | Open (LOW) | **`setUserContext` in `packages/db/src/client.ts` is exported, unused, and session-scoped** (`set_config(..., false)`), the exact pooled-connection RLS bleed the codebase avoids; delete it or require a transaction handle so misuse cannot compile. | 

| KI-59 | Open | **KEK rotation is not automated and the key id is not stored per outbox row.** Rotating `DPA_KEY_KEK` requires draining or re-issuing pending outbox rows; the procedure is unexercised. Close before the first key-rotation drill. |
