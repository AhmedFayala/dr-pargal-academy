# Increment 8 verification — backups and restore drill

**Date:** 2026-12-11 (Africa/Cairo)
**Branch:** `infra/phase1-increment8-backups` (PR #22, merged as `fee7e2764851d729413fa1244f7c3a6cfb7a46f1`)
**Decision records:** ADR-0009 (contract), ADR-0020 (implementation)
**Runtime host:** `myai`; staging stack `drpargal-stg`; R2 `dpa-backup`

## 1. What was delivered

| Artifact | Purpose |
|---|---|
| `infra/backup/backup-staging.sh` | `pg_dump --format=custom` every 6 h from the running PostgreSQL 18.7 container; restic snapshot `staging-db` to R2 `dpa-backup`; retention; status signal |
| `infra/backup/git-bundle.sh` | daily verified `git bundle --all` of `/srv/drpargal/staging/repo`; restic snapshot `git-bundle` |
| `infra/backup/restore-drill.sh` | acceptance test: forced backup, scratch restore, per-table row counts and checksums, RLS policy parity, `restic check` + `--read-data`, corrupted-dump negative test, RTO receipt |
| `infra/backup/backup-age.sh` | age signal; exits non-zero past 7 h (25,200 s) |
| `infra/backup/provision-backup-secrets.py` | idempotent secret store + restic repository provisioning |
| `infra/backup/install-backup-units.sh` | installs runtime scripts/units, enables timers |
| `infra/systemd/drpargal-backup.{service,timer}` | 6-hourly job, `Persistent=true` |
| `infra/systemd/drpargal-gitbundle.{service,timer}` | daily job, `Persistent=true` |
| `scripts/backup-guard.sh` | static invariants in `pnpm check` and CI `verify` |
| `scripts/verify-state.sh` | now reports the real staging deploy state and backup age |

Installed runtime copies match the repository byte-for-byte:

```
dccfdd62…  /usr/local/sbin/drpargal-backup        == infra/backup/backup-staging.sh
104509e1…  /usr/local/sbin/drpargal-gitbundle     == infra/backup/git-bundle.sh
bf129516…  /usr/local/sbin/drpargal-restore-drill == infra/backup/restore-drill.sh
a7bfe1cf…  /usr/local/sbin/drpargal-backup-age    == infra/backup/backup-age.sh
```

## 2. Secret custody

| File | Mode | Contents |
|---|---|---|
| `/etc/dr-pargal/secrets/backup.env` | 0600 | R2 S3 key id/secret, restic repository URL, password-file path |
| `/etc/dr-pargal/secrets/restic-password` | 0600 | 48-character restic repository password (generated once) |

Every `staging-db` snapshot includes `/etc/dr-pargal` (DB role passwords, DSNs, rate-limit pepper,
token signing keys, the encrypted release keystore) inside the restic encryption. No secret value
appears in the repository, a log, a receipt, or the PR. An **offline copy of the restic password is
an owner action**; without one, total host loss makes the repository unreadable.

## 3. First backup and the age signal

Forced through the unit (`systemctl start drpargal-backup.service`): 9 s wall clock, snapshot
`a6bd14c9`, dump 92,688 bytes, 19 tables, database 9,361,087 bytes. `status.json` records
`last_success_epoch`, `snapshot_id`, `dump_sha256`, duration, table count, and the retention policy;
a failure records `last_failure_*` without erasing the last success. `drpargal-backup-age` printed
`backup_age_seconds=10 status=OK` at the time of check.

## 4. Retention — and the grouping defect it exposed

Policy: `--keep-last 7 --keep-weekly 4 --keep-monthly 6 --prune`. First attempt applied restic's
default grouping (host+paths); because every snapshot carries a per-run dump filename, each
snapshot formed its own group and **nothing was ever pruned** (8 snapshots after "keep 7"). Fix:
`--group-by ''` so the policy applies to one set. Live proof after the fix:

```
Applying Policy: keep 7 latest, 4 weekly, 6 monthly snapshots
keep 8 snapshots:
remove 1 snapshots:
```

Steady state is 8 while the weekly/monthly buckets fill: the 7 newest plus restic's documented
"keep the oldest" safety when fewer weeks/months exist than requested. A separate probe
(`--keep-last 3 --dry-run`) removed 5 of 8 (`keep 3, remove 5`), proving the policy binds to the
whole set. Snapshots share content; the repository deduplicates them.

## 5. Daily git bundle

`systemctl start drpargal-gitbundle.service`: `git bundle --all` verified, 708,583 bytes, HEAD
`422b5d02…` (the deployed staging tag commit), restic snapshot `git-bundle`. Four bundle snapshots
exist from the session runs; retention `--keep-daily 7 --keep-weekly 4 --keep-monthly 6`.

## 6. Restore drill — acceptance result

Receipt: `/srv/drpargal/backup/receipts/drill-20261211T054059Z.json`
(full per-table list inside). Drill run: 23.5 s total.

| Measure | Value |
|---|---|
| Forced backup snapshot | `497e4e7b` (dump `cd39d836…`, 92,688 bytes) |
| Snapshot fetch from R2 (`restic restore`) | 2,015 ms |
| `pg_restore` into scratch database | 272 ms |
| Verification (19 tables + policies) | 4,169 ms |
| Total drill | 23,315 ms |
| RTO bound / result | 14,400 s / **PASS** (23.5 s) |
| Tables compared | 19 / 19 match |
| Rows compared | 5 total (staging is a fresh environment) |
| Content comparison | `md5(string_agg(t::text ORDER BY t::text))` per table, all equal |
| RLS policies | 24 source / 24 restored |
| Secrets restored from snapshot | yes; restored `staging.env` SHA-256 equals live |
| `restic check` | `no errors were found` (2,578 ms) |
| `restic check --read-data` | `no errors were found`, 10/10 packs (2,625 ms) |
| Corrupted-dump negative test | rejected: `pg_restore: error: could not read from input file: end of file` |
| Scratch databases after drill | none (`dpa_drill_*` count = 0) |

The live database is only read by the drill; scratch databases are created and dropped inside the
staging cluster, and only `dpa_drill_*` names are targeted.

## 7. Timer persistence

| Property | backup timer | bundle timer |
|---|---|---|
| `systemctl is-enabled` | enabled | enabled |
| `Persistent` | yes | yes |
| `WantedBy` | `timers.target` | `timers.target` |
| OnCalendar | `00/6:15:00 UTC` | `03:30:00 UTC` |

Empirical catch-up test (the stamp file stores the last trigger in its **mtime** on systemd 259):
both timers were stopped, their stamp mtimes set to 2026-12-10 00:00 UTC, then started. Both
services were triggered at activation (07:37:23 EET) and completed:

```
07:37:34 git_bundle_ok snapshot=5c80af8f duration_s=11
07:37:36 backup_ok snapshot=4b2476e6 duration_s=12
```

The simultaneous trigger exposed a real concurrency defect: two `restic` prunes raced for the
repository's exclusive lock and the backup run failed with exit 11. Fix: all restic calls in the
three scripts run under `flock -w 1800` on a shared lock file. Re-test with both timers started
together: both jobs succeeded (above), serialized. A **full host reboot was not performed** (other
projects share the host); boot behaviour rests on `enabled` + `timers.target` membership, and
catch-up was proven by the activation test rather than a power cycle.

## 8. R2 usage against the 10 GB free tier

Measured 2026-12-11 05:41 UTC by S3 `ListObjectsV2` (instantaneous bytes, not the billing
GB-month average):

| Bucket | Objects | Bytes | Size |
|---|---|---|---|
| `dpa-backup` (this increment) | 25 | 873,925 | 0.83 MiB |
| `dpa-artifacts` | 302 | 613,729,748 | 585.30 MiB |
| `dpa-media` | 0 | 0 | 0 |
| `dpa-sources` | 4 | 131,072,009 | 125.00 MiB |
| `hermes-vps-backups` (other project) | 272 | 3,716,185,652 | 3,544.03 MiB |
| **Account total** | **603** | **4,461,861,334** | **4.1554 GiB** |

Account usage is **41.55 %** of the 10 GiB free tier (10,737,418,240 bytes); **58.45 % headroom**.
The backup repository alone is 0.008 % of the tier. Restic repository content is 854,827 bytes raw
across 12 snapshots (deduplicated, 97 blobs). At the current 6-hour cadence and a ~93 KB dump, the
backup footprint grows by kilobytes per snapshot and remains negligible; billing uses GB-month
averaging, so the instantaneous number is an upper-bound-style reading, not an invoice.

## 9. `verify-state.sh` fix

Before: `deployed: none (Phase 0)` while staging was live. Now it reports the real state:

```
deployed_tag: staging-2026.12.10.4
deployed_commit: 422b5d027e00f112061dbfa5a8db9d48336867c8
deploy_receipt: /srv/drpargal/staging/receipts/20261210T214143Z-staging-2026.12.10.4.json
deploy_health: live=200 ready=200
unit_drpargal-stg: active=active enabled=enabled
unit_drpargal-stg-tunnel: active=active enabled=enabled
loopback_live: 200
loopback_ready: 200
last_backup: 2026-12-11T05:41:07Z (Ns ago)
last_snapshot: 497e4e7b
```

It degrades to `deployed: not on this host` when `/srv/drpargal/staging/current` is absent (CI),
and it reads backup status when present.

## 10. Static scans (bounded)

| Scan | Caps | Result |
|---|---|---|
| gitleaks 8.30.1 | full history, `--redact`, 120 s | 73 commits, no leaks |
| semgrep 1.182.1 `p/ci` | 180 s wall, `--timeout 120`, `--max-memory 2048`, excludes node_modules/graphify-out/.git/dist/.turbo | 1 pre-existing accepted finding (`pnpm minimumReleaseAge` 1440 vs 10080, Increment 2); 0 findings in changed files |
| trivy 0.76.1 fs | `--timeout 10m`, HIGH/CRITICAL, excludes node_modules/.git/graphify-out/.turbo/dist | 0 vulnerabilities, 0 misconfigurations |
| shellcheck | `-x` on all new/changed shell scripts | no warnings after fixes (two info-level notes addressed) |

No dynamic pentest: not authorized for this round (L-09).

## 11. Tests and gates

- `pnpm check` exit 0 (naming, docs, staging, backup guards; contracts; build; boundaries; typecheck; lint; tests).
- **186 tests / 24 files**, 0 failed (api 61, contracts 29, db 23, contracts-gen 17, core 15, config 12, worker 12, guards 7, i18n 6, design-tokens 4).
- `bash scripts/backup-guard.sh` — all assertions PASS (artifacts, format, target, secret store, retention incl. `--group-by ''`, bundle verify, timer persistence, drill assertions, wiring, no cron, no hard-coded secret).
- CI `verify` runs the same guard; `security` runs gitleaks + SBOM.

## 12. Graphify

| | Nodes | Links | Build |
|---|---|---|---|
| Before | 1,582 | 2,585 | `5c6fdbc` |
| After | 1,631 | 2,656 | working tree on the branch, 11 files re-extracted |

Pre-change queries ran before the first edit (systemd/backup and verify-state questions; graded
shallow/truncated at the chosen budgets). Post-change queries resolve the new nodes
(`restic_rl()`, `backup-staging.sh`, `verify-state.sh`) and are graded complete for the
verify-state question. `graphify-out/` is gitignored, so no generated graph is committed.

## 13. Other projects untouched

No foreign container, unit, volume, network, or firewall rule was started, stopped, or modified.
`bergel-*` containers kept their 2–4 week uptimes; `drpargal-dev-postgres-1` stayed up 12 h;
`drpargal-stg-*` stayed up 8 h. Only new `drpargal-*` units were installed. UFW was not touched;
no listener was added (backup jobs are outbound only).

## 14. Not verified

- **Host reboot** was not performed; timer boot behaviour is proven by `enabled` + `timers.target` membership and an activation catch-up test, not by a power cycle.
- **Offline restic-password copy** is an owner action; the host copy is the only copy today.
- **Restore to a different host/cluster** was not exercised; the drill restores into a scratch database in the staging cluster.
- **R2 billing** (GB-month average) was not read from the invoice; the numbers are instantaneous object bytes.
- **Long-horizon retention** (weekly/monthly buckets over months) has not elapsed; only the grouping fix and a live prune were proven.
- **Owner interactive staging login**, Brevo/SPF-DKIM-DMARC, Strix static review, K1/K3 legs remain open from prior increments (unchanged).
- The first concurrency-collision failure (05:36:12Z, exit 11) is recorded in `status.json` as history; the fixed path succeeded twice under simultaneous triggers afterwards.

## 15. Evidence paths

- Receipt: `/srv/drpargal/backup/receipts/drill-20261211T054059Z.json`
- Status signal: `/var/lib/dr-pargal-backup/status.json`
- Installed scripts: `/usr/local/sbin/drpargal-{backup,gitbundle,restore-drill,backup-age}`
- Units: `/etc/systemd/system/drpargal-{backup,gitbundle}.{service,timer}`
- Repository: `s3://dpa-backup` (restic), snapshots `staging-db` × 8, `git-bundle` × 4 at close
