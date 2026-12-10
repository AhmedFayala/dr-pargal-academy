# systemd

Planned units:

- `drpargal.service` — `docker compose up -d` on boot.
- `drpargal-backup.service` + `.timer` — 6-hourly database dump and restic upload.
- `drpargal-health.service` + `.timer` — local health, disk, queue, backup-age checks.
- `drpargal-restore-drill.service` — monthly restore into staging.

Production must not depend on Hermes cron or a Hermes background process.
