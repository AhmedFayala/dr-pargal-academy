# Project State

**Phase:** Phase 1 in progress — Increment 3 merged as `35fdcb9` (PR #11); ADR-0017 merged as `2b4d5d5` (PR #14); Increment 4 (auth) merged as `f506570` (PR #15); Increment 5 (entitlement ledger) merged as `4608385` (PR #18); **Increment 7 (staging ingress) merged as `4d1fe3a3df3b8231214053f1760d6f717747e723` via PR #20 under owner approval.** **Increment 8 (backups and restore drill) is merged as `fee7e2764851d729413fa1244f7c3a6cfb7a46f1` via PR #22 under owner approval.** **Increment 9 (monitoring and email alerting) is merged as `eebc7bf5985928eec68ac01865f0b4043049df92` via PR #24 under owner approval (ruleset bypass, recorded).** **Increment 10 (Phase 1 exit gate) is next.**
**Last updated:** 2026-12-11 (Increment 9 merge close, Africa/Cairo).
**Deployed application:** staging only — `https://staging.ahmedsaleh.pro`, behind Cloudflare Access, from tag `staging-2026.12.10.4`.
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
| Staging hostname | `staging.ahmedsaleh.pro` live behind Cloudflare Access; tunnel `drpargal-stg-ingress` (`23306e9b…`), 4 QUIC connections | 2026-12-10 |
| Android package | `pro.ahmedsaleh.drpargal` (no production APK yet) | 2026-12-10 |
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
| Test suite | **186 tests / 24 files** (api 61, contracts 29, db 23, contracts-gen 17, core 15, config 12, worker 12, guards 7, i18n 6, design-tokens 4; DB leg runs with `DPA_TEST_ADMIN_URL`) | 2026-12-10 |
| Database | 18 tables + `entitlement_access` view; 5 forward-only migrations (`0004` adds the ledger sequence and the append function); schema `7ea3314c…` (`pg_dump 18.7`, `--restrict-key=aaaa…aaaa`, a fixed non-secret constant); migration `0004` `ca92f5d3…` | 2026-12-10 |
| Database roles | `dpa_owner` NOLOGIN; `dpa_migrator`, `dpa_app`, `dpa_readonly` LOGIN; none superuser/BYPASSRLS | 2026-12-10 |
| RLS | Enabled on **9** user-subject tables (7 + `auth_sessions`, `auth_tokens`); 24 policies; audit `unprotected_user_data_tables=0`; denial matrix 21 DB tests | 2026-12-10 |
| Entitlement ledger | Append-only; `seq` is a database-assigned identity total order; app `INSERT`/`SELECT` only; trigger blocks UPDATE/DELETE for owner (`23001`); cross-subject writes only through `app.append_entitlement` | 2026-12-10 |
| EXPLAIN | Five hot queries, five Index Scan plans; `docs/verification/explain-increment-3.txt` | 2026-12-10 |
| SBOM | Trivy 0.76.1 CycloneDX, 330 components, CI artifact + sha256; local digest `20e62757…` | 2026-12-10 |
| Secret history | gitleaks 8.30.1, 46 commits, no leaks; only `.env.example` secret-named file ever added | 2026-12-10 |
| Theme foundation | `packages/design-tokens`: light + dark semantic tokens, WCAG AA body contrast | 2026-12-10 |
| Language foundation | `packages/i18n`: `ar` + `en` key-identical catalogs, Intl number/date/plural | 2026-12-10 |
| UI guard | `tools/guards` rejects hex colors and raw user-facing strings in `apps/**`; canary proven | 2026-12-10 |
| Alert destination | Approved for Increment 9; held privately outside the repository | 2026-12-10 |
| Staging runtime | Compose `drpargal-stg`; Caddy `127.0.0.1:18080`, API/worker/Postgres unpublished; caps per ADR-0003; units enabled | 2026-12-10 |
| Staging deploy | Tag `staging-2026.12.10.4` (`422b5d02…`); rollback receipt to `.3`; health live/ready 200 | 2026-12-10 |
| Backups | `pg_dump -Fc` every 6 h via `drpargal-backup.timer` (UTC 00:15/06:15/12:15/18:15, `Persistent=true`); restic S3 to R2 `dpa-backup`; retention 7 six-hourly / 4 weekly / 6 monthly with `--group-by ''`; secrets in every snapshot | 2026-12-11 |
| Backup status signal | `/var/lib/dr-pargal-backup/status.json` (`last_success_epoch`, snapshot id, dump SHA-256, retention); `drpargal-backup-age` fails past 7 h | 2026-12-11 |
| Git bundle | `git bundle --all` daily via `drpargal-gitbundle.timer` (03:30 UTC), verified, restic tag `git-bundle`; retention 7 daily / 4 weekly / 6 monthly | 2026-12-11 |
| Restore drill | Scratch-DB restore, 19/19 tables row-count + checksum equal, 24/24 RLS policies, secrets restored, `restic check` + `--read-data` clean, corrupted dump rejected, 23.5 s vs 14,400 s RTO | 2026-12-11 |
| R2 usage | Account 4,461,861,334 B = 41.55 % of the 10 GiB free tier; `dpa-backup` 873,925 B (25 objects); restic raw 854,827 B across 12 snapshots | 2026-12-11 |
| Production ingress | None. `staging.ahmedsaleh.pro` is the only live hostname and is Access-gated. | 2026-12-10 |
| Structured logs | JSON line per request with `x-request-id`; two-sided redaction (secret keys, JWT, Bearer, `xkeysib-`, PEM, DSN, email local part); query string and headers never logged; 19 tests | 2026-12-11 |
| Log rotation | `json-file` 10 MB × 3 on all five staging services (ADR-0009) | 2026-12-11 |
| Health monitor | `drpargal-monitor.timer` every 2 min; 8 signals; 3 consecutive failures; 6-hour re-notify; state `/var/lib/drpargal-monitor/state.json`, ledger `alerts.jsonl` | 2026-12-11 |
| Reconciliation schedule | `drpargal-reconcile.timer` 04:15 UTC (`Persistent=true`); live run `ok:true`, six checks at 0; mismatch raises a monitor alert; DSN passed by env name only | 2026-12-11 |
| Alert channel | Brevo transport implemented in worker and monitor; destination only in `/etc/dr-pargal/secrets/alert.env`; live send blocked on an owner API key | 2026-12-11 |
| DNS authentication | SPF `include:_spf.mx.cloudflare.net` only; DMARC `p=quarantine`; no Brevo DKIM selector and no `brevo-code`; close-out procedure written | 2026-12-11 |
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
| 2 | Contracts | **Merged in PR #8 as `58d7b46`** | 18 paths; non-enumeration, reset tokens, idempotency, pagination, body limits; `docs/verification/INCREMENT-2.md`; ADR-0012, ADR-0013, specs 0003/0004 |
| 3 | Database, roles, migrations | **Merged in PR #11 as `35fdcb9`** | 14 tables + view; 4 roles; RLS on 7 tables; 3 migrations; `docs/verification/INCREMENT-3.md` |
| 4 | Auth (no birth date) | **Merged as `f506570` (PR #15)** | ADR-0011/0013/0014/0017; 129 tests; attack suite: 100 attempts blocked at 6, timing Δ0.0–0.5 ms after equalising the unknown-account path; `docs/verification/INCREMENT-4.md` |
| 5 | Entitlement ledger | **Merged as `4608385` (PR #18)** | `0004` seq + append function; admin grant/revoke; derived reads; reconciliation CLI; 149 tests; `docs/verification/INCREMENT-5.md` |
| 6 | Admin dashboard | **Moved** — after Increment 10 and D1 design phase | — |
| 7 | Staging ingress (`staging.ahmedsaleh.pro`) | **Merged as `4d1fe3a3…` via PR #20** | Tag `staging-2026.12.10.4`; 22/22 HTTPS smoke; rollback receipt; `docs/verification/INCREMENT-7.md`; ADR-0019 |
| 8 | Backups + restore drill | **Merged as `fee7e27` via PR #22** | 5 units/scripts + guard; 8 `staging-db` + 4 `git-bundle` snapshots; drill receipt `drill-20261211T054059Z`; `docs/verification/INCREMENT-8.md`; ADR-0020 |
| 9 | Monitoring + email alerting | **Merged as `eebc7bf` via PR #24 under owner approval** | 8 signals live; 8 forced-failure + recovery transcripts; 46 guard assertions; 228 tests; `docs/verification/INCREMENT-9.md`; ADR-0021. Brevo live send and DNS authentication close at Increment 10 on the owner key |
| 10 | Phase 1 exit gate | Planned; Strix static review owed | — |
| D1 | Design phase — brand, style, design system | Planned; owner approval gate | — |

## Phase 1 — next actions

1. **Increment 9 is merged as `eebc7bf` (PR #24); no approval is outstanding.** Start Increment 10 from a fresh cold start: the Phase 1 exit gate.
2. **Brevo is an owner action** (account + API key through secure entry). On handover, the first commit of Increment 10 closes live delivery to the private destination, the DKIM/`brevo-code`/SPF records, `dkim=pass`/`spf=pass` evidence, and `DPA_EMAIL_TRANSPORT=brevo`. The step list is `docs/verification/INCREMENT-9.md` §9.
3. Deploy staging from an annotated tag so the logging middleware and the worker's transport selection are live; confirm the request log line in `docker logs drpargal-stg-api-1`.
4. Increment 10 is the Phase 1 exit gate; the Strix static review is owed there.
5. Backend increments run in the order in §Sequencing ruling; the admin dashboard waits for D1.
6. Keep production launch, public student ingress, and payment charging closed.
7. Close K1 Egyptian leg before Phase 2 acceptance; K3 physical leg before Phase 3 acceptance.
8. Owner: copy the signing key + passphrase record to two offline media before any APK signing.

## Blocked / owner actions

| Item | Owner action | Gates |
|---|---|---|
| Strix static review | Start the local LLM endpoint or authorize an alternative; stay within `--max-budget 1.00 --max-turns 8` | Phase 1 exit gate |
| K1 Egyptian-network leg | Run one presigned PUT/GET from an Egyptian connection | Phase 2 acceptance |
| K3 physical-device leg | Start the phone bridge or attach a low-end and mid-range Android device | Phase 3 acceptance |
| Two offline signing-key copies | Copy encrypted keystore + passphrase record to two offline media | Before APK signing in Phase 3 |
| Offline restic-password copy | Copy `/etc/dr-pargal/secrets/restic-password` to offline media | Disaster recovery if the host is lost |
| Brevo API key and sending domain | Create/authorize a Brevo account and hand over the API key through secure entry; confirm the sending domain (`ahmedsaleh.pro` or a subdomain) | Increment 10: live alert delivery + SPF/DKIM/DMARC |
| Projects v2 board | Optional; `gh auth refresh -s project` if wanted | Nothing |

## Known issues

- Strix static review is **blocked** on the downed local endpoint and **owed at the Phase 1 exit gate**; deterministic scans (semgrep, trivy, gitleaks, pnpm audit) are clean except one accepted semgrep MEDIUM on the 7-day release-age recommendation (24h enforced; rationale in `docs/verification/INCREMENT-2.md`).
- Entitlement reads, admin grant/revoke, and consent accept are implemented and exercised against a real database; the app-config runtime path remains unimplemented. `/health/live` remains liveness-only by design.
- Admin step-up re-authentication before a grant is Increment 6 (W22); today a grant requires an admin access token, the database role check, and the session-bound CSRF token.
- `expiresAt` is always `null` in entitlement responses; no expiry feature exists.
- Refund and chargeback are tested at the ledger level but have no HTTP surface until the payment phase.
- The reconciliation CLI is manual; no schedule exists until Increment 9.
- The non-enumeration timing test is load-sensitive by nature; its samples are now interleaved, but a heavily contended runner can still move the medians. It is an instrument, not a contract.
- The 50-concurrent HTTP test runs in-process with a 6-connection app pool; the 50-way concurrency proof is the direct SQL test on a 50-connection pool.
- `ALTER TABLE … ADD COLUMN … IDENTITY` on a populated ledger is untested; every database in Increment 5 started empty.
- The generated client `@dr-pargal/contracts/client` is not yet consumed by admin or mobile.
- `tools/contracts-gen` pins TypeScript 5.9.3 locally for the `openapi-typescript` `^5` peer; the workspace compiler remains 6.0.3.
- Runtime SQL is hand-written `postgres.js` in the service store modules; `@dr-pargal/db` is imported for the reconciliation helper (tests and operator CLI), not as a runtime ORM layer.
- The email worker retry loop and dead-letter transition are implemented with the log transport; the Brevo transport and SPF/DKIM/DMARC are Increment 7.
- No physical Android device is attached (`adb devices` empty) and the phone reverse bridge is down (`127.0.0.1:2222` absent).
- The Egyptian-network leg of K1 cannot be run from Amsterdam; it needs an Egyptian vantage.
- Android developer registration is deferred by owner ruling; the 2027 verification wave remains a known post-launch risk.
- Theme and language foundations exist, but visual tests for both themes and both languages land with the admin (Increment 6) and mobile (Phase 3) increments.
- Staging image IDs are not reproducible across rebuilds; the tag and commit are the deployment identity, and each receipt records the image IDs actually running.
- Access `options_preflight_bypass` is required for browser CORS preflights because preflights carry no Access credentials; every non-preflight request still requires Access.
- Owner interactive one-time-PIN login on staging was not exercised; only the policy shape, the deny-by-default 302, and token-authenticated smoke were verified.
- Brevo transport and SPF/DKIM/DMARC are still open; the worker uses the log transport.
- Staging boot behaviour is proven by unit stop/start, not by a full host reboot.
- Backup retention keeps one extra oldest snapshot while the 4-week / 6-month buckets fill (restic's documented "keep the oldest" safety); grouping is disabled with `--group-by ''` because every snapshot carries a per-run filename.
- Backup timers are enabled and catch-up was proven on activation; a full host reboot has not been performed (foreign workloads share the host).
- The offline restic-password copy is an owner action; the host copy is the only copy today.
- `status.json` retains the 05:36:12Z lock-collision failure as history; the alert key is `last_success_epoch` (age), not `last_failure_epoch`.
- `docker system df` holds 13.67 GB of reclaimable images and 6.32 GB of build cache; no prune was run without authorization.
- **Brevo live delivery is unverified**: no account or API key exists in the estate. The monitor records `email=absent` and keeps local alerting (journal + ledger), which is the P-C backup channel. The transport, payload, and retry path are proven against a loopback receiver.
- **SPF/DKIM/DMARC for the sending domain are unpublished**; DMARC is `p=quarantine` with Cloudflare reporting, SPF covers Cloudflare Email Routing only, and no Brevo selector exists. Close-out steps are in `docs/verification/INCREMENT-9.md` §9.
- **Staging runs `staging-2026.12.10.4`**, so the new logging middleware and the worker's Brevo selection are not live there until the next annotated-tag deploy. The host monitor is live independently.
- The tunnel signal accepts an Access `302` because no service token is provisioned; origin health rests on the loopback readiness probe.
- The monitor's queue and rejection probes read the database as the container superuser over the local socket; no dedicated monitoring credential exists (ADR-0021 records the rejected alternative).
- The outbox carries no recipient locale, so transactional email renders `DEFAULT_LOCALE`; the Arabic catalog is tested but unused until the column exists.
- The log line for an unhandled error carries the error name only; a diagnosis that needs the message must reproduce it, by design.
