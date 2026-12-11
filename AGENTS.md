# AGENTS.md — Dr. Pargal Academy

Project law for every agent working in this repository. Read this file first, then `docs/STATE.md`, then `docs/SESSION-HANDOFF.md`, then the ADR index.

## Identity

- Brand: **Dr. Pargal Academy** (English, unchanged).
- Arabic brand (owner ruling 10, 2026-12-11; O-1 closed): UI and logo use the **short form**
  **د. برجل اكاديمي**; legal documents use the **full form** **أكاديمية الدكتور برجل** — single
  source `app.name` in `packages/i18n/src/messages.ts`. The short form is written exactly as the
  owner ruled, including `اكاديمي` without hamza. The `بارجال` spelling is rejected and must not
  appear in any surface.
- Brand site: `pargal.ahmedsaleh.pro` is the canonical public site (2026-12-11), and
  `bergel.ahmedsaleh.pro` is retired. The site is landing, download and waitlist only: it has no
  administration, and the legacy operator console was removed rather than guarded. The site is the
  design foundation; its repository is a separate project and its identifiers are not renamed from
  here.
- Repository: `dr-pargal-academy`.
- Android application ID: `pro.ahmedsaleh.drpargal`.
- Hostnames: `app.ahmedsaleh.pro` (API and admin), `academy.ahmedsaleh.pro` (site and iPhone waitlist), `media.ahmedsaleh.pro` (encrypted media), `get.ahmedsaleh.pro` (APK downloads).
- Buckets: `dpa-sources`, `dpa-media`, `dpa-artifacts`, `dpa-backup`.
- Env prefix: `DPA_`.
- Memory scope: `project:dr-pargal-academy` in the `hermes-myai` bank.

## Owner rulings (2026-12-10)

1. **Full access and full control.** No approval tiers. The only fences are the explicit scope of the current round and the security rules in this file.
2. **Registration open to any age.** Build the guardian-consent seam disabled. Collect minimal data. Legal review is a pre-launch item. Do not re-argue this ruling.
3. **GitHub stays Free; repository is public.** Public visibility buys branch protection, rulesets, secret scanning, and code scanning. No secrets, keys, or credentials ever; no student data; no course content. Security by design, not obscurity. No license file.
4. **Cloudflare R2 first, free tier.** Start inside 10 GB. Paid R2 or other storage is a later owner decision.
5. **Domain `ahmedsaleh.pro`.** Subdomains as above. Cloudflare control is delegated.
6. **Signing key generated once in Phase 0.** RSA 4096, encrypted, two offline copies, fingerprint recorded. Never sign releases in CI. Android developer registration is deferred until after launch; a later package/key change and full reinstall is accepted.
7. **In-app rights and privacy at professional-app grade.** Content ownership/rights page, full privacy policy in clear language, terms of use, refund policy, explicit recorded consent at registration with version and timestamp, and user data rights (access, correction, deletion, export).
8. **In-app update system.** On open the app checks the server. A normal update shows Update/Later; Later dismisses and continues. An essential update shows a must-update message and the app does not work until updated. The server controls which versions may run.
9. **Light and dark mode, Arabic and English, from the foundation.** Both themes and both languages are supported capabilities, not later additions. Design tokens are theme-aware with both modes defined; every user-facing string goes through an i18n layer with Arabic and English catalogs; layout is RTL/LTR correct by construction; numbers, dates, and pluralization use locale-aware formatting. No hard-coded colors, no hard-coded user-facing strings, no direction-specific layout hacks. Implementation and visual tests land in the admin and mobile increments; the contract and token foundations must not make either a retrofit.
10. **Brand naming and the public site hostname (2026-12-11).** The Arabic brand uses a short form in the UI and logo and the full Arabic form in legal documents; English is unchanged. The exact forms are **د. برجل اكاديمي** (UI and logo, written with `اكاديمي` without hamza) and **أكاديمية الدكتور برجل** (legal documents); English is **Dr. Pargal Academy**. The `بارجال` spelling is rejected. The brand correction is copy, not identifiers: no repository, package id, bucket, or internal identifier is renamed. `pargal.ahmedsaleh.pro` is the canonical public site and `bergel.ahmedsaleh.pro` is retired. The public site is landing, download and waitlist only: it has no administration, and the legacy operator console was removed at the root rather than guarded. The dashboard belongs to the new project and lives on its own protected site. The new app links to the site; it does not fork its identity.

## Phase 1 approval (2026-12-10)

Phase 1 foundation is approved with conditions:

1. **Scope:** monorepo, auth, entitlement ledger, staging, backups, monitoring, API contract.
2. **Closed surfaces:** no production launch, no public student ingress, no payment charging.
3. **K1 Egyptian-network leg gates Phase 2 acceptance.** The local storage leg passed; the Egyptian leg is still blocked.
4. **K3 physical-device leg gates Phase 3 acceptance.** The emulator proof passed; physical devices are still blocked.
5. **Two offline signing-key copies** are the owner's action before code depends on the key.
6. **No direct commits to `main`.** Every change goes through a pull request with green checks. The owner approves PRs touching `infra/`, `migrations/`, `.github/workflows/`, `docs/adr/`, and `docs/security/`; the agent may admin-merge docs/CI-only PRs with the reason recorded in the PR.
7. **No birth date at registration** unless counsel justifies it. Do not collect personal data that serves no decision.
8. **4K capacity gate accepted for launch.** 4K remains an overnight/dedicated-worker path.
9. **Projects board is optional.** `docs/PROJECT-BOARD.md` is the documented fallback.
10. **Session context limit:** end sessions between **350k and 450k context**. See §Session lifecycle.

## Approved Phase 1 decisions (2026-12-10)

- **P-A — birth date:** approved. ADR-0011 supersedes the birth-date clause in ADR-0006, ADR-0010, and spec 0002.
- **P-B — staging ingress:** approved. `staging.ahmedsaleh.pro` with a project-scoped Cloudflare Tunnel and Access, for Increment 7. No public port; no UFW change.
- **P-C — alerting:** approved. Email alerting for Increment 9. The destination is held privately outside this repository; local alerts remain the backup.

## Sequencing ruling (2026-12-10)

1. **Backend first, completely.** All backend increments and their details finish before any frontend or design work.
2. **The admin dashboard moves.** The admin dashboard increment follows the backend increments and a separate design phase in which the owner approves brand, style, and the design system. That phase is **D1**.
3. **Design tokens and i18n remain foundation only until D1.** No UI implementation, screens, or visual tests depend on them before D1.
4. **Phase 1 sequence:** Increment 3 (database) → Increment 4 (auth) → Increment 5 (entitlements) → Increment 7 (staging ingress) → Increment 8 (backups) → Increment 9 (monitoring) → Increment 10 (Phase 1 exit gate) → D1 (owner design approval) → Increment 6 (admin dashboard). Increment numbers are stable; this order is the ruling.

## Defaults adopted with the rulings

- Light and dark themes; Arabic and English from the foundation.
- One course product with per-course entitlement.
- Manual verified transfer first, then Paymob.
- Arabic-first UI with English toggle and full RTL.
- Brevo email to start, with SPF/DKIM/DMARC.
- Backups off-host with a monthly restore drill.
- One signing key, one application ID, monotonic `versionCode`.

## Non-negotiables

- **No secret in git.** No `.env`, keystore, private key, token, password, DSN, or credential. Gitleaks and the naming guard enforce this.
- **No student data or course content in git.** Ever. Public repository.
- **No license file.** All rights reserved.
- **Spelling:** `Academy` everywhere. The common misspelling of Academy must never appear in a tracked file, package name, hostname, bucket, or listing. `scripts/naming-guard.sh` fails the build.
- **No new public port on the host.** Production ingress is a project-scoped Cloudflare Tunnel in Phase 1; services bind loopback.
- **No production work without a rollback.** A migration, deploy, or ingress change names its rollback before the first write.
- **No auto-updates.** Base images and tools are pinned; Dependabot PRs are reviewed; no Watchtower.
- **No touching other projects.** `bergel-*`, `redz-*`, `et-bot`, `engram-*`, and other units/volumes are foreign scope.
- **No direct commit to `main`.** Branch, PR, green checks, merge. The only exception is an owner-authorized emergency recovery, recorded.

## Tool adoption

Tools enter by phase, at the moment their proof gate is needed. Each is pinned and verified; a newest-major version is a proof obligation with a documented stable fallback. Do not bulk-install the proposal's additions list.

## Commands

| Task | Command |
|---|---|
| Naming/secret-file guard | `bash scripts/naming-guard.sh` |
| Required docs and links | `bash scripts/docs-check.sh` |
| Evidence block | `bash scripts/evidence.sh` |
| State verification | `bash scripts/verify-state.sh` |

## Cold start (every session)

1. Read `AGENTS.md`, `docs/STATE.md`, `docs/SESSION-HANDOFF.md`, and `docs/adr/README.md`.
2. Run `bash scripts/verify-state.sh`.
3. Read the project-tagged facts from the `hermes-myai` bank (`project:dr-pargal-academy`).
4. Produce a 10-line situation report: phase, deployed SHA, health, migration count, open decisions, last backup, known issues, next action, signing fingerprint, storage bucket.
5. Do not act on a fact that fails verification; report the conflict.

## Session lifecycle

- **End sessions at 350k–450k context.** Do not let a session run to the provider limit. The Phase 0 close session reached ~516k; that is the last exception, not a precedent.
- Before closing, update `docs/STATE.md` and `docs/SESSION-HANDOFF.md`; retain the durable facts in the bank (one per call, pointer-grade, with evidence paths); run the naming, docs, and state checks; land the close-out through a PR.
- A fresh session must recover the full picture from `AGENTS.md` + `STATE.md` + `SESSION-HANDOFF.md` + ADRs + the bank, not from conversation history.
- If a fact is only in conversation at close, it is a defect. Put it in a file or the bank before stopping.

## Pull request rule

- Branch from `main`; never commit to `main`.
- Every PR runs `verify`, `security`, and `analyze`. Merge only when the checks are green on the PR head SHA.
- **Owner approval required:** `infra/`, `migrations/`, `packages/db/migrations/`, `.github/workflows/`, `docs/adr/`, `docs/security/`.
- **Agent admin-merge allowed:** docs-only and CI-only PRs, with the reason recorded in the PR (e.g. “docs-only close-out; no runtime, migration, workflow, ADR, or security change”).
- The owner account is the only reviewer; the agent may not self-approve. Admin merge uses the ruleset bypass and is recorded.

## Definition of done

A work item is done only when: the acceptance criterion is written; a failing test existed (or the reason it cannot); CI is green on the exact SHA; the interface the owner uses was exercised; neighbouring behaviour still works; docs/ADR/STATE are updated; and the PR contains commands, counts, artifact digests, and a “not verified” section.

## Protected paths

`.github/`, `AGENTS.md`, `SECURITY.md`, `docs/adr/`, `docs/security/`, `docs/legal/`, `infra/`, `packages/db/migrations/`, `packages/db/src/schema.ts`, `scripts/`, `docs/STATE.md`, `docs/SESSION-HANDOFF.md`. A change here requires an ADR or a written owner ruling.

## Commit and branch conventions

- Branches: `feat/`, `fix/`, `docs/`, `chore/`, `infra/`.
- Commits: Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`).
- No direct push to `main`; use a PR.
- Author identity: `Hermes <hermes@myai.local>`; the pushing account is the owner's. State this in release notes when it matters.

## Current phase

**Phase 1 in progress.** Increment 1 (monorepo skeleton and pinned-toolchain smoke) is delivered in PR #7. Increment 2 (contracts) is merged as `58d7b46` via PR #8. Increment 3 (database, roles, migrations, RLS) is merged as `35fdcb9` via PR #11. Increment 4 (auth) is merged as `f506570` via PR #15, and ADR-0017 as `2b4d5d5` via PR #14. **Increment 5 (entitlement ledger) is merged as `4608385` via PR #18**, including ADR-0018 and the ADR-0015 amendment. **Increment 7 (staging ingress) is merged as `4d1fe3a3` via PR #20 under owner approval**, deployed from tag `staging-2026.12.10.4`. **Increment 8 (backups and restore drill) is merged as `fee7e2764851d729413fa1244f7c3a6cfb7a46f1` via PR #22 under owner approval.** **Increment 9 (monitoring and email alerting) is merged as `eebc7bf5985928eec68ac01865f0b4043049df92` via PR #24 under owner approval.** **Increment 10 (Phase 1 exit gate) is merged as `f712f18` via PR #26 under owner approval (conditional; no waiver of KI-46–KI-49).** **Increment 11 (security hardening) is delivered in PR #27 for owner approval; evidence `docs/verification/INCREMENT-11.md`.** Staging runs tag `staging-2026.12.11.1` (`dcee9506…`) until the hardening deploy. Backend increments run first; the admin dashboard waits for the D1 design phase (§Sequencing ruling). Phase 1 scope is foundation only: monorepo, auth, entitlement ledger, staging, backups, monitoring, API contract. No production launch, no public student ingress, no payment charging.
