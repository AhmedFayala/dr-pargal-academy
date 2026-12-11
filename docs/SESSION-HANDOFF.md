# Session Handover — Increment 11 hardening delivered, awaiting owner approval

**Date:** 2026-12-11, Increment 11 close (Africa/Cairo).
**State of the board:** the Increment 10 gate is **merged** as `f712f18` (PR #26, owner-approved,
conditional, ruleset bypass recorded). Increment 11 (security hardening, KI-46–KI-49) is delivered on
branch `fix/phase1-increment11-hardening` as **PR #27, open for owner approval**. Staging still runs
`staging-2026.12.11.1` (pre-hardening); the hardened image deploys after merge.
**Next session starts with:** owner review of PR #27. On approval: merge, deploy staging from a new
annotated tag, verify the API/worker start with the sealed outbox path.

| Item | State |
|---|---|
| `main` | `f712f18` (gate merge) |
| Hardening branch | `fix/phase1-increment11-hardening`; PR #27; C2 (auth semantics + contract addition) |
| Deployed tag | `staging-2026.12.11.1` = `dcee950` (pre-hardening); deploy after merge |
| Staging | units active; loopback 200/200; edge 302; five timers active |
| Full gate | `TURBO_FORCE=true pnpm check` exit 0, 0 cached — **236 tests / 30 files** |
| Attack tests | 4 RED before the fix (100→20, 2→1, 2→1, plaintext params) → **4 GREEN after** |
| Scans | gitleaks 91 commits clean; semgrep 1 accepted MEDIUM; trivy 0/0/0; audit 1 moderate dev-only; shellcheck 20 clean |
| Known issues | 55 entries: 8 owner, 23 open engineering, 6 scheduled, 18 accepted |

## 1. What Increment 11 delivered

- **KI-46:** the whole `email_outbox.params` payload is sealed AES-256-GCM under `DPA_KEY_KEK`
  (32 bytes, `email_outbox:<template>` as AAD); the worker fails closed on an unauthenticated payload;
  dedupe keys use the token row id, so no secret reaches an index. No plaintext reset token or code
  exists at rest; the staging outbox was empty, so no legacy row needed scrubbing.
- **KI-47:** both student entitlement reads consume `apiUser` + `apiIp` GCRA counters and the global
  bucket before the query; `429` + `Retry-After` declared on both operations.
- **KI-48:** reset confirmation is one transaction — conditional consume, password write, token
  invalidation, session revocation, audit row — with `422` when the token was already used.
- **KI-49:** refresh rotation is compare-and-swap; a lost race is treated as reuse and revokes the
  family, so concurrent use succeeds at most once.
- ADR-0022; contract snapshot `7b525a3f…`, client `29795200…`; `DPA_KEY_KEK` provisioned into the
  staging secret store (0600, value never printed).

## 2. Measured evidence

| Evidence | Value |
|---|---|
| Attack tests, pre-fix | 4 failed / 4 — plaintext `{"code":"453775"…}`, 100 × 200, 2 reset successes, 2 refresh successes |
| Attack tests, post-fix | 4 passed / 4; KI-47 stops at 20 × 200 then 80 × 429 |
| Suite | 236 / 30 files, forced, exit 0 |
| Re-run of F1/F2/F4/F5 | Payload sealed and authenticated; two limiter call sites; one reset transaction and one audit row; CAS rotation with family revocation |
| Scans | gitleaks 91/0; semgrep 1 accepted; trivy 0/0/0; audit 1 moderate dev-only; shellcheck 20 clean |

## 3. Owner actions

| Action | Why | When |
|---|---|---|
| **Approve PR #27** | The hardening decision and its evidence | Now |
| **After merge: deploy staging from a new annotated tag** | The running image predates the fix | Immediately after merge |
| **Brevo account + API key via secure entry** | Live alert delivery and SPF/DKIM/DMARC (KI-02, KI-03) | Before production launch |
| **Offline restic-password copy** | Host copy is the only copy (KI-07) | Before DR depends on it |
| **Two offline signing-key copies** | Required before APK signing (KI-08) | Before Phase 3 |
| **Strix endpoint (or authorised alternative)** | The static review is unperformed (KI-01) | Before production launch |

## 4. Exact next action

1. Owner reviews `docs/verification/INCREMENT-11.md` and PR #27.
2. On approval: merge; tag the merge commit (next serial, e.g. `staging-2026.12.11.2`); run
   `infra/scripts/deploy-staging.sh <tag>`; confirm the API and worker start (they now require
   `DPA_KEY_KEK`), `http_request` lines continue, and a synthetic reset email is enqueued with a sealed
   payload.
3. Record the deploy in STATE/handover; D1 opens per the gate addendum (§16) once security acceptance
   is effective.

## 5. Gates for later increments

- **D1:** design only; no backend change; opens after security acceptance (gate §16) is effective.
- **Increment 6:** admin surface — TOTP enrolment, `__Host-` cookie, CSRF (KI-52/KI-53), step-up.
- **Staging deploy:** annotated tag only; receipt is the identity; previous tag recorded.
- **Secrets:** `DPA_KEY_KEK` lives only in the managed store; never print it; rotation is KI-59.
- **Authenticated smoke:** create token, **settle 30 s**, run, revoke.
- **Scans:** caps recorded per run; a Turbo cache replay is never gate evidence (`TURBO_FORCE=true`).
- **Session context:** end sessions at 350k–450k.

## 6. Things that must not be re-litigated

- Backend first, completely; D1 waits for security acceptance.
- No production launch, public student ingress, or payment charging in Phase 1.
- Public repository; no secrets, student data, course content, or license file.
- Owner approval for `infra/`, `.github/workflows/`, ADRs, and security docs.
- Alert destination private; local journal + ledger is the backup channel (P-C).
- Strix is not started to make a gate pass.
- The four hardened defects are closed by test, not by assertion; do not reopen them without new
  evidence.

## 7. Memory bank index

Retained in the `hermes-myai` bank under `project:dr-pargal-academy` (one fact per call, confirmed with
`get_operation`). Update this table at the close of the next session.

| Card | operation_id | Status |
|---|---|---|
| Gate merged as `f712f18`; no waiver; Increment 11 authorized | `30af3017-5934-4c1d-ac76-d17cb0bbbf7d` | completed |
| Increment 11 hardening delivered; four attack tests RED→GREEN | `c8770f10-b54d-41c6-b945-b585bc45373e` | completed |
| KEK custody: `staging.env` 0600, value never printed, rotation is KI-59 | `62c174f6-e303-4d27-bf71-e28f64070dc9` | completed |
| Increment 10 gate evidence (228 tests, 58 issues at gate time) | `543c543f-e281-47bb-9e7f-31255c237177` | completed |

## 8. Cold-start checklist

- [ ] Read AGENTS, STATE, this handover, ADR index (now through 0022), spec 0004.
- [ ] `bash scripts/verify-state.sh` passes; deployed tag and health shown.
- [ ] `systemctl list-timers 'drpargal-*'` shows five timers.
- [ ] Bank recall returns the current facts.
- [ ] Confirm `main` is `f712f18` (until PR #27 merges) and PR #27 state is known.
- [ ] Situation report covers phase, deployed SHA, health, migration count, decisions, backup, issues,
      next action, signing fingerprint, storage bucket.

## 9. Known issues

The register is `docs/STATE.md` §Known issues — 55 entries, with KI-46 to KI-49 retired as closed.
Production-launch blockers remain KI-01 (Strix), KI-02/KI-03 (Brevo), KI-35/KI-36/KI-37/KI-39/KI-45
(operational), and KI-59 (KEK rotation procedure).
