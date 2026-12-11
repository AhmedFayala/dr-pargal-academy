# Increment 10 — Phase 1 Backend Exit Gate

**Date/time:** 2026-12-11 08:47–UTC / Africa/Cairo
**Model / provider:** `deepseek-ai/DeepSeek-V4.1-Flash-1017` (custom gateway)
**Host:** MyAi — Ubuntu 26.04.1 LTS, kernel 7.0.0-43-generic, 8 vCPU
**Git SHA at gate:** `dcee9506b65bd3d01f14b6033a97ed17830f181a` (`main`, docs close of Increment 9)
**Environment:** staging only (`https://staging.ahmedsaleh.pro`, behind Cloudflare Access); no production
**Change class:** C2 (gate artifact: documentation, verification, no runtime code change) + C3-adjacent staging deploy

## 0. Verdict

**The Phase 1 backend is fit to exit into the design phase, with one owner-blocked delivery item and
one unperformed security scan.** The gate is not a claim that Phase 1 is production-ready; it is a
claim that every backend obligation the owner approved is either proven, explicitly deferred with a
trigger, or blocked on a named owner action.

| Gate | Verdict | Basis |
|---|---|---|
| Suite and guards | **PASS** | 228 tests / 28 files, forced run, exit 0; five guard suites live |
| Static analysis | **PASS with 1 accepted finding** | semgrep 1 MEDIUM (accepted, trigger recorded); trivy 0/0/0; gitleaks 84 commits clean; pnpm audit 1 moderate dev-only; shellcheck clean |
| Staging deployment | **PASS** | `staging-2026.12.11.1` live; logging middleware proven; 22/22 through the tunnel; rollback tag recorded |
| Live database invariants | **PASS** | 18 tables + 1 view, 9 RLS tables, 24 policies, 4 roles, 0 superuser/BYPASSRLS, 5 migrations |
| Backups | **PASS** | last success 06:15:09Z, snapshot `06f04bb8`, drill receipt `drill-20261211T054059Z` |
| Monitoring and alerting | **PASS with 1 owner item** | 8/8 signals healthy, timers active; email delivery blocked (Brevo unprovisioned) |
| OWASP Top 10:2025 checklist | **PASS (source-derived) with declared limits** | §6 — every item has evidence or a named not-covered reason; A09 is partial by construction (no email channel) |
| Independent engineering review | **See §7** | Two independent reviewers; findings reconciled below |
| Strix static review | **NOT PERFORMED — endpoint down** | §5; deterministic substitutes recorded; dynamic scanning not authorized |
| Spec 0004 matrix | **PASS** | 80/80 rows dispositioned; 1 owner-action row named (W29) |
| Brevo live delivery + SPF/DKIM/DMARC | **OPEN — owner action** | No account, no API key, no DKIM selector, no `brevo-code` record |

## 1. Cold start

Read in order: `AGENTS.md`, `docs/STATE.md`, `docs/SESSION-HANDOFF.md`, `docs/adr/README.md`,
`docs/specs/0004-backend-requirements.md`, then `bash scripts/verify-state.sh` (PASS), then bank recall
(`project:dr-pargal-academy`, 99 facts returned).

| Fact | Observed value | How |
|---|---|---|
| Phase | Phase 1, Increment 10 (exit gate) | `AGENTS.md` §Current phase |
| `main` | `dcee9506b65bd3d01f14b6033a97ed17830f181a` (PR #25 docs close) | `git log`, `gh pr list` |
| Increment 9 merge | `eebc7bf5985928eec68ac01865f0b4043049df92` (PR #24) | `git log` |
| Deployed before this gate | `staging-2026.12.10.4` = `422b5d02…`, image `e4dd8533…` | `/srv/drpargal/staging/current`, `docker inspect` |
| Health before deploy | loopback live 200 / ready 200; edge 302 | `curl` |
| Migrations | 5 (`0000`–`0004`) | `packages/db/migrations`, live `drizzle.__drizzle_migrations` = 5 |
| Timers | 5 active: backup, gitbundle, disk-guard, monitor (2 min), reconcile (04:15 UTC) | `systemctl list-timers 'drpargal-*'` |
| Last backup | 2026-12-11T06:15:09Z, snapshot `06f04bb8`, 19 objects, 8 s | `/var/lib/dr-pargal-backup/status.json` |
| Signing fingerprint | `B0:42:FD:DD:…:DB:89:01` | `docs/STATE.md`, Phase 0 K4 |
| Storage | R2 `dpa-backup` active; free-tier usage 41.55 % at Increment 8 close | ADR-0020 receipt |

**Cold-start conflicts found and resolved (not carried forward):**

1. `docs/adr/README.md` listed ADR-0018 as "PR approval pending" and ADR-0021 as "Proposed — owner
   approval pending"; both are merged and owner-approved. Corrected in this PR.
2. `docs/STATE.md` named the monitor state path `/var/lib/drpargal-monitor`; the live path is
   `/var/lib/dr-pargal-monitor` (unit `ReadWritePaths`, installer, and running process agree).
   Corrected in this PR.
3. `docs/STATE.md` still said the reconciliation CLI had no schedule "until Increment 9" and that the
   Brevo transport was "Increment 7"; both were delivered (daily timer; Brevo transport in Increment 9).
   Corrected in this PR.

## 2. Staging deployment from a new annotated tag

**Authorisation:** the owner's Increment 10 instruction names this deploy and its purpose (run the
Increment 9 logging middleware live). **Rollback:** `staging-2026.12.10.4` (`422b5d02…`), image
`e4dd8533…`, recorded as `previous_tag` in the receipt; `infra/scripts/rollback-staging.sh` refuses a
lightweight tag and writes its own receipt.

| Step | Evidence |
|---|---|
| Tag object | `staging-2026.12.11.1` → `tag` (annotated), pushed to `origin` |
| Tag target | `dcee9506b65bd3d01f14b6033a97ed17830f181a` |
| Deploy receipt | `/srv/drpargal/staging/receipts/20261211T064914Z-staging-2026.12.11.1.json` |
| Images | api `sha256:f5e02cfe8333ab4ae68dc0bfbbac177fe3f74d2808f7a10abf2a6a5c26503689`; worker `sha256:a5543cb14a86fb363df0b16b44b84317e56ccaa48bec5db77664d8231ac5acd0` |
| Migration step | `migrations_complete applied=5` (no pending migration; `__drizzle_migrations` already existed) |
| Health at deploy | live 200 / ready 200 |
| Containers | api, worker, caddy, postgres all healthy/recreated; postgres untouched (Running) |
| Rollback path | `current` = `staging-2026.12.11.1`; previous tag recorded in the receipt; rollback unit/script unchanged since Increment 7 |

### 2.1 The Increment 9 logging middleware is live (the purpose of the deploy)

Before the deploy the api container had **0** `http_request` lines (pre-Increment-9 image). After:

```
{"ts":"2026-12-11T06:49:13.303Z","level":"info","msg":"http_request","request_id":"bea676b5-…","method":"GET","path":"/health/live","status":200,"duration_ms":0.46}
{"ts":"2026-12-11T06:49:13.318Z","level":"info","msg":"http_request","request_id":"eca80ea4-…","method":"GET","path":"/health/ready","status":200,"duration_ms":1.334}
```

Header/line identity proven with a forged-but-valid id:

```
$ curl -s -D - -o /dev/null http://127.0.0.1:18080/health/live -H 'x-request-id: gate-probe-0001'
X-Request-Id: gate-probe-0001
$ docker logs drpargal-stg-api-1 | grep gate-probe-0001
{"ts":"2026-12-11T06:49:20.151Z","level":"info","msg":"http_request","request_id":"gate-probe-0001","method":"GET","path":"/health/live","status":200,"duration_ms":0.517}
```

9 `http_request` lines were present at 06:49:20Z; the line carries no query string, no headers, and no body.

### 2.2 Health through the tunnel

The staging hostname is behind Cloudflare Access; an unauthenticated request returns `302` by design.
The project's smoke suite authenticates with a temporary Access service token
(`infra/scripts/access-smoke-token.py create` → run → `revoke`), which is the Increment 7 procedure.

| Run | Result |
|---|---|
| Unauthenticated `/health/live` | `302` → `cloudflareaccess.com` (PASS) |
| Authenticated suite, immediately after token creation | 10 passed / 12 failed — every failure an authenticated request answered `302` |
| Authenticated suite, after a 30 s settle | **22 passed / 0 failed** |
| Token revoked | 1 deleted, 0 temporary tokens remaining, policy count 1 (owner-only), `access-smoke.env` removed, edge back to `302` |

**Finding (operational, not a defect):** Cloudflare Access needs roughly 30 s to propagate a new
service-token policy to the edge; the same suite that scores 22/22 after 30 s scores 10/22 at 0 s.
Recorded in the runbook as a required settle before the smoke, and in the known issues as a
test-instrument limitation (the first run's failures are a propagation artefact, not a service fault).

## 3. Full test suite

`pnpm check` with `DPA_TEST_ADMIN_URL=postgres://dpa@127.0.0.1:55432/postgres` (dev cluster) and
`TURBO_FORCE=true`. The first run replayed the Turbo cache (15/15 cached) and is **not** accepted as
gate evidence; the forced run executed everything (`Cached: 0 cached, 15 total`).

```
pnpm_check_forced_exit=0 finished=2026-12-11T06:51:28Z
Tasks: 15 successful, 15 total; Cached: 0 cached, 15 total
```

| Package | Tests | Files |
|---|---|---|
| `@dr-pargal/api` | 67 | 8 |
| `@dr-pargal/worker` | 32 | 6 |
| `@dr-pargal/contracts` | 29 | 1 |
| `@dr-pargal/core` | 28 | 4 |
| `@dr-pargal/db` | 23 | 1 |
| `@dr-pargal/contracts-gen` | 17 | 2 |
| `@dr-pargal/config` | 12 | 1 |
| `@dr-pargal/i18n` | 9 | 1 |
| `@dr-pargal/guards` | 7 | 3 |
| `@dr-pargal/design-tokens` | 4 | 1 |
| **Total** | **228** | **28** |

Guards executed live inside the same command: `naming-guard`, `docs-check`, `staging-guard` (34
assertions), `backup-guard`, `monitor-guard` (46 assertions incl. a 14-test Python suite),
`contracts:check` (OpenAPI snapshot `defbb17c…`, client `8f26f24…`), build, dependency-cruiser
boundaries, typecheck, lint.

**Graphify:** this increment changes no code, so the graph was not rebuilt (Increment 9 extraction:
1,781 nodes / 2,973 links). One live query was run to confirm the graph still resolves the ledger
path: `graphify explain "appendEntitlement"` → `services/api/src/entitlements/store.ts L94`
(community 2). The graph resolves source locations but does not connect the call edge from the
service module to the store function (degree 1), so it is used for navigation, not as an impact proof,
for this gate.

Non-enumeration re-measured in the gate run (`services/api/src/auth/attack.test.ts`):

```json
{"suite":"timing","samples_per_case":30,"unknown_account_ms":{"median":15.6,"p95":18.4},
 "known_account_wrong_password_ms":{"median":16,"p95":27.1},"delta_median_ms":0.4,
 "delta_p95_ms":8.7,"delta_median_percent":2.5}
```

## 4. Static scans (caps recorded)

| Tool | Version | Cap | Result |
|---|---|---|---|
| gitleaks | 8.30.1 | full history, `--redact`, 300 s wall | **84 commits, no leaks**, exit 0 |
| semgrep `p/ci` | 1.182.1 | 300 s wall, `--timeout 120`, `--max-memory 2048`, excludes `node_modules graphify-out .git dist .turbo` | **1 finding, MEDIUM, accepted**: `pnpm-workspace.yaml:9` `pnpm-missing-minimum-release-age` — 1440 min (24 h) enforced vs the rule's 10 080 min recommendation; rationale in `docs/verification/INCREMENT-2.md`; unchanged, no new finding |
| trivy fs | 0.76.1 | `--timeout 10m`, HIGH/CRITICAL, prod dependency scope, excludes `node_modules .git graphify-out .turbo dist` | **0 vulnerabilities, 0 secrets, 0 misconfigurations**; two Dockerfiles clean. Dev dependencies are suppressed by Trivy's default scope — covered by `pnpm audit` below |
| pnpm audit | 12.15.0 | all deps, `--audit-level high`, 180 s | **1 moderate**: `esbuild <=0.24.2` (GHSA-67mh-4wv8-2f99) reached through `drizzle-kit@0.31.11 → @esbuild-kit/esm-loader → esbuild@0.18.20`; **devDependency only, no production path**; no high/critical |
| shellcheck | 0.11.0 | `-x`, all 20 repo shell scripts, 120 s | **clean** |

Dispositions: semgrep MEDIUM accepted with a dated rationale (release age still enforced, just not at
the rule's recommended 7 days); esbuild moderate recorded as a known dev-only advisory with the
upgrade path (drizzle-kit major) as its trigger; everything else clean.

## 5. Strix static review — not performed

| Item | Observed |
|---|---|
| Configured endpoint | `http://127.0.0.1:4100/v1` (`~/.strix/cli-config.json`, `STRIX_LLM=openai/z-ai/glm-5.3-flash`) |
| Probe | `curl -m 3 http://127.0.0.1:4100/v1/models` → HTTP `000`, curl exit `7` (connection refused); `ss -ltnp` shows no listener on 4100 |
| Action taken | **None.** The endpoint was not started; no scan was attempted; no result was invented |
| Substitution | The deterministic scanners in §4 plus the source-derived OWASP matrix in §6 and the independent review in §7 |
| Dynamic scanning | **Not run.** Strix dynamic requires per-target owner authorisation; none was given in this instruction |

This is a recorded **gap**, not a pass: an LLM-driven adversarial review of the source has not been
performed. The compensating evidence is deterministic (five scanners + 228 tests + the denial matrix)
and human-directed (two independent reviewers), and it is strictly weaker than an exploit-validated
scan. It must be closed before any production launch, and before the payment phase opens.

## 6. OWASP Top 10:2025 checklist

Edition: **OWASP Top 10:2025** (per the `owasp-top-10-testing` skill). Method: source-derived (code,
tests, live probes, scanner output). **No item is claimed as exploit-validated**, because no dynamic
scan ran (§5). "Not covered" names why, rather than marking a pass.

| # | Category | Disposition | Evidence | Not covered / why |
|---|---|---|---|---|
| A01 | Broken Access Control (incl. SSRF) | **Covered (source + tests)** | Entitlement reads are subject-scoped and RLS-enforced (`entitlements/service.ts`, `store.ts`); 24 policies on 9 tables; denial matrix in `packages/db/src/database.test.ts`; admin grant requires role check + `app.append_entitlement`; SSRF surface: no user-controlled URL is fetched — outbound calls are two fixed endpoints (`api.pwnedpasswords.com/range`, `api.brevo.com/v3/smtp/email`) | Not exploit-validated with two live accounts (no dynamic scan). Access-control behaviour on staging is only exercised by the authenticated smoke, which uses one principal |
| A02 | Security Misconfiguration | **Covered (source + live)** | Security headers set twice (API `app.ts`, Caddyfile) and observed through the tunnel (nosniff, DENY, no-referrer, HSTS, CSP); exact-origin CORS with preflight only for allowed origins; `admin off`, `auto_https off`, `-Server`; containers `read_only`, `cap_drop: ALL`, `no-new-privileges`; single loopback port; no debug endpoints; error envelope carries no internals | Cloudflare zone settings (TLS mode, HSTS at edge) are provider-side and were not audited in this increment |
| A03 | Software Supply Chain Failures | **Partially covered** | `pnpm-lock.yaml` committed; images and base images digest-pinned (staging-guard asserts 5); Dependabot + CodeQL + secret scanning on a public repo; SBOM (CycloneDX, 330 components) per CI run; gitleaks 84 commits clean; trivy 0; pnpm audit 1 moderate dev-only | Build-provenance attestation and registry signing are out of Phase 1 scope (no CI signing, no SLSA); GitHub Free limits some supply-chain controls. Provider compromise is not detectable from here |
| A04 | Cryptographic Failures | **Partially covered** | TLS terminates at Cloudflare; Argon2id 19,456 KiB/t=2/p=1; refresh/reset/verification material SHA-256 at rest; EdDSA access tokens; refresh tokens opaque and rotating; restic backups encrypted; secrets 0600 outside the repo; two-sided log redaction | At-rest encryption of the Postgres volume and R2 objects beyond restic's own encryption was not audited; key-management procedures live off-host and were not inspected |
| A05 | Injection | **Covered (source)** | All runtime SQL is parameterised `postgres.js` tagged templates; `sql.unsafe` appears only in test support (database name built from a fixture), `explain.ts` (fixed query text) and `reconcile.ts` (fixed check list); zod validation at the contract boundary; per-operation body limits 4/8/16 KiB; no `eval`, no `child_process` in services | No fuzzing or dynamic injection attempt was run (§5) |
| A06 | Insecure Design | **Partially covered** | ADR set records rejected alternatives; non-enumeration by construction; append-only ledger with a DB-level trigger; rate limits and lockout escalation; Phase 1 closes production launch, public ingress, and charging; money rules recorded (integer minor units, server-computed amounts) before any payment code | Business-logic abuse of the entitlement flow (e.g. grant/revoke sequencing) has tests at the ledger level but no adversarial runtime exercise; no threat model was re-derived this increment |
| A07 | Authentication Failures | **Covered (tests)** | 12-row attack suite: 100 logins blocked at attempt 6, 100 reset guesses blocked at 21, refresh replay and cross-device refresh revoke the family, tampered/`alg:none`/expired tokens rejected, revoked session rejected; timing Δ0.4 ms median; Argon2id worker pool with 250 ms bounded wait; breached-password check with circuit breaker (disabled on staging by config) | Not exploit-validated against the live edge; TOTP enrolment/enforcement is Increment 6 (no admin surface yet) |
| A08 | Software or Data Integrity Failures | **Partially covered** | Contract artifacts pinned by SHA-256 in tests; SBOM digest archived; backup dump SHA-256 recorded per run and verified in the restore drill; append-only ledger blocks UPDATE/DELETE (`23001`); outbox dedupe key; no APK or auto-update path exists in Phase 1 | CI/CD trust boundary (who can push, protected branches, ruleset bypass) was not audited this increment; no code signing in CI by design (signing is offline, Phase 3) |
| A09 | Security Logging & Alerting Failures | **Partially covered — the one real gap** | JSON line per request with request id (`logging.ts`); redaction of keys and value shapes (`packages/core/src/log.ts`); 8-signal monitor with 3-strike alerting and 6-hour re-notify; daily reconciliation raising an alert on mismatch; local journal + ledger are the backup channel | **Email delivery is unprovisioned** (Brevo): the alert transport is implemented and loopback-proven but cannot reach the owner. Until the key is handed over, alerting is local-only. Monitor reads the DB as the container superuser (rejected alternative recorded in ADR-0021) |
| A10 | Mishandling of Exceptional Conditions | **Covered (source + tests)** | `onError` returns a fixed `INTERNAL_ERROR` envelope and logs the error **name only**; readiness catches and answers 503; body-limit violations return `400 VALIDATION_ERROR`; external calls carry timeouts and a circuit breaker; graceful shutdown drains the server (`shutdown.ts`, tests) | Exception paths that require infrastructure failure (DB death mid-transaction, disk full during pg_dump) are covered by runbooks and the Increment 8 drill, not by a fault-injection test |

### 6.1 OWASP API Security Top 10 (2023) cross-reference

| # | Item | Disposition | Evidence |
|---|---|---|---|
| API1 | BOLA | Covered | Per-object subject check + RLS on every entitlement read; denial matrix |
| API2 | Broken Authentication | Covered | §A07 attack suite; EdDSA + rotating device-bound refresh |
| API3 | Broken Object Property Level Authorization | Covered | Strict zod object schemas reject unknown keys (`birthDate` → 400); responses are shaped by explicit mappers, no mass assignment |
| API4 | Unrestricted Resource Consumption | Covered | Body limits, GCRA limits per account/client/IP, 1–100 pagination, Argon2 worker pool, container caps |
| API5 | Broken Function Level Authorization | Covered | Admin routes check the DB role per request; `append_entitlement` re-checks inside the function (the app check and the DB check are independent) |
| API6 | Unrestricted Access to Sensitive Business Flows | Covered | register/resend/reset limits per account and IP; no payment or enrolment flow exists in Phase 1 |
| API7 | SSRF | Not applicable to current surface | No user-supplied URL is fetched; the two outbound endpoints are constants |
| API8 | Security Misconfiguration | Covered | §A02 |
| API9 | Improper Inventory Management | Covered | One versioned contract (`/v1`), one hostname, no legacy or shadow endpoints; OpenAPI snapshot pinned |
| API10 | Unsafe Consumption of APIs | Covered | Breach API: prefix-only request, timeout 1.5 s, circuit breaker, fail-open with alert; Brevo: fixed endpoint, 10 s timeout, bounded retries, response not trusted beyond status |

## 7. Independent engineering review

Two independent reviewers ran against the pinned commit `dcee9506b65bd3d01f14b6033a97ed17830f181a`,
read-only, each in its own session with no access to this conversation, and each wrote a report
outside the repository.

| Reviewer | Scope | Route | Report |
|---|---|---|---|
| R1 | Security and data integrity: auth, sessions, RLS/roles, ledger, outbox/email, injection, secrets | `tier1-flash-1017` — **re-dispatched**: the first route (`tier1-mimo-v26-pro`) refused at dispatch with HTTP 402 (billing), so its report does not exist and no result was inherited from it | `/root/.hermes/cache/scratch/gate-review/security.md` |
| R2 | Operations and architecture: deploy/rollback, backup/restore, monitoring, observability, doc-vs-code coherence, known-issue accuracy | `tier1-glm-53-flash` | `/root/.hermes/cache/scratch/gate-review/ops.md` |

**Reconciliation.** _Pending the reviewers' results; every material finding is re-verified against the
pinned source before it enters this table. A finding is listed as confirmed only when the cited
file:line shows the claimed behaviour._

## 8. Spec 0004 disposition

`docs/specs/0004-backend-requirements.md` is reconciled: every row now carries exactly one
disposition and a named increment, gate, or trigger.

| Matrix | Rows | Implemented | Split (remaining Scheduled) | Scheduled | Deferred | Rejected | Owner action | Not applicable |
|---|---|---|---|---|---|---|---|---|
| Requirements | 18 | 12 | 1 (row 14) | 0 | 3 | 2 | 0 | 0 |
| Brief v2 | 26 | 24 | 0 | 1 | 0 | 0 | 0 | 1 |
| Brief v3 | 36 | 29 | 1 (W19) | 4 | 1 | 0 | 1 (W29) | 0 |
| **Total** | **80** | **65** | **2** | **5** | **4** | **2** | **1** | **1** |

Nothing is silently open: the Owner-action row names the missing credential and the procedure that
closes it; every Scheduled and split row names its increment.

## 9. Known issues reconciliation

`docs/STATE.md` §Known issues was rewritten as a numbered register with counts. Changes at this gate:

| Change | Items |
|---|---|
| **Closed** (delivered, stale) | reconciliation CLI unscheduled; Brevo transport "Increment 7"; staging not running the logging middleware; ADR-0018/0021 "approval pending" |
| **Corrected** (wrong fact) | monitor state path |
| **Added** | Cloudflare Access ~30 s policy propagation before the smoke; `esbuild` moderate dev-only advisory; live DB has 18 tables + 1 view (backup counts 19 objects) |
| **Carried open** | Brevo live delivery and DNS authentication (owner); Strix static review (endpoint); offline restic-password and signing-key copies (owner); K1 Egyptian leg; K3 physical leg; TOTP/admin surface (Increment 6); tunnel probe accepts `302`; monitor DB superuser; outbox locale; unhandled-error line carries the name only; image IDs not reproducible |

Counts after reconciliation: **33 entries — 8 owner actions, 6 open engineering, 3 scheduled, 16
accepted (design or instrument limit)**. No unowned engineering defect at blocking severity is open
from this gate, subject to §7. The four delivery-critical owner items are Brevo live delivery (KI-02),
SPF/DKIM/DMARC (KI-03), the offline restic-password copy (KI-07), and the two offline signing-key
copies (KI-08); Strix remains KI-01.

## 10. What the backend proves

1. **Identity and access are correct by construction and by test.** Authentication, session rotation,
   reuse detection, non-enumeration with measured timing, and per-object authorization are implemented
   and exercised against a real PostgreSQL with RLS as a second layer.
2. **The ledger is append-only at the database**, not just in application code: the trigger refuses
   UPDATE/DELETE for the owner role, and the only cross-subject write path is a narrow function with
   grants audited live.
3. **The stack runs.** Five services on one host, loopback-only origin, Access-gated ingress, no public
   port; deployed from an annotated tag with a receipt, a previous-tag rollback, and 22/22 smoke
   through the tunnel.
4. **Data survives.** Encrypted off-host backups every 6 hours with a recorded dump digest, plus a
   completed restore drill that compared 19/19 objects, 24/24 policies, and secrets.
5. **It is observable.** Structured request logs with a single request identity, eight monitored
   signals with three-strike alerting, daily reconciliation, disk guard, and a local alert ledger.

## 11. What the backend does not prove

1. **No adversarial runtime test.** Strix static and dynamic scans did not run; the OWASP matrix is
   source-derived. A determined attacker's view of the live edge is unproven.
2. **No live email.** Brevo is unprovisioned; no message has left the host, and SPF/DKIM/DMARC for the
   sending domain are unpublished. Alerting currently reaches the journal and the local ledger only.
3. **No admin surface.** TOTP enrolment/enforcement, `__Host-` cookie, CSRF, and step-up are Increment 6,
   after D1. The admin API paths exist in the contract but have no UI.
4. **No physical device, no Egyptian network.** K1's Egyptian leg and K3's physical-device leg remain
   blocked; they gate Phase 2 and Phase 3 acceptance, not this backend exit.
5. **No production readiness claim.** Single host, single Postgres, no HA, no load test beyond the
   50-concurrency ledger proof, and staging boot is proven by unit restart, not a host reboot.
6. **No payment path.** Charging, refunds over HTTP, and provider webhooks are closed surfaces.

## 12. Entry conditions for the design phase (D1)

D1 may begin when the owner accepts this gate. D1 is design only:

1. **Scope:** brand, style, design system — no backend change, no runtime deploy.
2. **Inputs the backend hands over:** the frozen contract (`openapi.v1.json`, 20 paths / 36 schemas,
   snapshot `defbb17c…`), the error envelope and `messageKey` catalogue (ar/en), the design-token
   package (light/dark), the i18n catalogs, and the admin-surface contract (`admin-auth.ts`,
   `auth.ts` consent/profile shapes).
3. **Constraints D1 must not break:** every user-facing string through i18n; no hard-coded colors;
   RTL/LTR by construction; light and dark from the foundation; Arabic-first with English toggle.
4. **What D1 must decide before Increment 6 starts:** visual language, component inventory, the admin
   information architecture, and the entry screens that consume the existing auth contract.
5. **Out of scope for D1:** any change to `packages/contracts` semantics; the payment phase; production
   ingress.

The backend is otherwise closed: no further backend increment is planned before D1.

## 13. Owner actions

| Action | Blocks | Procedure |
|---|---|---|
| Brevo account + API key (secure entry) and sending-domain confirmation | Live alert delivery, `dkim=pass`/`spf=pass` evidence, `DPA_EMAIL_TRANSPORT=brevo` | `docs/verification/INCREMENT-9.md` §9 |
| Two offline signing-key copies | APK signing in Phase 3 | Copy encrypted keystore + passphrase record |
| Offline restic-password copy | Disaster recovery if the host is lost | Copy `/etc/dr-pargal/secrets/restic-password` |
| K1 Egyptian-network leg | Phase 2 acceptance | One presigned PUT/GET from an Egyptian connection |
| K3 physical-device leg | Phase 3 acceptance | Start the phone bridge or attach two devices |
| Strix endpoint (or an authorised alternative) | The unperformed static review | Start the local endpoint; stay within `--max-budget 1.00 --max-turns 8` |

## 14. Evidence commands

```bash
# cold start
bash scripts/verify-state.sh
systemctl list-timers 'drpargal-*' --all
docker ps --filter name=drpargal-stg

# deploy
git tag -a staging-2026.12.11.1 -m '…' dcee9506b65bd3d01f14b6033a97ed17830f181a
DPA_DEPLOY_PREVIOUS=staging-2026.12.10.4 bash infra/scripts/deploy-staging.sh staging-2026.12.11.1
docker logs drpargal-stg-api-1 2>&1 | grep http_request
curl -s -D - -o /dev/null http://127.0.0.1:18080/health/live -H 'x-request-id: gate-probe-0001'
python3 infra/scripts/access-smoke-token.py create; sleep 30; bash infra/scripts/smoke-staging.sh; python3 infra/scripts/access-smoke-token.py revoke

# suite (forced, DB leg)
DPA_TEST_ADMIN_URL=postgres://dpa@127.0.0.1:55432/postgres TURBO_FORCE=true pnpm check

# scans
gitleaks detect --source . --redact --no-banner
semgrep scan --config p/ci --timeout 120 --max-memory 2048 --metrics off --json -o semgrep.json .
trivy fs --scanners vuln,secret,misconfig --severity HIGH,CRITICAL --timeout 10m --format table -o trivy.txt .
pnpm audit --json
shellcheck -x $(find scripts infra -name '*.sh')

# live database
docker exec drpargal-stg-postgres-1 psql -U dpa -d dpa_stg -tAc \
  "select count(*) from pg_policies where schemaname='public'"
```

## 15. Not verified

- Strix static review (endpoint down) and any dynamic scan (not authorised).
- Brevo live delivery; SPF/DKIM/DMARC records for a Brevo sending domain.
- Owner interactive Access login on staging (only policy shape and service-token path).
- Host reboot behaviour of the staging stack and the timers (foreign workloads share the host).
- Physical Android device, Egyptian network vantage.
- Admin UI, TOTP enrolment, CSRF, step-up (Increment 6).
- Payment charging, refunds over HTTP, provider webhooks (closed surfaces).
- Cloudflare zone-level settings and R2 object-level encryption beyond restic's own.
