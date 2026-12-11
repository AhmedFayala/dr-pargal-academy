# Session Handover — Increment 8 merged, Increment 9 next

**Date:** 2026-12-11, Increment 8 merge close (Africa/Cairo).
**State of the board:** Increment 8 is merged to `main` as `fee7e2764851d729413fa1244f7c3a6cfb7a46f1` via PR #22 (squash, owner-approved 2026-12-11). `main` checks are green on that SHA. The feature branch is deleted. Staging remains deployed from tag `staging-2026.12.10.4` and is healthy; the backup timers are active.
**Next session starts with:** the cold start, then **Increment 9** — monitoring and email alerting.

| Item | State |
|---|---|
| Merge | `fee7e27` (PR #22, squash, owner-approved; PR head `b7d2858` green on verify/security/analyze/CodeQL) |
| Branch | `infra/phase1-increment8-backups`, merged and deleted |
| `main` | `fee7e27`; verify, security, analyze, CodeQL green on the merge commit |
| Deployed tag | `staging-2026.12.10.4` = `422b5d027e00f112061dbfa5a8db9d48336867c8` (unchanged; Increment 8 changed no application code) |
| Staging | units active/enabled; loopback live/ready 200; four containers healthy |
| Backup timers | `drpargal-backup.timer` 00/6:15 UTC, `drpargal-gitbundle.timer` 03:30 UTC, both active and `Persistent=true` |
| Full gate | `pnpm check` exit 0; 186 tests / 24 files |
| Evidence | `docs/verification/INCREMENT-8.md`; receipt `/srv/drpargal/backup/receipts/drill-20261211T054059Z.json` |

## 1. What Increment 8 delivered

- 6-hourly `pg_dump --format=custom` from the running PostgreSQL 18.7 container, restic snapshot
  `staging-db` to R2 `dpa-backup`, retention 7 six-hourly / 4 weekly / 6 monthly, secrets
  (`/etc/dr-pargal`) inside the encrypted snapshot.
- Daily verified `git bundle --all` of the deployed checkout, restic snapshot `git-bundle`.
- `drpargal-backup.timer` and `drpargal-gitbundle.timer`, both `Persistent=true` and enabled.
- Shared `flock` around every restic call; retention applies to one snapshot set with
  `--group-by ''`.
- `restore-drill.sh`: forced backup, scratch-DB restore, per-table counts and checksums, RLS policy
  parity, `restic check` + `--read-data`, corrupted-dump negative test, 4-hour RTO receipt.
- `scripts/backup-guard.sh` in `pnpm check` and CI; `scripts/verify-state.sh` reports the real
  staging deploy state and backup age.

## 2. Measured evidence (summary)

| Evidence | Value |
|---|---|
| Forced backup | snapshot `497e4e7b`, dump 92,688 B, 8–9 s |
| Snapshot inventory | 8 `staging-db`, 4 `git-bundle`; deduplicated repo 854,827 B / 97 blobs |
| Restore drill | 23.5 s total vs 14,400 s RTO; fetch 2.0 s, restore 0.27 s, verify 4.2 s |
| Data equality | 19/19 tables, row counts + `md5(string_agg(t::text))` equal; 5 rows total |
| RLS parity | 24 source / 24 restored |
| Secrets | restored from snapshot; `staging.env` SHA-256 equals live |
| `restic check` / `--read-data` | both `no errors were found` (10/10 packs) |
| Corrupted dump | rejected (`could not read from input file: end of file`) |
| Retention | live `remove 1 snapshots` per run; steady 8 (7 latest + oldest safety) |
| Timer catch-up | both timers triggered on activation with backdated stamp; both jobs succeeded |
| R2 usage | account 4.46 GB = 41.55 % of 10 GiB; `dpa-backup` 0.83 MiB |
| Static scans | gitleaks clean (73 commits); semgrep 1 pre-existing accepted; trivy 0/0 |
| Tests | 186 / 24 files; backup-guard PASS |

## 3. Open items

| Item | State |
|---|---|
| Owner PR approval | Granted; PR #22 merged as `fee7e27` |
| Offline restic-password copy | **Owner action**; host copy is the only copy today |
| Two offline signing-key copies | **Owner action** before APK signing |
| Full host reboot | Not performed; timer proof is enablement + activation catch-up |
| Brevo + SPF/DKIM/DMARC | Out of scope; still open |
| Strix static review | Owed at Increment 10 |
| K1 Egyptian leg / K3 physical leg | Still blocked |
| Docker image/cache growth | Unchanged; no prune authorized |

## 4. Exact next action

1. Cold start: `AGENTS.md`, `STATE.md`, this handover, ADR index, `verify-state.sh`, bank recall.
2. Increment 9 begins in a fresh session: monitoring and email alerting, per ADR-0009 and P-C.
   The backup-age signal already exists (`drpargal-backup-age`, `status.json`); consume it, do not
   duplicate it.
3. Keep staging healthy; no production launch, no public student ingress, no payment charging.

## 5. Gates for later increments

- **Backup schedule:** systemd only; never cron, never a Hermes background process.
- **Restic:** every invocation under the shared `flock`; retention always `--group-by ''`.
- **Secrets:** `/etc/dr-pargal` inside the encrypted snapshot; `backup.env` and `restic-password`
  are 0600 and never printed or committed.
- **Drill:** `restore-drill.sh` is the acceptance test; row-count + checksum equality and a
  corrupted-dump rejection are required.
- **Staging deploy:** annotated tag only; `deploy-staging.sh` refuses lightweight tags.
- **Ingress:** one tunnel per exposure; Access before DNS.
- **Health:** liveness never depends on Postgres; readiness is a bounded DB probe.
- **Session context:** end sessions at 350k–450k.

## 6. Things that must not be re-litigated

- Backups run as host systemd oneshots, not a sidecar container; production must not depend on Hermes.
- Restic is the only encryption/retention layer; no rclone/age pipeline.
- Retention is 7 six-hourly / 4 weekly / 6 monthly, applied to one snapshot set.
- The secret store travels inside the encrypted repository; the restic password is host-side with
  an owner offline copy.
- Backend first, completely; the admin dashboard follows D1.
- No production launch, public student ingress, or payment charging in Phase 1.
- Public repository; no secrets, student data, course content, or license file.
- Owner approval for `infra/`, `.github/workflows/`, ADRs, and security docs.

## 7. Memory bank index

Retained in the `hermes-myai` bank under `project:dr-pargal-academy` before stopping (one fact
per call, confirmed with `get_operation`):

| Card | operation_id |
|---|---|
| Increment 8 branch, PR #22, main/staging state | `5fdefe6b-2f1a-4872-9d47-d2001872f440` |
| Backup runtime: units, timers, restic repo, retention | `b3088408-14c7-47a7-8ee2-53e4cc25e2a7` |
| Drill receipt and measured restore evidence | `4a1f86f7-1249-489b-8f5d-8cb1773ecabd` |
| R2 usage and free-tier headroom | `1d15094c-e37d-478f-9e79-04b01cd8be7c` |
| Concurrency, retention grouping, verify-state fixes | `67b29e1d-44b1-4d9f-adf9-0f88764686c5` |
| Increment 8 merged as `fee7e27` via PR #22; main green; Increment 9 next | `28729ed2-80d5-4b19-9c7f-e4eb770a7938` |

## 8. Cold-start checklist

- [ ] Read AGENTS, STATE, this handover, ADR index.
- [ ] `bash scripts/verify-state.sh` passes and shows the real staging tag, health, and backup age.
- [ ] Bank recall returns the current project facts.
- [ ] Confirm `main` is `fee7e27` and no PR is open.
- [ ] Situation report covers phase, deployed SHA, health, migration count, decisions, backup,
      issues, next action, signing fingerprint, storage bucket.
- [ ] No fact is accepted from conversation alone.

## 9. Known issues

- Backup retention keeps one extra oldest snapshot while weekly/monthly buckets fill.
- The 05:36:12Z lock-collision failure remains in `status.json` history; alert on
  `last_success_epoch`, not `last_failure_epoch`.
- A full host reboot was not performed; timer persistence is enablement + activation catch-up.
- The offline restic-password copy is outstanding (owner action).
- Existing Increment 1–7 issues remain: owner interactive Access login unverified, Brevo/SPF open,
  staging image IDs non-reproducible, admin step-up at Increment 6, reconciliation manual, Strix
  blocked, K1/K3 legs blocked, docker reclaimable space unpruned.
