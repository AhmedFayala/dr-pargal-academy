# Phase 0 Baseline — Host Load and Disk Floor

**Date:** 2026-12-10 (Africa/Cairo)
**Host:** MyAi
**Status:** in progress; final numbers appended after the frozen-stack measurement.

## Disk

| Metric | Value |
|---|---|
| Root filesystem | `/dev/mapper/hk-root`, ext4, 156 GiB |
| Used | 74 GiB (49%) |
| Free | 77 GiB |
| Warning floor | 70% used / 30% free (~46 GiB) |
| Critical floor | 80% used / 20% free (~31 GiB) |

## Load

| Metric | Value |
|---|---|
| Load average | 0.29 / 0.29 / 0.24 |
| RAM used | 2,957 MiB of 15,430 MiB |
| RAM available | 12,472 MiB |
| Swap used | 207 MiB of 4,095 MiB |
| Running systemd services | 31 |
| Docker containers | 7 |
| Docker images | 18 (9 active, 9 inactive; 15.4 GB, 11.4 GB reclaimable) |
| TCP listeners | 28 = 26 loopback + 2 SSH |

## Frozen-stack measurement

The `bergel-*` stack is foreign scope and was observed read-only. Its resident load is part of the baseline; it was not stopped or changed.

| Container | Image | Status |
|---|---|---|
| bergel-web | nginx:1.30.7-alpine | Up |
| bergel-api-gw | envoyproxy/envoy:v1.39.6 | Up |
| bergel-auth | supabase/gotrue:v2.197.0 | Up (healthy) |
| bergel-rest | postgrest/postgrest:v14.18 | Up (healthy) |
| bergel-studio | supabase/studio:2026.11.13 | Up (healthy) |
| bergel-postgres | supabase/postgres:17.11.0.019 | Up (healthy) |
| bergel-meta | supabase/postgres-meta:v0.100.0 | Up (healthy) |

## Post-test idle baseline

Measured 2026-12-10 15:57 EET after stopping the emulator, Metro, and Gradle, with the frozen stack running:

| Metric | Value |
|---|---|
| Load average | 1.21 / 4.12 / 5.43 |
| RAM used / available | 1,976 MiB / 13,454 MiB |
| Swap used | 1,364 MiB |
| Root disk | 77 GiB used, 74 GiB free (52%) |
| systemd services | 31 |
| Docker containers | 7 |
| TCP listeners | 28 = 26 loopback + 2 SSH |
| Frozen-stack memory | ~133 MB across 7 containers |

The swap use is build/test residue, not application behavior; watch it in Phase 1.

## Disk alert

The disk guard is `infra/scripts/disk-guard.sh`, installed as `/usr/local/sbin/drpargal-disk-guard` with `drpargal-disk-guard.service` and `.timer` every 15 minutes. It warns at 70% used and marks critical at 80% used, writing to the journal and `/srv/dr-pargal/ALERT_DISK`.

**Installed and tested 2026-12-10:** normal run reported `level=OK used=52% free=73G`; a forced `DPA_DISK_TEST_PERCENT=85` run wrote `ALERT_DISK` with `level=CRITICAL`; a normal re-run cleared it. Timer next run is scheduled. External notification is Phase 1.
