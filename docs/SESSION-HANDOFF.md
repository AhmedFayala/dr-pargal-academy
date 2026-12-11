# Session Handover — Increment 9 merged, Increment 10 next

**Date:** 2026-12-11, Increment 9 merge close (Africa/Cairo).
**State of the board:** Increment 9 (monitoring and email alerting) is merged to `main` as
`eebc7bf5985928eec68ac01865f0b4043049df92` via PR #24 (squash, owner-approved 2026-12-11;
ruleset bypass used and recorded). `main` checks are green on that SHA. The feature branch is
deleted. Staging remains deployed from tag `staging-2026.12.10.4` and is healthy; all five
`drpargal-*` timers are active.
**Next session starts with:** the cold start, then **Increment 10** — the Phase 1 exit gate.

| Item | State |
|---|---|
| Merge | `eebc7bf` (PR #24, squash, owner-approved; head `96c1aaf` green on verify/security/analyze/CodeQL) |
| Branch | `feat/phase1-increment9-monitoring`, merged and deleted |
| `main` | `eebc7bf`; verify, security, analyze, CodeQL green on the merge commit |
| Deployed tag | `staging-2026.12.10.4` = `422b5d02…` (unchanged; Increment 9 is not deployed yet) |
| Staging | units active/enabled; loopback live/ready 200; Access gate 302 |
| Timers | backup, gitbundle, disk-guard, monitor (2 min), reconcile (04:15 UTC) — all active |
| Full gate | `pnpm check` exit 0; **228 tests / 28 files**; `monitor-guard.sh` 46 assertions |
| Evidence | `docs/verification/INCREMENT-9.md`; ADR-0021 |

## 1. What Increment 9 delivered

- Shared JSON logger + two-sided redaction (`packages/core`); request-ID middleware at the API
  boundary; the response header, request line, and error line share one ID.
- `json-file` rotation 10 MB × 3 on all five staging services.
- `drpargal-monitor`: eight signals, three consecutive failures open one alert, one recovery
  clears it, six-hour re-notification, 0600 state and ledger.
- `drpargal-reconcile`: daily reconciliation through the existing CLI; DSN by environment name
  only; mismatch raises a monitor alert.
- Brevo transactional transport for the outbox worker (`log` default, `brevo` opt-in) and ar/en
  email templates in the i18n catalogs.
- `scripts/monitor-guard.sh` in `pnpm check` and CI.

## 2. Measured evidence (summary)

| Evidence | Value |
|---|---|
| Live signals | 8/8 healthy: disk 55.7 %, memory 9,600 MB, queue 0 s, backup ~1,985 s, tunnel active + 302, rejections 0 |
| Forced failures | all 8 signals: 3 failures → one alert; recovery → one notice (`forced-failures.txt`) |
| Tunnel | real unit stop → failures → restart → `active`, public `302`, recovery |
| Email leg | loopback: 3rd failure `email=sent`, recovery `email=sent`, key in header only, ledger clean |
| Reconciliation | live `ok:true`, six checks 0 failures, exit 0 |
| Tests | 228 / 28 files, 0 failed (api 67, worker 32, contracts 29, core 28, db 23, contracts-gen 17, config 12, i18n 9, guards 7, design-tokens 4) |
| Static scans | gitleaks 80 commits clean; semgrep 1 pre-existing accepted; trivy 0/0; shellcheck clean |
| Graphify | 1,631 → 1,781 nodes; 2,656 → 2,973 links; 25 files re-extracted |
| Merge | `MERGEABLE`, all checks green on `96c1aaf` before the admin merge |

## 3. Owner actions

| Action | Why | When |
|---|---|---|
| **Brevo account + API key via secure entry** | Blocks live alert delivery and SPF/DKIM/DMARC | First commit of Increment 10 |
| **Offline restic-password copy** | Host copy is the only copy today | Before disaster recovery depends on it |
| **Two offline signing-key copies** | Required before APK signing | Before Phase 3 signing |

## 4. Exact next action

1. Cold start: `AGENTS.md`, `STATE.md`, this handover, ADR index, `verify-state.sh`, bank recall.
2. Increment 10 begins in a fresh session: **Phase 1 exit gate**.
3. First commit of Increment 10 on key handover: Brevo live send, DKIM/`brevo-code`/SPF records,
   `dkim=pass`/`spf=pass` evidence, `DPA_EMAIL_TRANSPORT=brevo` (`INCREMENT-9.md` §9).
4. Deploy staging from an annotated tag so the logging middleware and worker transport selection
   are live; confirm the request log line in `docker logs drpargal-stg-api-1`.
5. The Strix static review is owed at Increment 10.

## 5. Gates for later increments

- **Monitoring/alerting:** systemd timers only; destination only in
  `/etc/dr-pargal/secrets/alert.env` (0600); alert on rate, never on single events.
- **Logs:** every operational line through `createLogger`; never log headers, bodies, or queries.
- **Reconciliation:** DSN through the process environment only (`docker exec -e NAME`).
- **Tunnel probe:** never follow redirects; the Access login page answers 200 with a dead origin.
- **Backup/restic:** shared `flock`; retention `--group-by ''`; systemd only.
- **Staging deploy:** annotated tag only; `deploy-staging.sh` refuses lightweight tags.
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
| Increment 9 delivered (pre-merge card, superseded by the merge card below) | `4d29a72935104df7` | `d759a4a1-5e9c-4e58-a5fc-13e862fdf2e2` |
| Monitor runtime: units, 8 signals, thresholds, state paths | `7b4fe68003b410a6` | `1cc4b0c8-e59b-45cd-93a2-0aa4e565d431` |
| Email transport: Brevo, env selection, sealed alert.env, i18n templates | `74eef9199616bb3b` | `bc54face-9cb0-4d29-bf71-50a7c925ee35` |
| Brevo unprovisioned; DNS state and blocked evidence | `7e10fa1ed7718620` | `9900c46f-14d4-4dcd-9061-5985e73f90c3` |
| Access-redirect false healthy; `_NoRedirect` fix | `c454c55536696c38` | `b58e0747-ce81-4601-aa7e-6944d6fd440b` |
| Boundary amendment: services may import i18n | `910e259ee44c875a` | `5308c810-cc16-4714-8499-d974a2c8d581` |
| Increment 9 merged as `eebc7bf`; main green; Increment 10 next | recorded at close | recorded at close |

## 8. Cold-start checklist

- [ ] Read AGENTS, STATE, this handover, ADR index.
- [ ] `bash scripts/verify-state.sh` passes and shows the staging tag, health, and backup age.
- [ ] `systemctl list-timers 'drpargal-*'` shows five timers (backup, gitbundle, disk-guard, monitor, reconcile).
- [ ] Bank recall returns the current project facts.
- [ ] Confirm `main` is `eebc7bf` and no Increment 9 PR is open.
- [ ] Situation report covers phase, deployed SHA, health, migration count, decisions, backup,
      issues, next action, signing fingerprint, storage bucket.
- [ ] No fact is accepted from conversation alone.

## 9. Known issues

- Brevo live delivery and SPF/DKIM/DMARC are unverified; the monitor records `email=absent`.
- Staging still runs the pre-Increment-9 image; the logging middleware is not live there.
- The tunnel signal accepts an Access `302` (no service token); origin health rests on `api_ready`.
- The outbox carries no locale, so email renders `DEFAULT_LOCALE`; the Arabic catalog is unused.
- `status.json` retains the 05:36:12Z lock-collision failure as history; alert on `last_success_epoch`.
- Dependabot PR #12 is open and was not merged in this increment.
- The offline restic-password copy, the two offline signing-key copies, Strix at Increment 10, and
  the K1/K3 legs remain open from prior increments.
