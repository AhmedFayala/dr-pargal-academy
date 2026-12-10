# AGENTS.md — Dr. Pargal Academy

Project law for every agent working in this repository. Read this file first, then `docs/STATE.md`, then the ADR index.

## Identity

- Brand: **Dr. Pargal Academy** (English). The Arabic brand form is **UNKNOWN** until the owner confirms it; final Arabic copy is a legal/brand review item.
- Repository: `dr-pargal-academy`.
- Android application ID: `pro.ahmedsaleh.drpargal`.
- Hostnames: `app.ahmedsaleh.pro` (API and admin), `academy.ahmedsaleh.pro` (site and iPhone waitlist), `media.ahmedsaleh.pro` (encrypted media), `get.ahmedsaleh.pro` (APK downloads).
- Buckets: `dpa-sources`, `dpa-media`, `dpa-artifacts`, `dpa-backup`.
- Env prefix: `DPA_`.

## Owner rulings (2026-12-10)

1. **Full access and full control.** No approval tiers. The only fences are the explicit scope of the current round and the security rules in this file.
2. **Registration open to any age.** Build the guardian-consent seam disabled. Collect minimal data. Legal review is a pre-launch item. Do not re-argue this ruling.
3. **GitHub stays Free; repository is public.** Public visibility buys branch protection, rulesets, secret scanning, and code scanning. No secrets, keys, or credentials ever; no student data; no course content. Security by design, not obscurity. No license file.
4. **Cloudflare R2 first, free tier.** Start inside 10 GB. Paid R2 or other storage is a later owner decision.
5. **Domain `ahmedsaleh.pro`.** Subdomains as above. Cloudflare control is delegated.
6. **Signing key generated once in Phase 0.** RSA 4096, encrypted, two offline copies, fingerprint recorded here. Never sign releases in CI. Android developer registration is deferred until after launch; a later package/key change and full reinstall is accepted.
7. **In-app rights and privacy at professional-app grade.** Content ownership/rights page, full privacy policy in clear language, terms of use, refund policy, explicit recorded consent at registration with version and timestamp, and user data rights (access, correction, deletion, export).
8. **In-app update system.** On open the app checks the server. A normal update shows Update/Later; Later dismisses and continues. An essential update shows a must-update message and the app does not work until updated. The server controls which versions may run.

## Defaults adopted with the rulings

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

1. Read `AGENTS.md`, `docs/STATE.md`, `docs/adr/README.md`.
2. Run `bash scripts/verify-state.sh`.
3. Read the latest facts from the `hermes-myai` memory bank tagged `project:dr-pargal-academy`.
4. Produce a 10-line situation report: phase, deployed SHA, health, migration count, open decisions, last backup, known issues, next action, signing fingerprint, storage bucket.
5. Do not act on a fact that fails verification; report the conflict.

## Definition of done

A work item is done only when: the acceptance criterion is written; a failing test existed (or the reason it cannot); CI is green on the exact SHA; the interface the owner uses was exercised; neighbouring behaviour still works; docs/ADR/STATE are updated; and the PR contains commands, counts, artifact digests, and a “not verified” section.

## Protected paths

`.github/`, `AGENTS.md`, `SECURITY.md`, `docs/adr/`, `docs/security/`, `docs/legal/`, `infra/`, `scripts/`, `docs/STATE.md`. A change here requires an ADR or a written owner ruling.

## Commit and branch conventions

- Branches: `feat/`, `fix/`, `docs/`, `chore/`, `infra/`.
- Commits: Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`).
- No direct push to `main` once the ruleset is active; use a PR. The owner account may bypass for emergency recovery, recorded in the PR.
- Author identity: `Hermes <hermes@myai.local>`; the pushing account is the owner's. State this in release notes when it matters.

## Current phase

Phase 0 only. No application code, no production deployment, no public ingress for students, no payment charging, no touching other projects. Stop at the Phase 0 gate.
