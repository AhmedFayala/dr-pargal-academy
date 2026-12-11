# Session Handover — Increment 11 merged and live; D1 next

**Date:** 2026-12-11, Increment 11 close (Africa/Cairo).
**State of the board:** the Increment 10 gate is **merged** as `f712f18` (PR #26, conditional).
Increment 11 (security hardening, KI-46–KI-49) is **merged as `3c8efe3` via PR #27** and **live on
`staging-2026.12.11.2`**; security acceptance is effective (gate §16).
**Next session starts with:** D1 (design phase) once the owner opens it. D1 is design only.
**Brand ruling closed:** O-1 is closed — short form `د. برجل اكاديمي`, full form `أكاديمية الدكتور برجل` (see §0).

| Item | State |
|---|---|
| `main` | `3c8efe3` (Increment 11 merge) |
| Hardening PR | #27, merged as `3c8efe3`; branch deleted |
| Deployed tag | `staging-2026.12.11.2` = `3c8efe3`; receipt `20261211T074734Z`; previous `.1` recorded |
| Staging | units active; loopback 200/200; edge 302; 22/22 tunnel smoke; monitor 8/8; sealed probe delivered |
| Full gate | `TURBO_FORCE=true pnpm check` exit 0, 0 cached — **236 tests / 30 files** |
| Attack tests | 4 RED before the fix (100→20, 2→1, 2→1, plaintext params) → **4 GREEN after** |
| Scans | gitleaks 91 commits clean; semgrep 1 accepted MEDIUM; trivy 0/0/0; audit 1 moderate dev-only; shellcheck 20 clean |
| Known issues | 55 entries: 8 owner, 23 open engineering, 6 scheduled, 18 accepted |

## 0. Brand hostname correction (2026-12-11, this session)

The owner created `pargal.ahmedsaleh.pro` in Cloudflare (proxied CNAME → tunnel
`bf47c098-cde7-4bd5-b194-7fb731600a28`, the same tunnel as bergel) and it returned 404 because the
connector's ingress rules did not know the name. The Arabic brand was ruled: short form in the UI
and logo, full Arabic form in legal documents, English unchanged.

| Item | State |
|---|---|
| `pargal.ahmedsaleh.pro` | **200**, 5,436 B, `<title>Dr. Pargal Academy</title>`; canonical |
| `bergel.ahmedsaleh.pro` | **200**, unchanged; transition alias; retire only after the new site launch |
| Ingress | `pargal` added to `/etc/cloudflared/bergel-ingress.yml`, origin `127.0.0.1:8080`; unit restarted 08:37:24Z, 4 QUIC connections |
| Admin guard | `pargal` `/admin` → 404 at the connector (Access app is bound to bergel's host+path); bergel `/admin/` still 302 to Access |
| Record | `AGENTS.md` ruling 10 + identity; `docs/STATE.md` P-E, brand section, O-1; this handover |
| Open item | **O-1 closed 2026-12-11** — short form `د. برجل اكاديمي`; full form `أكاديمية الدكتور برجل`; `بارجال` rejected |

**Evidence.** `curl` 200 on both hostnames; origin bodies identical for both `Host` headers
(`sha256 311bc3c8…`); `/og.png`, `/v1/releases`, `/v1/catalog/courses`, `/assets/index-CMk1Hcsa.js`
200 on pargal; edge certificate SAN `*.ahmedsaleh.pro` valid to 2027-01-15; tunnel healthy with 4
connections.

**Rollback.** Config backup `/root/.hermes/backups/bergel-ingress.yml.bak-20261211T083705Z`
(sha256 `1cc24cc9…`); restore it and restart `bergel-ingress` (removes the pargal route; bergel is
untouched by the rollback).

**Not done, deliberately.** The site repository (the separate project that serves the design foundation) still emits `canonical` and
`og:url` = `https://bergel.ahmedsaleh.pro/` and the Arabic copy `د. برجل أكاديمي`; that is a change
in a separate project. No Access application was created for pargal; `/admin` is denied instead.
No other hostname, project, unit, or DNS record was touched.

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

1. Owner opens **D1 (design phase)**: brand, style, design system, admin information architecture.
   D1 is design only — no backend change, no runtime deploy.
2. After D1 approval, Increment 6 (admin dashboard) starts; it also closes KI-52/KI-53.
3. Brevo remains the standing owner delivery item; the offline copies remain owner actions.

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
| Brand hostname: `pargal` canonical, `bergel` transition alias, `/admin` denied at the connector | `b71a6a69-c7d3-43bc-ab40-c7b530140787` | completed |
| Arabic brand ruling; O-1 closed with the ruled forms | `fa1d1f87-ee4a-4e58-99dd-038721669567` | completed |
| Gate merged as `f712f18`; no waiver; Increment 11 authorized | `30af3017-5934-4c1d-ac76-d17cb0bbbf7d` | completed |
| Increment 11 merged `3c8efe3`, deployed `staging-2026.12.11.2`, sealed probe delivered, acceptance effective | `68c43e27-59b9-4a89-9817-dd4551689bc1` | completed |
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
