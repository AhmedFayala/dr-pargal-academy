# Increment 6 — admin auth foundation: verification

**Scope:** migration 0006, the admin auth API (two-step sign-in, sessions, CSRF, step-up),
the Cloudflare Access gate at the origin, and the contract additions. No SPA section work,
no deploy.

**Branch:** `feat/increment6-admin-auth` — four commits on `main` at `0aa1579`.

## 1. Gate result

| Check | Command | Result |
|---|---|---|
| Full gate | `DPA_TEST_ADMIN_URL=… TURBO_FORCE=true pnpm check` | **exit 0**, 17/17 tasks, **283 tests in 10 suites** |
| Suites | api 92, email 34, core 32, contracts 29, db 24, worker 24, contracts-gen 17, design-tokens 12, config 12, guards 7 | all pass |
| Boundaries | `depcruise` | 0 violations (271 modules, 657 dependencies) after removing the `admin/gate → auth/routes` cycle |
| Migration from zero | db suite `apply-from-zero` | **7 migrations**, 26 tables, 12 policy tables |
| Migration re-run | db suite `re-running the migration job is a no-op` | pass |

The cycle that broke the previous session's gate was `admin/gate.ts → auth/routes.ts →
auth/runtime.ts → admin/gate.ts`; `gate.ts` now imports `requestIdFor` from `logging.ts`.
The lint failures were three unused bindings in test/service files.

## 2. Contract changes

- `ResponseDefinition.errorCode` accepts an ordered list. The document emits `x-error-code`
  (primary) and `x-error-codes` (all), so a 403 can honestly be `GATE_REQUIRED`,
  `FORBIDDEN` or `STEP_UP_REQUIRED`.
- A POST must either declare `idempotencyKey` or record `noIdempotencyKeyReason`. The five
  admin auth POSTs record why a stored replay is unsafe there (single-use challenge,
  single-use TOTP step, compare-and-swap rotation, single-use step-up token, idempotent
  logout).
- `STEP_UP_REQUIRED` is a reviewed reservation in the artifact test until the first
  sensitive endpoint lands; the test fails if a reserved code becomes documented.

## 3. Gate coverage fix

The Access gate was mounted inside the admin router, so `/v1/admin/entitlements` (mounted by
the entitlement router) was outside it. It is now mounted once in `app.ts` on `/v1/admin/*`
before the routes. Test: `the gate covers every /v1/admin path, including the entitlement
router` — 403 `GATE_REQUIRED` with no assertion.

## 4. Adversarial review and dispositions

An independent review of the branch ran probes against the disposable cluster.

| # | Finding | Severity | Disposition |
|---|---|---|---|
| 1 | A replayed rotated refresh token found no session, so reuse was never detected and the family was never revoked | high | **Fixed.** `app.admin_session_by_refresh` also matches `previous_hash` (current token wins); the test now asserts `reuse_detected_at` and `revoked_at` are set and the rotated token stops working |
| 2 | TOTP step guard was read-then-write: two concurrent confirms with one code minted two sessions | high | **Fixed.** `setTotpStep` is a conditional update (`last_used_step < step`) returning the row; zero rows is `422`. Same for step-up. Test: `concurrent confirms with the same code mint exactly one session` |
| 3 | The two-admin trigger counted without a lock: two concurrent inserts produced three active admins | medium | **Fixed in the schema** with `pg_advisory_xact_lock`. No concurrent test: the sequential `the database refuses a third active owner` covers the contract criterion; the race is covered by the lock, not by a test — **named unverified** |
| 4 | Audit rows commit in a different transaction from the action they record | medium | **Deferred.** Needs one transactional store function per action; recorded as KI-60 for the section work |
| 5 | Failed-password penalty applies only to real accounts (timing/lockout oracle) | medium | **Deferred** to the section work with KI-61; the body and status are already identical |
| 6 | Step-up implemented but required by no route | medium | Expected: no sensitive endpoint exists yet. The section API adds `x-step-up-token` and `requireStepUp` per operation |
| 7 | Gate refetches JWKS per unknown `kid`, no timeout, no negative cache | medium | **Deferred** to the gate hardening item with KI-62 |
| 8 | `DPA_ADMIN_GATE=dev` bypasses the gate whenever `NODE_ENV !== "production"` | medium | **Deferred** with KI-62; staging sets `access`, and the fail-closed checks at boot already throw when the team domain or AUD is missing |
| 9 | Refresh changes session state without CSRF | low | **Deferred**; `SameSite=Strict` + `__Host-` make it browser-unreachable cross-site. Recorded rather than silently dropped |
| 10 | The verified Access identity is discarded | low | **Deferred**; defence in depth, not a gate bypass |
| 11 | `users_update_admin` policy has no matching UPDATE grant | low | **Deferred** to the section work that first writes owner state |
| 12 | Login bypasses `AdminLoginResponseSchema`; refresh documents one 401 code but emits two | low | **Partly fixed**: the multi-code model now documents both. The login response is parsed by the section work |

## 5. Not verified in this round

- Authenticated smoke against a live environment: the admin surface is off in staging
  (`DPA_ADMIN_ENABLED=0`); it is enabled at the deploy step.
- Cloudflare Access policy for the two owner emails: owner action (both addresses).
- TOTP enrolment on the owner phone: owner action.
- The two-admin concurrency race as a test (see finding 3).
- Login timing indistinguishability measured end-to-end; both branches run one Argon2id
  verification with identical parameters and return the same body.

## 6. Rollback

Migration 0006 is additive and forward-only. Rolling back the deploy is redeploying the
previous tag (`staging-2026.12.11.3`); the new tables stay and are unused by that code. No
existing table is rewritten, and no row is migrated.
