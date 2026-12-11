# Session Handover — Increment 9 delivered as PR #24, awaiting owner approval

**Date:** 2026-12-11, Increment 9 close (Africa/Cairo).
**State of the board:** Increment 9 (monitoring and email alerting) is on `feat/phase1-increment9-monitoring`
as **PR #24**, open for owner approval. Nothing is merged; `main` remains `ee5e7c92b9184b71cbe0f3ed9961ccf4f05045ce`.
Staging is healthy on tag `staging-2026.12.10.4`; the two backup timers and the two new monitoring
timers are active.
**Next session starts with:** the cold start, then whatever the owner decides on PR #24.

| Item | State |
|---|---|
| PR | **#24**, head `feat/phase1-increment9-monitoring`, open; owner approval required (`infra/`, `.github/workflows/`, `docs/adr/`, `scripts/`) |
| `main` | `ee5e7c9` (Increment 8 close-out); no merge of Increment 9 |
| Deployed tag | `staging-2026.12.10.4` = `422b5d02…` (unchanged; Increment 9 is PR-only) |
| Staging | units active/enabled; loopback live/ready 200; Access gate 302 on every public path |
| Backup timers | `drpargal-backup.timer` 00/6:15 UTC, `drpargal-gitbundle.timer` 03:30 UTC, active, `Persistent=true` |
| Monitor timers | `drpargal-monitor.timer` every 2 min; `drpargal-reconcile.timer` 04:15 UTC; both active, `Persistent=true` |
| Full gate | `pnpm check` exit 0; **228 tests / 28 files**; `monitor-guard.sh` 46 assertions PASS |
| Evidence | `docs/verification/INCREMENT-9.md`; ADR-0021 |

## 1. What Increment 9 delivers (on the branch)

- Shared JSON logger + two-sided redaction in `packages/core/src/log.ts`; request-ID middleware at
  the API boundary; the response header, the request log line, and the error log line share one ID.
- `json-file` rotation 10 MB × 3 on all five staging services (ADR-0009).
- `drpargal-monitor`: eight signals (api_live, api_ready, disk, memory, queue_age, backup_age,
  tunnel, auth_rejections), three consecutive failures open exactly one alert, one success sends one
  recovery, six-hour re-notification, state and ledger under `/var/lib/drpargal-monitor` (0600).
- `drpargal-reconcile`: daily reconciliation through the existing CLI; DSN by environment name only;
  mismatch raises a monitor alert.
- Brevo transactional transport for the outbox worker, selecting `log` by default and `brevo` only
  when configured; email copy renders from the `ar`/`en` i18n catalogs.
- `scripts/monitor-guard.sh` in `pnpm check` and CI.

## 2. Measured evidence (summary)

| Evidence | Value |
|---|---|
| Live signals | 8/8 healthy: disk 55.7 %, memory 9,600 MB, queue 0 s, backup 1,985 s, tunnel active + 302, rejections 0 |
| Forced failures | all 8 signals: 3 failures → one alert, recovery → one notice (`forced-failures.txt`) |
| Tunnel | real unit stop → inactive failures → restart → `active`, public `302`, recovery |
| Email leg | loopback receiver: 3rd failure `email=sent`, recovery `email=sent`, key in header only, ledger clean |
| Reconciliation | live `ok:true`, six checks 0 failures, exit 0 |
| Tests | 228 / 28 files, 0 failed (api 67, worker 32, contracts 29, core 28, db 23, contracts-gen 17, config 12, i18n 9, guards 7, design-tokens 4) |
| Static scans | gitleaks 78 commits clean; semgrep 1 pre-existing accepted; trivy 0/0; shellcheck clean |
| Graphify | 1,631 → 1,781 nodes; 2,656 → 2,973 links; 25 files re-extracted |
| Installed binaries | `4221113d…` monitor, `95034710…` reconcile; both match the repo |

## 3. Open items

| Item | State |
|---|---|
| **PR #24 owner approval** | **Outstanding — the only gate before merge** |
| **Brevo account/API key** | **Owner action**; blocks live alert delivery and DNS authentication |
| SPF/DKIM/DMARC | Unpublished for Brevo; DMARC already `p=quarantine`; close-out in `INCREMENT-9.md` §9 |
| Staging redeploy | Owed after merge (annotated tag) so the logging middleware and worker transport selection go live |
| Offline restic-password copy | Owner action; host copy is the only copy |
| Two offline signing-key copies | Owner action before APK signing |
| Full host reboot | Not performed; timer proof is enablement + `Persistent=true` |
| Strix static review | Owed at Increment 10 |
| K1 Egyptian leg / K3 physical leg | Still blocked |
| Dependabot PR #12 | Open since before this increment; not merged here |

## 4. Exact next action

1. Cold start: `AGENTS.md`, `STATE.md`, this handover, ADR index, `verify-state.sh`, bank recall.
2. Owner reviews PR #24. If approved, merge (owner approval is required — not a docs/CI-only PR).
3. First commit of Increment 10: Brevo key → live send to the private destination, DNS records,
   `dkim=pass`/`spf=pass` proof, `DPA_EMAIL_TRANSPORT=brevo`.
4. Then deploy staging from an annotated tag and confirm the request log line appears in
   `docker logs drpargal-stg-api-1`.
5. Increment 10 is the Phase 1 exit gate; the Strix static review is owed there.

## 5. Gates for later increments

- **Monitoring:** systemd timers only; never cron, never a Hermes background process.
- **Alert channel:** destination only in `/etc/dr-pargal/secrets/alert.env` (0600); never in the
  repository, a log, an alert body, or a receipt.
- **Alert on rate, not events:** `auth_rejections` counts distinct subjects per 15-minute window.
- **Redaction:** every operational line goes through `createLogger`; never log headers, bodies, or
  query strings.
- **Reconciliation:** DSN through the process environment only (`docker exec -e NAME`), never argv.
- **Tunnel probe:** do not follow redirects; the Access login page answers 200 with a dead origin.
- **Session context:** end sessions at 350k–450k.

## 6. Things that must not be re-litigated

- Backend first, completely; the admin dashboard follows D1.
- No production launch, public student ingress, or payment charging in Phase 1.
- Public repository; no secrets, student data, course content, or license file.
- Owner approval for `infra/`, `.github/workflows/`, ADRs, and security docs.
- Alert destination is private; local journal + ledger is the backup channel (P-C).
- Transactional email copy lives in the i18n catalogs; `services → @dr-pargal/i18n` is allowed,
  `services → design-tokens` is not (ADR-0021 item 10).
- The monitor reads the database as the container superuser over the local socket; no dedicated
  monitoring credential (rejected alternative recorded).

## 7. Memory bank index

Retained in the `hermes-myai` bank under `project:dr-pargal-academy` (one fact per call, confirmed
with `get_operation`):

| Card | document_id | operation_id |
|---|---|---|
| Increment 9 delivered as PR #24; gate and test counts | `4d29a72935104df7` | `d759a4a1-5e9c-4e58-a5fc-13e862fdf2e2` |
| Monitor runtime: units, 8 signals, thresholds, state paths | `7b4fe68003b410a6` | `1cc4b0c8-e59b-45cd-93a2-0aa4e565d431` |
| Email transport: Brevo, env selection, sealed alert.env, i18n templates | `74eef9199616bb3b` | `bc54face-9cb0-4d29-bf71-50a7c925ee35` |
| Brevo unprovisioned; DNS state and blocked evidence | `7e10fa1ed7718620` | `9900c46f-14d4-4dcd-9061-5985e73f90c3` |
| Access-redirect false healthy; `_NoRedirect` fix | `c454c55536696c38` | `b58e0747-ce81-4601-aa7e-6944d6fd440b` |
| Boundary amendment: services may import i18n | `910e259ee44c875a` | `5308c810-cc16-4714-8499-d974a2c8d581` |

## 8. Cold-start checklist

- [ ] Read AGENTS, STATE, this handover, ADR index.
- [ ] `bash scripts/verify-state.sh` passes and shows the staging tag, health, and backup age.
- [ ] `systemctl list-timers 'drpargal-*'` shows five timers (backup, gitbundle, disk-guard, monitor, reconcile).
- [ ] Bank recall returns the current project facts.
- [ ] Confirm `main` is `ee5e7c9` and whether PR #24 is still open.
- [ ] Situation report covers phase, deployed SHA, health, migration count, decisions, backup,
      issues, next action, signing fingerprint, storage bucket.
- [ ] No fact is accepted from conversation alone.

## 9. Known issues

- Brevo live delivery and SPF/DKIM/DMARC are unverified; the monitor records `email=absent`.
- Staging still runs the pre-Increment-9 image; the logging middleware is not live there.
- The tunnel signal accepts an Access `302` (no service token); origin health rests on `api_ready`.
- The outbox carries no locale, so email renders `DEFAULT_LOCALE`; the Arabic catalog is unused.
- `status.json` retains the 05:36:12Z lock-collision failure as history; alert on `last_success_epoch`.
- The offline restic-password copy, the two offline signing-key copies, Strix at Increment 10, and
  the K1/K3 legs remain open from prior increments.
