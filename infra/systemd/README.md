# systemd

Units delivered:

- `drpargal-stg.service` — `docker compose up -d --wait` for the staging stack on boot.
- `drpargal-stg-tunnel.service` — the dedicated Cloudflare Tunnel for `staging.ahmedsaleh.pro`.
- `drpargal-disk-guard.service` + `.timer` — disk floor check every 15 minutes.
- `drpargal-backup.service` + `.timer` — 6-hourly database dump and restic upload (Increment 8).
- `drpargal-gitbundle.service` + `.timer` — daily git bundle into the same restic repository
  (Increment 8).
- `drpargal-restore-drill` (script only) — monthly restore drill, run manually, receipt under
  `/srv/drpargal/backup/receipts/`.
- `drpargal-monitor.service` + `.timer` — eight-signal health check every two minutes with a
  three-strike alert state machine (Increment 9, ADR-0021).
- `drpargal-reconcile.service` + `.timer` — daily entitlement reconciliation at 04:15 UTC; a
  mismatch raises a monitor alert (Increment 9, ADR-0021).

Production must not depend on Hermes cron or a Hermes background process.
