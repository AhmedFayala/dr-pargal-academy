# Increment 10 — Phase 1 Backend Exit Gate

**Date/time:** 2026-12-11 08:47–UTC / Africa/Cairo
**Model / provider:** `deepseek-ai/DeepSeek-V4.1-Flash-1017` (custom gateway)
**Host:** MyAi — Ubuntu 26.04.1 LTS, kernel 7.0.0-43-generic, 8 vCPU
**Git SHA at gate:** `dcee9506b65bd3d01f14b6033a97ed17830f181a` (`main`, docs close of Increment 9)
**Environment:** staging only (`https://staging.ahmedsaleh.pro`, behind Cloudflare Access); no production
**Change class:** C2 (gate artifact: documentation, verification, no runtime code change) + C3-adjacent staging deploy

## 0. Verdict

**Gate result: CONDITIONAL. The backend's functional exit evidence is complete and staging-proven,
but security acceptance is withheld.** The independent security review found four MEDIUM defects that
contradict accepted ADRs — a live password-reset credential persisted in plaintext in the outbox
(KI-46), authenticated-API rate limits declared and never wired (KI-47), a non-atomic reset
confirmation (KI-48), and refresh rotation that is not compare-and-swap so concurrent rotation evades
reuse detection (KI-49). None is an authentication bypass, a cross-subject read, a ledger mutation, or
a committed secret.

Under the owner's ruling that the backend finishes **completely** before design work (§Sequencing
ruling), D1 should not open until those four are closed in a bounded hardening increment (**Increment
11**) or the owner waives them in writing. This report does not treat a found defect as a passed
control, and it does not inflate "no CRITICAL" into "secure".

| Gate | Verdict | Basis |
|---|---|---|
| Suite and guards | **PASS** | 228 tests / 28 files, forced run, exit 0; five guard suites live |
| Static analysis | **PASS with 1 accepted finding** | semgrep 1 MEDIUM (accepted, trigger recorded); trivy 0/0/0; gitleaks 84 commits clean; pnpm audit 1 moderate dev-only; shellcheck clean |
| Staging deployment | **PASS with findings** | `staging-2026.12.11.1` live; logging middleware proven; 22/22 through the tunnel; rollback tag recorded. Rollback is a source rebuild, not an artifact rollback (KI-37) |
| Live database invariants | **PASS** | 18 tables + 1 view, 9 RLS tables, 24 policies, 4 roles, 0 superuser/BYPASSRLS, 5 migrations |
| Backups | **PASS with findings** | last success 06:15:09Z, snapshot `06f04bb8`, drill receipt `drill-20261211T054059Z`; the monthly drill is unscheduled and the git-bundle leg is silent on failure (KI-35, KI-38) |
| Monitoring and alerting | **PASS with findings** | 8/8 signals healthy, timers active; email delivery blocked (Brevo unprovisioned); rejection counter semantics and mail retry are open (KI-34, KI-39) |
| OWASP Top 10:2025 checklist | **Source-derived PASS with declared limits** | §6 — every item has evidence or a named not-covered reason; A09 is partial by construction (no email channel) |
| Independent engineering review — security | **PASS-WITH-FINDINGS; security acceptance NOT GRANTED** | 4 MEDIUM, 7 LOW, 2 INFO (13 findings); no bypass, no cross-subject read, no ledger mutation, no committed secret (§7.2) |
| Independent engineering review — operations | **PASS-WITH-FINDINGS** | 2 HIGH, 6 MEDIUM, 6 LOW, 3 INFO (17 findings); all in failure-mode behaviour, not the happy path (§7.1) |
| Strix static review | **NOT PERFORMED — endpoint down** | §5; deterministic substitutes recorded; dynamic scanning not authorized |
| Spec 0004 matrix | **PASS** | 80/80 rows dispositioned; 1 owner-action row named (W29); 2 rows downgraded by the security review |
| Brevo live delivery + SPF/DKIM/DMARC | **OPEN — owner action** | No account, no API key, no DKIM selector, no `brevo-code` record |

**Recommended decision:** authorize Increment 11 (security hardening: KI-46, KI-47, KI-48, KI-49, and
the cheap LOWs KI-50/51/55/56/58) before D1. Estimated scope: one auth/store transaction refactor, one
outbox-parameter sealing change with a migration, one router middleware, and tests for each — plus the
gate re-run. If the owner instead waives them, that waiver belongs in the D1 decision record.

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

**Tooling note (failure preserved):** in the first batch, the trivy invocation passed the output path
positionally (`--format table "$OUT/trivy.json" .`), which trivy rejects as "multiple targets cannot be
specified" (exit 1, no scan). It was re-run with `-o` and the table above is the corrected run. The
batch wrapper recorded the non-zero exit and continued, so its own exit 0 (from shellcheck, the last
command) is **not** evidence of a clean batch — the per-tool exit codes are, and only the corrected
trivy run produced the 0/0/0 result.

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
| A04 | Cryptographic Failures | **Partially covered, one confirmed defect** | TLS terminates at Cloudflare; Argon2id 19,456 KiB/t=2/p=1; refresh/reset/verification material SHA-256 in `auth_tokens`; EdDSA access tokens; refresh tokens opaque and rotating; restic backups encrypted; secrets 0600 outside the repo; two-sided log redaction | **The reset token and verification code also persist in plaintext in `email_outbox.params` (KI-46)**; at-rest encryption of the Postgres volume and R2 objects beyond restic's own encryption was not audited; key-management procedures live off-host and were not inspected |
| A05 | Injection | **Covered (source)** | All runtime SQL is parameterised `postgres.js` tagged templates; `sql.unsafe` appears only in test support (database name built from a fixture), `explain.ts` (fixed query text) and `reconcile.ts` (fixed check list); zod validation at the contract boundary; per-operation body limits 4/8/16 KiB; no `eval`, no `child_process` in services | No fuzzing or dynamic injection attempt was run (§5) |
| A06 | Insecure Design | **Partially covered** | ADR set records rejected alternatives; non-enumeration by construction; append-only ledger with a DB-level trigger; rate limits on auth endpoints; Phase 1 closes production launch, public ingress, and charging; money rules recorded (integer minor units, server-computed amounts) before any payment code | Business-logic abuse of the entitlement flow (e.g. grant/revoke sequencing) has tests at the ledger level but no adversarial runtime exercise; the design's lockout-escalation intent is not realised in code (KI-51); no threat model was re-derived this increment |
| A07 | Authentication Failures | **Covered with two recorded defects** | 12-row attack suite: 100 logins blocked at attempt 6, 100 reset guesses blocked at 21, refresh replay and cross-device refresh revoke the family, tampered/`alg:none`/expired tokens rejected, revoked session rejected; timing Δ0.4 ms median; Argon2id worker pool with 250 ms bounded wait; breached-password check with circuit breaker (disabled on staging by config) | Not exploit-validated against the live edge; **reuse detection is not race-safe (KI-49)** and **the lockout escalation branch is unreachable (KI-51)**; TOTP enrolment/enforcement is Increment 6 (no admin surface yet) |
| A08 | Software or Data Integrity Failures | **Partially covered** | Contract artifacts pinned by SHA-256 in tests; SBOM digest archived; backup dump SHA-256 recorded per run and verified in the restore drill; append-only ledger blocks UPDATE/DELETE (`23001`); outbox dedupe key; no APK or auto-update path exists in Phase 1 | CI/CD trust boundary (who can push, protected branches, ruleset bypass) was not audited this increment; no code signing in CI by design (signing is offline, Phase 3) |
| A09 | Security Logging & Alerting Failures | **Partially covered — the one real gap** | JSON line per request with request id (`logging.ts`); redaction of keys and value shapes (`packages/core/src/log.ts`); 8-signal monitor with 3-strike alerting and 6-hour re-notify; daily reconciliation raising an alert on mismatch; local journal + ledger are the backup channel | **Email delivery is unprovisioned** (Brevo): the alert transport is implemented and loopback-proven but cannot reach the owner. Until the key is handed over, alerting is local-only. Monitor reads the DB as the container superuser (rejected alternative recorded in ADR-0021) |
| A10 | Mishandling of Exceptional Conditions | **Covered (source + tests)** | `onError` returns a fixed `INTERNAL_ERROR` envelope and logs the error **name only**; readiness catches and answers 503; body-limit violations return `400 VALIDATION_ERROR`; external calls carry timeouts and a circuit breaker; graceful shutdown drains the server (`shutdown.ts`, tests) | Exception paths that require infrastructure failure (DB death mid-transaction, disk full during pg_dump) are covered by runbooks and the Increment 8 drill, not by a fault-injection test |

### 6.1 OWASP API Security Top 10 (2023) cross-reference

| # | Item | Disposition | Evidence |
|---|---|---|---|
| API1 | BOLA | Covered | Per-object subject check + RLS on every entitlement read; denial matrix |
| API2 | Broken Authentication | Covered | §A07 attack suite; EdDSA + rotating device-bound refresh |
| API3 | Broken Object Property Level Authorization | Covered | Strict zod object schemas reject unknown keys (`birthDate` → 400); responses are shaped by explicit mappers, no mass assignment |
| API4 | Unrestricted Resource Consumption | **Partially covered** | Body limits, GCRA limits on auth endpoints, 1–100 pagination, Argon2 worker pool, container caps; **the authenticated-API limits are declared and not wired (KI-47)** |
| API5 | Broken Function Level Authorization | Covered | Admin routes check the DB role per request; `append_entitlement` re-checks inside the function (the app check and the DB check are independent) |
| API6 | Unrestricted Access to Sensitive Business Flows | Covered | register/resend/reset limits per account and IP; no payment or enrolment flow exists in Phase 1 |
| API7 | SSRF | Not applicable to current surface | No user-supplied URL is fetched; the two outbound endpoints are constants |
| API8 | Security Misconfiguration | Covered | §A02 |
| API9 | Improper Inventory Management | Covered | One versioned contract (`/v1`), one hostname, no legacy or shadow endpoints; OpenAPI snapshot pinned |
| API10 | Unsafe Consumption of APIs | Covered | Breach API: prefix-only request, timeout 1.5 s, circuit breaker, fail-open with alert; Brevo: fixed endpoint, 10 s timeout, bounded retries, response not trusted beyond status |

## 7. Independent engineering review

Two independent reviewers ran against the pinned commit `dcee9506b65bd3d01f14b6033a97ed17830f181a`,
read-only, each in its own session with no access to this conversation, and each wrote a report
outside the repository. Neither reviewer saw the other's report or this session's evidence.

| Reviewer | Scope | Route | Report |
|---|---|---|---|
| R1 | Security and data integrity: auth, sessions, RLS/roles, ledger, outbox/email, injection, secrets | `tier1-flash-1017` — **re-dispatched**: the first route (`tier1-mimo-v26-pro`) refused at dispatch with HTTP 402 (billing), so its report does not exist and no result was inherited from it | `/root/.hermes/cache/scratch/gate-review/security.md` |
| R2 | Operations and architecture: deploy/rollback, backup/restore, monitoring, observability, doc-vs-code coherence, known-issue accuracy | `tier1-glm-53-flash` | `/root/.hermes/cache/scratch/gate-review/ops.md` |

**Reconciliation rule applied:** every material finding was re-checked against the pinned source by
the gate author before entering this table. A finding is "confirmed" only where the cited file:line
shows the claimed behaviour; "confirmed (partial)" means the mechanism is real but the impact was not
executed.

### 7.1 R2 — operations and architecture: PASS-WITH-FINDINGS

No CRITICAL findings. **Two HIGH** (OPS-01, OPS-02), both in the "what happens when it breaks" space
rather than the happy path. The reviewer's opening prose counted three; its own findings table grades
OPS-03 MEDIUM, and the table is authoritative here (17 findings: 2 HIGH, 6 MEDIUM, 6 LOW, 3 INFO).
The reviewer correctly read `dcee950` as the pre-deploy state (staging was still on
`staging-2026.12.10.4` at that commit), so its observability finding "staging still runs the
pre-Increment-9 image" is true of the pinned baseline and closed by §2 of this report.

| ID | Sev | Finding | Gate verification | Disposition |
|---|---|---|---|---|
| OPS-01 | HIGH | Monitor alert mail has no retry/dead-letter, and `last_alert_at` is stamped even when the send fails, so a transient send failure at the third strike is retried only at the 6-hour re-notify; no external uptime check exists for host-down (ADR-0009 says "not yet wired") | **Confirmed** — `health_monitor.py:489-506` stamps `last_alert_at` after `send_email` regardless of result; no retry structure in the file; ADR-0009:16 text matches | Recorded KI-39 + KI-02 (Brevo). Pre-production item; not blocking a closed staging surface |
| OPS-02 | HIGH | Rollback is a **source rebuild** (`rollback-staging.sh` delegates to `deploy-staging.sh`, which fetches, builds, and re-migrates), not an artifact rollback; no schema-drift check; degraded-network rollback untested | **Confirmed** — `rollback-staging.sh:23-24`; `deploy-staging.sh:40-53,88-92` | Recorded KI-37. ADR-0019's "tag move" wording overstates the mechanism; noted for the ADR's next amendment, not rewritten here |
| OPS-03 | HIGH | `auth_rejections` counts **limiter rows**, not distinct subjects: one actor is charged in several scopes, inflating the count ~3–6× against a threshold of 30 — over-alerting (fail-closed), and contradicting ADR-0021 item 6 | **Confirmed** — `health_monitor.py:210-221` runs `select count(*) from rate_limit_buckets …`; PK `(scope, subject_hash)` (`0003_curious_sumo.sql:51-59`); detail key says `subjects_with_rejections` | Recorded KI-34. One-line SQL fix (`count(distinct subject_hash)`) plus a test; queued for the next code increment |
| OPS-04 | MEDIUM | `git-bundle.sh` records only success keys; a permanently broken git-bundle leg is silent, and no signal covers bundle age (only DB `backup_age`) | **Confirmed** — `git-bundle.sh:105-106` writes only `last_git_bundle_*`; no failure record; 8 signals in `health_monitor.py:34-43` | Recorded KI-38 |
| OPS-05 | MEDIUM | ADR-0009 mandates a **monthly** restore drill; no `drpargal-restore-drill.timer` exists and the omission was in no known-issue list | **Confirmed** — `infra/systemd/` has no drill unit; `infra/systemd/README.md:11` says "script only, run manually" | Recorded KI-35. An unmet ADR obligation; must close before production |
| OPS-06 | MEDIUM | A failed deploy leaves the new stack running; health `curl` has no `--max-time`, so a hung Caddy can wedge the deploy | **Confirmed** — `deploy-staging.sh:94-112` exits 1 without cleanup; line 97 `curl -sS` has no timeout | Recorded KI-40 |
| OPS-07 | MEDIUM | ADR-0018/0021 statuses contradict the merge record | **Confirmed at `dcee950`; fixed in this PR** — both ADRs now read "Accepted — merged as …" and the index agrees | Closed |
| OPS-08 | MEDIUM | `/health/startup` (ADR-0009) is unimplemented and unacknowledged; spec 0004's status column was stale | **Confirmed** — no `health/startup` in `app.ts` or the contract; spec rows 16/17/W29 were stale | Spec 0004 reconciled in this PR; the missing endpoint recorded as KI-36 |
| OPS-09 | LOW | `send_email` → `read_env_file` catches only `FileNotFoundError`, so a permission error on `alert.env` aborts the run before `save_state()` and resets strike counters; `DPA_MONITOR_SYSLOG` is dead because `syslog` is not in `DEFAULTS` | **Confirmed** — `config.get("syslog", 1)` at line 371 with no `"syslog"` key in `DEFAULTS` | Recorded KI-41 |
| OPS-10 | LOW | `status.json` is rewritten non-atomically; `backup-age.sh` dies with a traceback on a corrupt file | **Confirmed** — `backup-staging.sh:98,134,193` use `open(path,"w")` | Recorded KI-43 |
| OPS-11 | LOW | Logger spreads caller fields after the header, so a field named `ts`/`level`/`msg` overwrites the line header; monitor `state.tmp` is written before `chmod 600` | **Confirmed** — `packages/core/src/log.ts:141`; `health_monitor.py:409-412` | Log-line precedence recorded KI-41; state-tmp mode is not a secret path (URLs/statuses only) |
| OPS-12 | INFO | `--raise-signal` bypasses the three-strike machine and has no recovery notice | **Confirmed** — `health_monitor.py:536-557` | Recorded as a doc nuance in KI-32's family; no action needed for Phase 1 |
| OPS-13 | INFO | Worker has no healthcheck/heartbeat; `queue_age` only detects a wedge when mail is pending | **Confirmed** — `compose.stg.yml:102-131` has no worker healthcheck | Recorded KI-42 |
| OPS-14 | LOW | `git fetch --tags --force` deploys whatever a tag currently points at; no tag protection or expected-SHA check | **Confirmed** — `deploy-staging.sh:40-50` | Recorded inside KI-37 |
| OPS-15 | LOW | Known issues contradicted themselves (Brevo "Increment 7"; structured logs framed as live) | **Confirmed at `dcee950`; fixed in this PR** — the register is rewritten with decidable counts | Closed |
| OPS-16 | LOW | `pg_dump` is database-scoped; cluster roles are not in the dump and the host-rebuild order is undocumented and unexercised | **Confirmed** by design — `backup-staging.sh:103` dumps `dpa_stg`; roles come from `bootstrap.sql`/`apply-staging-roles.py` | Recorded KI-45 |
| OPS-17 | INFO | Guards are grep assertions on source text (presence, not behaviour) | **Confirmed** — `monitor-guard.sh` greps literal strings; the Python unit suite is the behavioural leg | Accepted (KI-44) |

**What R2 checked and found clean** (recorded so a future session does not re-open them): monitor
false-healthy via Access redirect (fixed and pinned by a test), monitor violation of the re-notify
cadence, secret leakage in logs, request-ID loss, `pg_dump` partial-file handling, restic concurrency
(`flock`), compose hardening against ADR-0003, and the container-bind exception guard.

### 7.2 R1 — security and data integrity: PASS-WITH-FINDINGS, acceptance withheld

**13 findings: 4 MEDIUM (F1, F2, F4, F5), 7 LOW (F3, F6–F11), 2 INFO (F12, F14).** The reviewer's
summary line says "six LOW"; its own finding list contains seven, and the enumeration is authoritative
here. No authentication bypass, no cross-subject read, no ledger mutation path, and no committed
secret was found. The authorization model — EdDSA with a pinned `alg`, `kid`-keyed JWKS with rotation overlap, a
boot-generated dummy hash, SHA-256 token storage in `auth_tokens`, GCRA in one atomic statement,
narrow `SECURITY DEFINER` seams, and an append-only ledger enforced by grant **and** trigger — is
implemented as the ADRs describe. The weaknesses are in transaction boundaries and at-rest handling.

The reviewer recorded a provenance caveat: the working tree carried this PR's documentation edits, but
`git diff --name-only` confirmed no file under `services/`, `packages/`, or `infra/` differed from
`dcee950`, so every citation is the pinned commit.

| ID | Sev | Finding | Gate verification | Disposition |
|---|---|---|---|---|
| F1 | MEDIUM | The **plaintext password-reset token and 6-digit verification code persist in `email_outbox.params`**; `auth_tokens` holds the hash but the delivery row holds the live credential, ADR-0013 §6 says "stored only as a SHA-256 hash", sent rows are never purged, and backups carry the corpus | **Confirmed** — `service.ts:589-603` enqueues `params: { token }`; `store.ts:392-408` stores it verbatim; the worker sweep (`outbox.ts:133-155`) deletes only limiter/idempotency state; ADR-0013 §6 text matches | **KI-46 (MEDIUM, open)** — blocks production; fix in Increment 11 |
| F2 | MEDIUM | **Authenticated API rate limits are declared and never applied**: `LIMITS.apiUser`, `LIMITS.apiIp`, and `globalApiBucket` have no call site, so one verified account can loop `GET /v1/entitlements` | **Confirmed** — grep finds only the definition in `limiter.ts:140`; no use in `entitlements/routes.ts`; spec 0004 row 6 and ADR-0017 §12 claimed the limits | **KI-47 (MEDIUM, open)**; spec 0004 row 6 and W4 downgraded in this PR |
| F4 | MEDIUM | **Reset confirmation is a chain of independent transactions** and `consumeToken` updates without `consumed_at is null` and discards the rowcount: double-spend or partial failure (sessions survive a reset the user believes failed) | **Confirmed** — `service.ts:606-642`; `store.ts:217-224` unconditional `update … where id = $1`, returns `void` | **KI-48 (MEDIUM, open)** |
| F5 | MEDIUM | **Refresh rotation is not compare-and-swap**: `update … where id = $sessionId` only, so two concurrent refreshes both pass reuse detection and one new token is stored nowhere — presenting it returns 401 with no `flagReuse`, defeating ADR-0014 §6 for a concurrently rotated token | **Confirmed** — `store.ts:316-333`; `service.ts:476-507`; reuse check reads before rotation | **KI-49 (MEDIUM, open)** |
| F6 | LOW | An idempotent replay of login/verify rotates the session and returns a different token, so ADR-0013 §8's "stored response" does not hold and the earlier token becomes a reuse trigger | **Confirmed** — replay branch calls `reissueSession` | KI-50 |
| F7 | LOW | The **lockout escalation branch is unreachable**: `strikes` is capped at 4 while the predicate needs `strikes + 1 > 5`, so the documented 1-hour lockout never engages (≈20 attempts/hour instead) | **Confirmed** — `limiter.ts:80-100`, `params.ts:45,59` | KI-51 |
| F8 | LOW | The **admin session cannot be established**: no access token in the body, cookie-bound refresh the refresh route cannot read without a private device id, and `dr-pargal-app` audience rejected by `/v1/admin/*` — fail-closed, admin surface unreachable | **Confirmed** — `routes.ts:357-389`; `service.ts:512,779`; `admin-auth.ts` has no token field | KI-52 (Scheduled Increment 6) |
| F3 | LOW | The **CSRF secret is derived from the public `kid`**, so the double-submit token is a function of public data plus `sid`, and it is compared with `!==` | **Confirmed** — `service.ts:93-95`; `routes.ts:407` | KI-53 (Scheduled Increment 6) |
| F9 | LOW (forward) | **`payment_events` is RLS-exempt, readable by `dpa_app`, and invisible to the RLS audit** (audit keys on `user_id`, the table has `order_id`) | **Confirmed** — `0000:160-175`; `0002:36,61-67`; audit query in `database.test.ts:246-268` | KI-54 (Scheduled payment phase) |
| F10 | LOW | **Auth and worker logs bypass the redacting logger**: the auth runtime sink and two route `console.error` calls sit outside `createLogger`, and the default `log` mail transport writes the full recipient address to stdout | **Confirmed** — `runtime.ts:99`; `auth/routes.ts:417`; `entitlements/routes.ts:105`; `outbox.ts:166` emits `to` | KI-55 |
| F11 | LOW | **Access tokens outlive revocation and disablement by ≤15 min**, and entitlement reads never check `sid` or `users.status`; ADR-0014 §5 describes a stronger invariant than the code enforces | **Confirmed** — `service.ts:551-567`; `entitlements/routes.ts:30-52` use `claims.sub` only | KI-56 |
| F12 | INFO | Register/reset-request paths are not work-equalised (a duplicate email returns before the token/outbox/consent writes); below the measured noise floor | **Confirmed** — `service.ts:238-296,586-604`; test tolerance 15 % | KI-57 (accepted) |
| F14 | INFO | `setUserContext` is exported, unused, and **session-scoped** (`set_config(..., false)`) — the pooled-connection RLS bleed the code avoids; its comment asserts the opposite of the enforced pattern | **Confirmed** — `packages/db/src/client.ts:25-30`; the live path is `withSubject` (`store.ts:37-47`) | KI-58 |

**What R1 checked and found clean** (recorded so a future session does not re-open them): `alg`
pinning and signature-before-claims; `iss`/`aud`/`exp`/`iat` with a 60 s bound; JWKS current+previous
with `alg`/`use`/`crv`; dummy hash generated with the same options object and the same `penalise`
statement on the unknown-account path; `EMAIL_NOT_VERIFIED`/`disabled` answered only after password
verification; the bounded Argon2 pool and its 429; GCRA algebra (burst = limit); token hashing in
`auth_tokens` (code salted with the user id); reset/verification TTLs and attempt caps; device binding;
sequential reuse revocation; idempotency conflict semantics; per-operation body limits; the
trusted-proxy rule; transaction-local subject; RLS on all nine subject tables with the denial matrix;
role attributes and the revoked `PUBLIC`; `role`/`email` absent from the app UPDATE grant; the admin
gate inside the inserting statement; the `security_invoker` view; ledger append-only at grant and
trigger; identity `seq`; dedupe inside the function; bounded cursor parsing; outbox claim/dedupe/
backoff/dead-letter; Brevo key in header only with sanitised errors; fail-fast on partial Brevo
config; worker tick containment; and the absence of committed key material.



## 8. Spec 0004 disposition

`docs/specs/0004-backend-requirements.md` is reconciled: every row now carries exactly one
disposition and a named increment, gate, or trigger.

| Matrix | Rows | Implemented | Split (remaining Scheduled) | Scheduled | Deferred | Rejected | Owner action | Not applicable |
|---|---|---|---|---|---|---|---|---|
| Requirements | 18 | 11 | 2 (row 6, row 14) | 0 | 3 | 2 | 0 | 0 |
| Brief v2 | 26 | 24 | 0 | 1 | 0 | 0 | 0 | 1 |
| Brief v3 | 36 | 28 | 2 (W4, W19) | 4 | 1 | 0 | 1 (W29) | 0 |
| **Total** | **80** | **63** | **4** | **5** | **4** | **2** | **1** | **1** |

Nothing is silently open: the Owner-action row names the missing credential and the procedure that
closes it; every Scheduled and split row names its increment or its defect. Two rows were downgraded
by the security review (`row 6` and `W4`, the unwired API limits; `row 13` and `W14` carry the outbox
plaintext caveat), so the matrix now records defects rather than only intent.

## 9. Known issues reconciliation

`docs/STATE.md` §Known issues was rewritten as a numbered register with counts. Changes at this gate:

| Change | Items |
|---|---|
| **Closed** (delivered, stale) | reconciliation CLI unscheduled; Brevo transport "Increment 7"; staging not running the logging middleware; ADR-0018/0021 "approval pending" |
| **Corrected** (wrong fact) | monitor state path |
| **Added** | Cloudflare Access ~30 s policy propagation before the smoke; `esbuild` moderate dev-only advisory; live DB has 18 tables + 1 view (backup counts 19 objects) |
| **Carried open** | Brevo live delivery and DNS authentication (owner); Strix static review (endpoint); offline restic-password and signing-key copies (owner); K1 Egyptian leg; K3 physical leg; TOTP/admin surface (Increment 6); tunnel probe accepts `302`; monitor DB superuser; outbox locale; unhandled-error line carries the name only; image IDs not reproducible |

Counts after reconciliation: **58 entries — 8 owner actions, 26 open engineering, 6 scheduled, 18
accepted (design or instrument limit)**. The 25 additions come from the two independent reviews (12
operations, 13 security). Four are MEDIUM security defects that withhold security acceptance (KI-46,
KI-47, KI-48, KI-49); five operational gaps block production launch (KI-35, KI-36, KI-37, KI-39,
KI-45). The four delivery-critical owner items are Brevo live delivery (KI-02), SPF/DKIM/DMARC (KI-03),
the offline restic-password copy (KI-07), and the two offline signing-key copies (KI-08); Strix remains
KI-01.

## 10. What the backend proves

1. **Identity and access are correct by construction and by test.** Authentication, session rotation,
   reuse detection, non-enumeration with measured timing, and per-object authorization are implemented
   and exercised against a real PostgreSQL with RLS as a second layer — with the race and transaction
   defects recorded in §7.2 (KI-46 to KI-51), which is why security acceptance is withheld.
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
7. **Rollback is a source rebuild**, not an artifact swap: it needs GitHub and registry reachability,
   produces different image IDs, and does not check schema drift (KI-37). Rollback under degraded
   network is untested.
8. **Nothing detects a dead host.** There is no external uptime check (ADR-0009 says "not yet wired"),
   and the monitor's own alert mail has no retry (KI-39). If the host dies, the absence of alerts is
   the only signal — and it requires someone to notice.
9. **Security acceptance is withheld.** Four MEDIUM defects contradict accepted ADRs: a live reset
   credential at rest (KI-46), unwired API rate limits (KI-47), a non-atomic reset confirmation (KI-48),
   and a non-atomic refresh rotation that evades reuse detection (KI-49). The review found no bypass,
   no cross-subject read, no ledger mutation, and no committed secret — but a control that does not
   hold under concurrency is not a control.

### 11.1 Residual risks carried into D1

| Risk | Severity | Owner-visible consequence | Governing item |
|---|---|---|---|
| Live reset credential at rest | High | A reader of the outbox table or any backup can take over an account with a pending reset inside 30 minutes | KI-46 |
| Unbounded authenticated reads | Medium | One free account can degrade the auth surface and readiness | KI-47 |
| Session controls not race-safe | Medium | A stolen refresh token survives a racing rotation without triggering family revocation | KI-49 |
| No off-host alert delivery | High (until Brevo) | An incident produces no e-mail; only the journal and local ledger record it | KI-02, KI-39 |
| No host-down detection | High | A dead host is silent until someone looks | §11.8 |
| Restore verified once, drill unscheduled | Medium | The "verified restore" property decays with time | KI-35 |
| Rollback depends on the build pipeline | Medium | The one action needed during an incident may be unavailable during that incident | KI-37 |
| Rejection signal over-counts | Low | Alert fires at ~5–10 abusive actors instead of 30; fail-closed | KI-34 |
| `/health/startup` absent | Low | A cold start that trusts ADR-0009 expects an endpoint that does not exist | KI-36 |

## 12. Entry conditions for the design phase (D1)

D1 may begin when both conditions hold:

1. **The owner accepts this gate.** The acceptance names the disposition of the four MEDIUM security
   defects: either Increment 11 is authorized and merged, or the owner records a written waiver in the
   D1 decision record. This follows from the owner's own ruling that the backend finishes *completely*
   before design work; it is not a new gate invented by the agent.
2. **No backend increment is in flight.** D1 starts from a clean `main` with the gate PR merged.

D1 is design only:

3. **Scope:** brand, style, design system — no backend change, no runtime deploy.
4. **Inputs the backend hands over:** the frozen contract (`openapi.v1.json`, 20 paths / 36 schemas,
   snapshot `defbb17c…`), the error envelope and `messageKey` catalogue (ar/en), the design-token
   package (light/dark), the i18n catalogs, and the admin-surface contract (`admin-auth.ts`,
   `auth.ts` consent/profile shapes).
5. **Constraints D1 must not break:** every user-facing string through i18n; no hard-coded colors;
   RTL/LTR by construction; light and dark from the foundation; Arabic-first with English toggle.
6. **What D1 must decide before Increment 6 starts:** visual language, component inventory, the admin
   information architecture, and the entry screens that consume the existing auth contract.
7. **Out of scope for D1:** any change to `packages/contracts` semantics; the payment phase; production
   ingress.

After D1 approval: Increment 6 (admin dashboard, which also closes KI-52 and KI-53), then a production
readiness increment closing KI-35, KI-36, KI-37, KI-39, KI-45 and the Brevo items. No further backend
feature increment is planned before D1 beyond Increment 11 if it is authorized.

## 13. Owner actions

| Action | Blocks | Procedure |
|---|---|---|
| **Authorize Increment 11 (security hardening), or record a written waiver** | D1 entry under the sequencing ruling; security acceptance | Close KI-46, KI-47, KI-48, KI-49 (and the cheap LOWs KI-50/51/55/56/58), then re-run the gate |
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

## 16. Addendum — security acceptance (Increment 11)

**2026-12-11. Trigger:** the owner accepted the gate as CONDITIONAL, declined a waiver of KI-46 to
KI-49, and authorized Increment 11 (security hardening). Evidence: `docs/verification/INCREMENT-11.md`.

**Security acceptance for Phase 1 is GRANTED, scoped to the four gate-blocking findings.** Each was
closed with an attack test that fails on the pre-fix tree and passes after:

| Gate finding | Was | Now | Proof |
|---|---|---|---|
| KI-46 / F1 | Reset token and verification code in plaintext in `email_outbox.params` | Whole payload sealed AES-256-GCM; dedupe key carries no secret; worker fails closed on an unauthenticated payload | `hardening.test.ts` KI-46; `packages/core/src/seal.test.ts` |
| KI-47 / F2 | `apiUser`, `apiIp`, `globalApiBucket` declared, never applied | Both student reads consume the three limits; `429` + `Retry-After` declared in the contract | `hardening.test.ts` KI-47 (100 attempts → 20 × 200, 80 × 429) |
| KI-48 / F4 | Six independent transactions, unconditional consume | One transaction: conditional consume, password, tokens, sessions, audit | `hardening.test.ts` KI-48 (1 success, 1 × 422, 1 audit row, 0 live sessions) |
| KI-49 / F5 | Unconditional rotation, race forks the session | Compare-and-swap; lost race revokes the family | `hardening.test.ts` KI-49 (1 success, 1 × 401, winner token refused) |

Suite at acceptance: **236 tests / 30 files**, `TURBO_FORCE=true`, exit 0, 0 cached. Scans: gitleaks 91
commits clean, semgrep 1 accepted MEDIUM, trivy 0/0/0, pnpm audit 1 moderate dev-only, shellcheck
clean (§4 caps reproduced in `INCREMENT-11.md` §5). ADR-0022 records the decisions.

**Scope and limits of this acceptance.** It covers the four MEDIUM findings that withheld the gate. It
does **not** close the remaining register: KI-50 to KI-58 (LOW/INFO security findings) and the
operations findings KI-34 to KI-45 remain open exactly as recorded in `docs/STATE.md`. The unperformed
Strix review (KI-01) remains a production-launch blocker. The acceptance is also **pending merge and
deployment**: the running staging image predates the fix, and the API/worker now require `DPA_KEY_KEK`
(provisioned, not yet exercised by a deploy).

**Disposition changes in spec 0004** (superseding §8's gate-time row): rows 6 and W4 return to
**Implemented** (the API limits are wired), and rows 13/W14/W16 lose their defect caveats. The matrix
now reads 65 implemented, 2 split, 5 scheduled, 4 deferred, 2 rejected, 1 owner action, 1 not
applicable = 80.

**Effective 2026-12-11.** PR #27 merged as `3c8efe3`; staging deployed from `staging-2026.12.11.2`
(receipt `20261211T074734Z`, api `sha256:fa375616…`, worker `sha256:32d4e54f…`). Live verification:
loopback live/ready 200, edge 302, 22/22 authenticated smoke, monitor 8/8 signals, and a real
registration through the tunnel produced an outbox row whose params contain only `ct/iv/tag/v`,
decrypt with the provisioned `DPA_KEY_KEK` to a 6-digit code, and was delivered (`status=sent`).

