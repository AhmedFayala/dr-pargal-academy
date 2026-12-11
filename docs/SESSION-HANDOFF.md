# Session Handover — Increment 10 gate delivered (conditional), awaiting owner decision

**Date:** 2026-12-11, Increment 10 exit gate (Africa/Cairo).
**State of the board:** Increment 10 (Phase 1 backend exit gate) is delivered on branch
`docs/phase1-increment10-gate` as PR #26, **open for owner decision**. The gate report is
`docs/verification/INCREMENT-10-GATE.md`. **Gate result: CONDITIONAL** — functional exit evidence is
complete and staging-proven, but security acceptance is withheld pending four MEDIUM defects (KI-46 to
KI-49) that contradict accepted ADRs. Staging is deployed from tag `staging-2026.12.11.1`
(`dcee9506…`), healthy, with the Increment 9 logging middleware live and proven.
**Next session starts with:** the owner's decision on PR #26 — (a) authorize Increment 11 (security
hardening) then D1, or (b) waive the four defects in writing and open D1.

| Item | State |
|---|---|
| `main` at handover | `dcee9506b65bd3d01f14b6033a97ed17830f181a` (docs close of Increment 9, PR #25) |
| Gate branch | `docs/phase1-increment10-gate`; PR #26; no runtime, migration, or workflow change |
| Deployed tag | `staging-2026.12.11.1` = `dcee9506…`; previous `staging-2026.12.10.4` in the receipt |
| Staging | api/worker/caddy/postgres healthy; loopback live/ready 200; edge 302; 22/22 authenticated smoke |
| Timers | backup, gitbundle, disk-guard, monitor (2 min), reconcile (04:15 UTC) — all active |
| Full gate | `pnpm check` forced, 0 cached, exit 0; **228 tests / 28 files**; five guard suites |
| Scans | gitleaks 84 commits clean; semgrep 1 accepted MEDIUM; trivy 0/0/0; pnpm audit 1 moderate dev-only; shellcheck clean |
| Known issues | 58 entries: 8 owner, 26 open engineering, 6 scheduled, 18 accepted (`docs/STATE.md` register) |

## 1. What Increment 10 delivered

- **Staging deploy from an annotated tag** so the Increment 9 logging middleware and the worker's
  transport selection are live: `staging-2026.12.11.1`, receipt `20261211T064914Z`, 22/22 through
  the tunnel after the Access settle, rollback tag recorded.
- **The exit-gate report** (`docs/verification/INCREMENT-10-GATE.md`): verdict table, cold-start
  reconciliation, deploy evidence, forced suite, capped scans, Strix status, OWASP Top 10:2025 and
  API Top 10:2023 checklists, independent review, spec 0004 disposition, known-issue counts, what the
  backend proves and does not prove, residual risk, D1 entry conditions.
- **Spec 0004 fully dispositioned**: 80/80 rows; 63 implemented, 4 split, 5 scheduled, 4 deferred,
  2 rejected, 1 owner action (W29), 1 not applicable.
- **Known issues converted to a numbered register** in `docs/STATE.md` with decidable counts.
- **Documentation defects corrected**: ADR-0018/0021 status lines, the monitor state path
  (`/var/lib/dr-pargal-monitor`), and the stale reconciliation/Brevo notes.

## 2. Measured evidence (summary)

| Evidence | Value |
|---|---|
| Test suite | 228 / 28 files, `TURBO_FORCE=true`, `Cached: 0`, exit 0 |
| Timing (non-enumeration) | unknown 15.6 ms vs known-wrong 16.0 ms median — Δ0.4 ms (2.5 %) |
| Live database | 18 tables + 1 view, 9 RLS tables, 24 policies, 4 roles, 0 superuser/BYPASSRLS, 5 migrations |
| Deploy health | live 200 / ready 200; 9 `http_request` lines; request id echoed `gate-probe-0001` |
| Tunnel smoke | 22 passed, 0 failed (after 30 s Access settle); token revoked, policy back to 1 |
| Backup | last success 06:15:09Z, snapshot `06f04bb8`, 19 objects, dump SHA-256 `12139d1e…` |
| Monitor | 8 signals, 0 failing at 06:52:02Z |
| Scans | gitleaks 84/0; semgrep 1 accepted; trivy 0/0/0; audit 1 moderate dev-only; shellcheck 20 clean |

## 3. Owner actions

| Action | Why | When |
|---|---|---|
| **Decide the gate (PR #26): authorize Increment 11, or waive KI-46–KI-49 in writing** | It is the Phase 1 exit decision; security acceptance depends on it | Now |
| **Brevo account + API key via secure entry** | Blocks live alert delivery and SPF/DKIM/DMARC (KI-02, KI-03) | Before production launch |
| **Offline restic-password copy** | Host copy is the only copy today (KI-07) | Before disaster recovery depends on it |
| **Two offline signing-key copies** | Required before APK signing (KI-08) | Before Phase 3 signing |
| **Strix endpoint (or authorised alternative)** | The static review is unperformed (KI-01) | Before production launch |

## 4. Exact next action

1. Owner reads `docs/verification/INCREMENT-10-GATE.md` §0 (verdict), §7 (both reviews), §10–§12
   (proves / does not prove / D1 conditions), and the PR.
2. Owner decides one of two paths and records it:
   - **(a) Authorize Increment 11 — security hardening.** Fix KI-46, KI-47, KI-48, KI-49 (and the cheap
     LOWs KI-50/51/55/56/58) with tests, re-run the gate, then open D1.
   - **(b) Waive the four MEDIUM defects in writing.** The waiver goes into the D1 decision record;
     D1 then opens from the merged gate PR.
3. Either way, Brevo remains the standing owner delivery item.

## 5. Gates for later increments

- **D1:** design only; no change to `packages/contracts` semantics; no deploy.
- **Increment 6:** admin surface carries TOTP enrolment, `__Host-` cookie, CSRF, step-up; owner
  approval on `infra/`, `migrations/`, `.github/workflows/`, ADRs, security docs.
- **Staging deploy:** annotated tag only; `deploy-staging.sh` refuses lightweight tags; receipt is the
  deployment identity.
- **Authenticated smoke:** create token, **settle 30 s**, run, revoke — 0 s gives 10/22 by propagation.
- **Scans:** caps recorded per run; a Turbo cache replay is never gate evidence (`TURBO_FORCE=true`).
- **Session context:** end sessions at 350k–450k.

## 6. Things that must not be re-litigated

- Backend first, completely; the admin dashboard follows D1.
- No production launch, public student ingress, or payment charging in Phase 1.
- Public repository; no secrets, student data, course content, or license file.
- Owner approval for `infra/`, `.github/workflows/`, ADRs, and security docs.
- Alert destination private; local journal + ledger is the backup channel (P-C).
- The monitor reads the database as the container superuser; no dedicated credential (ADR-0021).
- Strix is not started to make a gate pass; a down endpoint is reported, not worked around silently.

## 7. Memory bank index

Retained in the `hermes-myai` bank under `project:dr-pargal-academy` (one fact per call, confirmed
with `get_operation`, 0 extraction errors). Update this table at the close of the next session.

| Card | operation_id | Status |
|---|---|---|
| Increment 10 gate delivered as PR #26, CONDITIONAL; security acceptance withheld (KI-46–KI-49) | `68fd91c2-4cd3-479f-bf24-c4d674ef5c23` | completed |
| Staging deployed from `staging-2026.12.11.1` = `dcee950`; logging live; 22/22 after 30 s Access settle | `77988985-b14b-4437-a7b4-38360b4bca12` | completed |
| Gate evidence: 228 tests forced, five scans, live DB invariants, spec 0004 63/4/5/4/2/1/1, 58 known issues | `543c543f-e281-47bb-9e7f-31255c237177` | completed |
| Prior: Increment 9 merged as `eebc7bf`; main `dcee950` | `66e7059f76c91f28` (document) | retained earlier |

## 8. Cold-start checklist

- [ ] Read AGENTS, STATE, this handover, ADR index, spec 0004.
- [ ] `bash scripts/verify-state.sh` passes and shows `staging-2026.12.11.1`, health, and backup age.
- [ ] `systemctl list-timers 'drpargal-*'` shows five timers.
- [ ] Bank recall returns the current project facts.
- [ ] Confirm `main` is `dcee950` (until the gate merges) and PR #26 state is known.
- [ ] Situation report covers phase, deployed SHA, health, migration count, decisions, backup,
      issues, next action, signing fingerprint, storage bucket.
- [ ] No fact is accepted from conversation alone.

## 9. Known issues

The register lives in `docs/STATE.md` §Known issues — 58 entries, reconciled at the gate. The four
delivery-critical owner items are Brevo live delivery, SPF/DKIM/DMARC, the offline restic-password
copy, and the two offline signing-key copies. Strix is KI-01.
