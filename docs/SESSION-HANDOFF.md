# Session Handover — Increment 4 delivered, awaiting approval

**Date:** 2026-12-10, Increment 4 delivery close (Africa/Cairo).
**State of the board:** two pull requests are open and **neither is merged**.
**Next session starts with:** the cold start, then reads this file and the two open PRs before
touching anything.

| Item | State |
|---|---|
| PR #14 — ADR-0017 rate limiting and login-abuse design | **Open**, docs-only, awaiting owner approval |
| Increment 4 — auth, PR #15 (`feat/phase1-increment4-auth`) | **Open**, awaiting owner approval. `pnpm check` exit 0 at `129 tests / 15 files` |
| Increment 3 | Merged as `35fdcb9` via PR #11 |
| `main` | `51a8c42`; CI green; untouched by this session |

## 1. What Increment 4 delivers

### Migration `0003_curious_sumo.sql`

- `auth_sessions`: one row per device session; `family_id` for the rotation lineage, `device_id`,
  `refresh_hash`, `previous_refresh_hash` (so reuse is detectable rather than silently unknown),
  `reuse_detected_at`, `revoked_at`, `ip`, `user_agent`.
- `auth_tokens`: verification codes and reset tokens, SHA-256 only. The 6-digit code is salted with
  the user id (`sha256(userId:code)`) because a 10^6 space is offline-enumerable without a salt.
- `idempotency_records`: `(scope, key)` primary key, request hash, status, optional body, optional
  session reference. **Never stores a token.**
- `rate_limit_buckets`: GCRA state (`tat`, `strikes`), disposable, 24-hour sweep.
- `users` gains `role`, `totp_secret`, `totp_enabled_at`, `password_changed_at`. **`role` is absent
  from every app grant** — the API reads a role and can never write one.

### Four pre-auth seams (ADR-0015 item 5 needs an amendment)

`app.auth_user_by_email` (widened), `app.auth_session_by_refresh`, `app.auth_token_by_hash`,
`app.create_pending_user`. All `SECURITY DEFINER`, migrator-owned, `search_path` pinned, granted to
`dpa_app` only. Rationale and the rejected alternative are in `docs/security/database-hardening.md`
and `docs/verification/INCREMENT-4.md` §Deviations.

### Runtime

`services/api/src/auth/`: `crypto.ts` (Argon2id pool, EdDSA JWT, JWKS, TOTP), `limiter.ts` (GCRA,
global buckets, breach check), `store.ts` (all SQL + `withSubject`), `service.ts` (flows),
`routes.ts` (HTTP), `runtime.ts` (env wiring). `services/worker/src/outbox.ts` owns the drain, the
backoff with jitter, the dead-letter transition, and the disposable-state sweep.

### Endpoints live

`/v1/auth/{register,login,refresh,logout,me,email/verify,email/resend,password-reset/request,password-reset/confirm}`,
`/.well-known/jwks.json`, `/v1/consent/{requirements,accept}`,
`/v1/admin/auth/{login,me,logout}`.

## 2. Measured evidence

| Evidence | Value |
|---|---|
| Full gate | `pnpm check` exit 0 |
| Tests | 129 / 15 files (api 36, db 21, contracts 29, contracts-gen 17, guards 7, i18n 6, config 5, core 4, design-tokens 4) |
| Login brute force | 100 attempts → 5 × `401`, **first `429` at attempt 6**, 100 rejection log lines |
| Reset token guesses | 100 attempts → 20 × `422`, **first `429` at attempt 21**, `Retry-After: 180` |
| Timing | post-fix Δ0.5 / 0.3 / 0.0 ms (max 4.2 %); an earlier 17.5 % asymmetry (unknown path one statement cheaper) was found and closed; assertion bound tightened to 15 % |
| Counter capacity (ADR-0017) | 19,824 ops/s against a 458 hashes/s ceiling → PostgreSQL only |

## 3. Blocked and owed

| Item | Owner action | Gates |
|---|---|---|
| PR #14 (ADR-0017) | Review and merge | Increment 4 merge order |
| Increment 4 PR | Review and merge | Increment 5 start |
| ADR-0015 amendment (four seams) | Ratify or reject the deviation recorded in the receipt | Nothing blocks; the code stands either way |
| Strix static review | Start the local LLM endpoint or authorize an alternative; caps `--max-budget 1.00 --max-turns 8` | Phase 1 exit gate |
| K1 Egyptian-network leg | One presigned PUT/GET from an Egyptian connection | Phase 2 acceptance |
| K3 physical-device leg | Start the phone bridge or attach devices | Phase 3 acceptance |
| Two offline signing-key copies | Copy keystore + passphrase record to two offline media | Before APK signing in Phase 3 |
| Breach-check live probe | Nothing; it stays off in Phase 1 (log transport, no deploy) | Before launch |

Do not start the local LLM endpoint as part of a repository task.

## 4. Exact next action

1. Owner reviews **PR #14**, then the **Increment 4 PR**. Merge in that order — the ADR gates the code.
2. A fresh session runs the cold start and confirms both merges on `main`.
3. Increment 5 (entitlement ledger, paginated reads, the 50-concurrent-request test) starts on a
   branch from `main`.

No production launch, no public student ingress, no payment charging.

## 5. Gates for later increments

- **Migrations:** forward-only. `0003` is applied from zero and re-run in CI; a drift check is still
  a follow-up if churn grows.
- **RLS:** any new user-subject table needs RLS, policies, and an audit update. Exempt tables need a
  written reason in `docs/security/database-hardening.md`.
- **Roles:** no new role without an ADR; no superuser or `BYPASSRLS`.
- **Pre-auth seams:** a new one requires a written reason, `SECURITY DEFINER`, pinned `search_path`,
  and a grant to `dpa_app` only. Four exist; ADR-0015 says one and needs amendment.
- **Session context:** every user-scoped statement goes through `withSubject`; transaction-local
  `set_config` is what stops a pooled connection carrying a subject into the next request.
- **Outbox:** retry, jitter, and dead-letter are implemented; the Brevo transport is Increment 7.
- **Contracts:** `pnpm contracts:check`; generated artifacts are never hand-edited. `x-device-id` on
  `/v1/auth/email/verify` is a documented gap to close in Increment 5.
- **Strix:** static review owed at the Phase 1 exit gate.
- **Backups:** the restore drill is the proof (Increment 8).

## 6. Things that must not be re-litigated

- Registration is open to any age; guardian seam disabled; legal review pre-launch.
- No birth date anywhere — including the token in a source comment, which `tools/guards` enforces.
- Public repository; no secrets, no student data, no course content, no license file.
- One signing key; never regenerated; no CI signing.
- Android registration deferred; a later package/key change and reinstall is accepted.
- 4K is capacity-gated, not a launch requirement.
- Light and dark, Arabic and English, are foundation capabilities.
- Projects board is optional.
- PR-only workflow; owner approves protected paths; agent admin-merges docs/CI-only with reason.
- Contracts stay zod-only; the OpenAPI document and client are generated artifacts.
- Auth responses are non-enumerating; no reset flow uses a 6-digit code.
- Backend first, completely; the admin dashboard follows D1.
- One API owns authorization; RLS is defense in depth, not the primary boundary.
- Migrations are forward-only; a down migration is not the rollback.
- No Redis, no replicas, no sharding in Phase 1 without the recorded trigger.

## 7. Memory bank index

Durable facts live in the `hermes-myai` bank under `project:dr-pargal-academy`. This session
retained four cards and confirmed each with `get_operation` (status `completed`, 0 extraction
errors):

| Card | operation_id | Units |
|---|---|---|
| Increment 4 delivered as PR #15; tables, seams, 129 tests | `8c5d7813-94cd-4e2b-b914-178e243c3fa9` | 6 |
| Measured abuse resistance: block points and timing delta | `3f9b1567-9f78-4211-8bd8-891e2f691c85` | 5 |
| ADR-0017 store decision and its measurement table | `d9fb9755-9d3c-450f-bd75-d30c1cab44c0` | 9 |
| Four pre-auth seams deviation needing ADR-0015 amendment | `3e6db01e-6e1c-4dd6-9831-1d9d9b88382f` | 3 |

## 8. Cold-start checklist

- [ ] Read AGENTS, STATE, this handover, ADR index.
- [ ] `bash scripts/verify-state.sh` passes.
- [ ] Bank recall returns the current project facts (expect a gap: see §7).
- [ ] Confirm PR #14 and the Increment 4 PR states on GitHub.
- [ ] Situation report covers phase, deployed SHA, health, migration count, decisions, backup,
      issues, next action, signing fingerprint, storage bucket.
- [ ] No fact is accepted from conversation alone.

## 9. Known issues

- `x-device-id` is required on `/v1/auth/email/verify`; the contract has no device field there.
- Idempotent replay of a session-issuing operation re-issues an equivalent session (rotation); it
  does not replay a stored token.
- Admin TOTP enrolment UI, step-up, and CSRF beyond logout are Increment 6.
- Email delivery is the log transport; Brevo, SPF/DKIM/DMARC are Increment 7.
- The breach-check fail-open path is unit-tested with a fake fetch, never against the live endpoint.
- Argon2 parameters are the OWASP working point; re-measure at the login endpoint before launch.
- Concurrency under load (50 concurrent requests) is Increment 5.
- Two suites bootstrapping roles concurrently race on the cluster catalogs; both now retry on
  `tuple concurrently updated`. A third suite needs the same guard.
- RLS concurrency under load is not measured.
- The schema digest is reproducible only with the same `pg_dump` major version and fixed restrict key.
- Physical Android device unavailable; phone bridge down. Egyptian-network K1 leg not run.
- Two offline signing-key copies pending. Android registration deferred.
- Strix static review blocked. One accepted semgrep MEDIUM from Increment 2; one accepted dev-only
  esbuild MEDIUM from Increment 3.
