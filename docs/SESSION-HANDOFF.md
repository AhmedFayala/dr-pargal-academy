# Session Handover — Increment 8 delivered, PR open for owner approval

**Date:** 2026-12-11, Increment 8 close (Africa/Cairo).
**State of the board:** Increment 8 (backups and restore drill) is delivered on `infra/phase1-increment8-backups`; PR #22 is open for owner approval. `main` remains `73e66a0`; staging remains deployed from tag `staging-2026.12.10.4` (this increment changes no application code). Increment 9 does not begin until the owner approves and merges.
**Next session starts with:** the cold start, then — only after the Increment 8 merge — **Increment 9** (monitoring and email alerting).

| Item | State |
|---|---|
| Branch | `infra/phase1-increment8-backups` |
| PR | #22 — open against `main`; owner approval required (`infra/`, `scripts/`, `.github/`, ADR) |
| `main` | `73e66a0` unchanged |
| Deployed tag | `staging-2026.12.10.4` = `422b5d027e00f112061dbfa5a8db9d48336867c8` (unchanged) |
| Staging | healthy: units active/enabled, loopback live/ready 200 |
| Backup timers | `drpargal-backup.timer` 00/6:15 UTC, `drpargal-gitbundle.timer` 03:30 UTC, both `Persistent=true`, enabled |
| Full gate | `pnpm check` exit 0; 186 tests / 24 files |
| Evidence | `docs/verification/INCREMENT-8.md`; receipt `/srv/drpargal/backup/receipts/drill-20261211T054059Z.json` |

## 1. What Increment 8 delivers

- `drpargal-backup.service`/`.timer`: `pg_dump --format=custom` from the running PostgreSQL 18.7
  container every 6 h, restic snapshot `staging-db` to R2 `dpa-backup`, retention 7 six-hourly /
  4 weekly / 6 monthly with `--prune`, status signal for Increment 9.
- `drpargal-gitbundle.service`/`.timer`: daily verified `git bundle --all` of
  `/srv/drpargal/staging/repo`, restic snapshot `git-bundle`.
- Secrets (`/etc/dr-pargal` — DB roles, DSNs, pepper, token keys, encrypted keystore, backup
  credentials) travel inside every encrypted snapshot; provisioning is idempotent
  (`infra/backup/provision-backup-secrets.py`).
- All restic calls are serialized with `flock` on one lock file after two independent timers
  raced the repository lock once (finding and fix recorded in the verification).
- `restore-drill.sh`: forced backup, restic restore, scratch-DB restore, per-table row counts and
  content checksums, RLS policy parity, `restic check` + `--read-data`, corrupted-dump negative
  test, 4-hour RTO check, JSON receipt.
- `scripts/backup-guard.sh` in `pnpm check` and the CI `verify` job; `scripts/verify-state.sh`
  now reports the real staging deploy state and backup age.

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
| Owner PR approval | **Outstanding — this session stops here** |
| Offline restic-password copy | Owner action; host copy is the only copy |
| Full host reboot | Not performed; timer boot proof is enablement + activation catch-up |
| Brevo + SPF/DKIM/DMARC | Out of scope; still open |
| Strix static review | Owed at Increment 10 |
| K1 Egyptian leg / K3 physical leg | Still blocked |
| Two offline signing-key copies | Owner action before APK signing |
| Docker image/cache growth | Unchanged; no prune authorized |

## 4. Exact next action

1. Owner reviews and approves the Increment 8 PR (protected paths: `infra/`, `scripts/`,
   `.github/workflows/`, `docs/adr/`).
2. On merge: delete `infra/phase1-increment8-backups`, record the merge commit in STATE, and begin
   Increment 9 from a fresh cold start.
3. Increment 9 consumes `/var/lib/dr-pargal-backup/status.json` and
   `drpargal-backup-age` for backup-age alerting; do not build a second signal.
4. Keep staging healthy; no production launch, no public student ingress, no payment charging.

## 5. Gates for later increments

- **Backup schedule:** systemd only; never cron, never a Hermes background process.
- **Restic:** every invocation goes through the shared `flock` lock; retention always uses
  `--group-by ''` because snapshot paths are per-run.
- **Secrets:** `/etc/dr-pargal` inside the encrypted snapshot; `backup.env` and `restic-password`
  are 0600; never print, commit, or place them in a receipt.
- **Drill:** the acceptance test is `restore-drill.sh`; a restore without row-count + checksum
  equality and a corrupted-dump rejection is not a proven restore.
- **Staging deploy:** annotated tag only; `deploy-staging.sh` refuses lightweight tags.
- **Ingress:** one tunnel per exposure; Access before DNS.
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
| Increment 8 branch, PR #22 open, main/staging unchanged | `5fdefe6b-2f1a-4872-9d47-d2001872f440` |
| Backup runtime: units, timers, restic repo, retention | `b3088408-14c7-47a7-8ee2-53e4cc25e2a7` |
| Drill receipt and measured restore evidence | `4a1f86f7-1249-489b-8f5d-8cb1773ecabd` |
| R2 usage and free-tier headroom | `1d15094c-e37d-478f-9e79-04b01cd8be7c` |
| Concurrency, retention grouping, verify-state fixes | `67b29e1d-44b1-4d9f-adf9-0f88764686c5` |

## 8. Cold-start checklist

- [ ] Read AGENTS, STATE, this handover, ADR index.
- [ ] `bash scripts/verify-state.sh` passes and shows the real staging tag, health, and backup age.
- [ ] Bank recall returns the current project facts.
- [ ] Confirm `main` and the open PR state.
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
