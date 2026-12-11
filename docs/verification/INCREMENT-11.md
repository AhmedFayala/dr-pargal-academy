# Increment 11 — Security hardening (KI-46 to KI-49)

**Date/time:** 2026-12-11 (Africa/Cairo)
**Model / provider:** `deepseek-ai/DeepSeek-V4.1-Flash-1017` (custom gateway)
**Host:** MyAi — Ubuntu 26.04.1 LTS, kernel 7.0.0-43-generic
**Base commit:** `f712f189a3d289d25a1426b70e0795a3f1b025c4` (Increment 10 gate merge)
**Branch:** `fix/phase1-increment11-hardening`; PR #27
**Change class:** C2 — auth semantics and a public-contract addition (ADR-0022); no migration, no workflow change

## Claim ledger

| Claim | Grade | Evidence |
|---|---|---|
| All four defects are reproduced by a test that fails before the fix | OBSERVED | `vitest run src/auth/hardening.test.ts` at the pre-fix tree: 4 failed / 4 (§2) |
| The same tests pass after the fix | OBSERVED | 4 passed / 4; full forced suite 236 tests / 30 files, exit 0 (§3) |
| No plaintext reset token or verification code is stored in the outbox | OBSERVED | KI-46 test reads `email_outbox.params`; sealed envelope + AES-GCM unit tests |
| Authenticated API limits are applied and answer 429 with Retry-After | OBSERVED | KI-47 test: 100 requests, 20 × 200 then 80 × 429 |
| Reset confirmation is one transaction | OBSERVED (test) / SOURCE-DERIVED (SQL) | KI-48 test: concurrent double-spend yields 1 success, 1 × 422, 1 audit row, 0 live sessions; `confirmResetAtomic` is one `withSubject` transaction |
| Refresh rotation is an atomic swap | OBSERVED (test) / SOURCE-DERIVED (SQL) | KI-49 test: 2 concurrent refreshes → 1 success, 1 × 401, family revoked |
| The application refuses to start without a valid KEK | SOURCE-DERIVED | `loadRuntime`/worker `main` call `parseKek` and exit/throw; unit test covers parse failures |
| Staging holds a valid KEK | OBSERVED | `/etc/dr-pargal/secrets/staging.env` 0600 contains the variable (value never printed) |

## 1. What changed

| Defect | Fix | Files |
|---|---|---|
| KI-46 plaintext credentials at rest | AES-256-GCM sealing of the whole outbox `params` object (`DPA_KEY_KEK`, random IV, `email_outbox:<template>` AAD); worker opens and dead-letters a payload it cannot authenticate; dedupe keys use the token row id, never the secret | `packages/core/src/seal.ts`, `services/api/src/auth/store.ts`, `service.ts`, `runtime.ts`, `services/worker/src/outbox.ts`, `main.ts` |
| KI-47 authenticated API limits unwired | Both student entitlement reads consume `apiUser` + `apiIp` GCRA counters and the global bucket before the query; 429 documented on both operations | `services/api/src/entitlements/routes.ts`, `params.ts`, `app.ts`, `packages/contracts/src/operations.ts` |
| KI-48 non-atomic reset | `confirmResetAtomic`: conditional token consume (`consumed_at is null and expires_at > now()`), password write, token invalidation, session revocation, and audit row in one transaction; zero rows → `422 INVALID_RESET_TOKEN` | `store.ts`, `service.ts` |
| KI-49 non-atomic refresh rotation | Compare-and-swap `UPDATE … WHERE id AND refresh_hash = $presented AND revoked_at IS NULL RETURNING id`; a lost race is treated as reuse and revokes the family | `store.ts`, `service.ts` |

A deterministic concurrency barrier (`testHooks.beforeRotate` / `beforeResetConsume`, inert unless a
test sets it) makes the two race tests reproducible rather than scheduler-dependent. It is not set by
any deployment.

## 2. Attack tests — RED before the fix

`DPA_TEST_ADMIN_URL=… vitest run src/auth/hardening.test.ts` on the unmodified tree:

```
FAIL  KI-46: no plaintext verification code or reset token is stored in the outbox
AssertionError: expected '{"code":"453775","expiresInMinutes":1…' not to match /"code"\s*:/
FAIL  KI-47: 100 authenticated reads are cut off by the per-user limiter
AssertionError: expected 100 to be 20
FAIL  KI-48: a concurrent reset double-spend applies exactly once
AssertionError: expected 2 to be 1
FAIL  KI-49: one refresh token succeeds exactly once and the race revokes the family
AssertionError: expected 2 to be 1
Tests  4 failed (4)
```

## 3. Attack tests — GREEN after the fix

```
Test Files  1 passed (1)
     Tests  4 passed (4)
```

Full forced gate (`DPA_TEST_ADMIN_URL=… TURBO_FORCE=true pnpm check`): **236 tests / 30 files**,
`Cached: 0 cached, 15 total`, exit 0. The four added tests are the attack tests plus four
seal unit tests.

## 4. Re-run of the affected security review items

| Review item | Re-check | Result |
|---|---|---|
| F1 / KI-46 | Query the outbox payload in the test database; attempt decryption with the wrong key; inspect the dedupe key | Payload is a sealed envelope; no `code`/`token` field, no secret substring; wrong key and tampered ciphertext throw; dedupe key is `template:<uuid>` |
| F2 / KI-47 | `grep` for `enforceApiLimits` call sites; 100-request attack test | Two call sites (both student reads); 20 × 200 → 429 with `Retry-After` |
| F4 / KI-48 | Read `confirmResetAtomic`; concurrent double-spend test; audit and session counts | One transaction; 1 success, 1 × 422, exactly 1 `auth.password_reset` audit row, 0 live sessions |
| F5 / KI-49 | Read `rotateSession`; concurrent refresh test; subsequent use of the winner token | CAS in the `WHERE` clause; 1 success, 1 × 401; the winner's token is refused after the family revocation |

## 5. Static scans (caps recorded)

| Tool | Version | Cap | Result |
|---|---|---|---|
| gitleaks | 8.30.1 | full history, `--redact`, 300 s | **91 commits, no leaks** |
| semgrep `p/ci` | 1.182.1 | 300 s wall, 120 s/rule, 2048 MB, standard excludes | 1 MEDIUM, the accepted `pnpm minimumReleaseAge` finding; no new finding |
| trivy fs | 0.76.1 | 600 s, HIGH/CRITICAL, prod deps | 0 vulnerabilities, 0 secrets, 0 misconfigurations |
| pnpm audit | 12.15.0 | all deps, `--audit-level high`, 180 s | 1 moderate, dev-only (`esbuild` via drizzle-kit); unchanged |
| shellcheck | 0.11.0 | `-x`, 20 repo scripts, 120 s | clean |

Per-tool exit codes were captured; the batch reports `batch_fail=0`.

## 6. Contract, ADR, and operations

- Contract: `429` + `Retry-After` declared on `GET /v1/entitlements` and
  `GET /v1/entitlements/{courseId}`; snapshot `7b525a3f…`, client `29795200…`; `contracts:check` passes.
- ADR-0022 records the decisions, rejected alternatives, and consequences.
- `DPA_KEY_KEK` (32 bytes) provisioned into `/etc/dr-pargal/secrets/staging.env` (0600, root:root);
  the value was never printed. The next restic snapshot carries it (secrets travel in every snapshot).
- The staging outbox was empty before this change (0 rows), so no legacy plaintext row needed
  scrubbing.
- **Deployment is not part of this PR's evidence**: the running staging image predates the fix. A
  staging deploy from a new annotated tag must follow merge; the API and worker will refuse to start
  without the KEK, which is now present.

## 7. Not verified

- Runtime behaviour on staging: the fix is proven in-process against a real PostgreSQL 18.7, not in
  the deployed containers (see §6).
- KEK rotation: not exercised; the key id is not stored per outbox row (KI-59).
- Brevo live delivery (unchanged; owner key still absent).
- The remaining security findings KI-50 to KI-58 and the operations findings are unchanged by this
  increment and remain in the register.

## 8. Next action

Owner review of PR #27. On approval: merge, deploy staging from a new annotated tag, confirm the API
and worker start with the sealed outbox path and that `http_request` lines continue, then the Phase 1
security acceptance recorded in `docs/verification/INCREMENT-10-GATE.md` §16 takes effect.
