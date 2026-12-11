# Monitoring and alerting

Implements ADR-0009's observability contract and ADR-0021's decisions.

| Artifact | Purpose |
|---|---|
| `health_monitor.py` | Eight probes, three-strike state machine, recovery notice, Brevo delivery |
| `reconcile-check.sh` | Runs the existing reconciliation CLI in the API container; alerts on mismatch |
| `install-monitor-units.sh` | Installs both scripts and four units, enables both timers |
| `tests/test_health_monitor.py` | Unit suite: state machine, email shape against a loopback receiver, redaction |

## Signals

| Signal | Probe | Fails when |
|---|---|---|
| `api_live` | `GET http://127.0.0.1:18080/health/live` | not 200 |
| `api_ready` | `GET http://127.0.0.1:18080/health/ready` | not 200 |
| `disk` | `shutil.disk_usage("/")` | used % ≥ 80 |
| `memory` | `/proc/meminfo` `MemAvailable` | below 1024 MB |
| `queue_age` | oldest due `email_outbox` row in the Postgres container | age > 900 s |
| `backup_age` | `/var/lib/dr-pargal-backup/status.json` (Increment 8 signal) | age > 25,200 s or absent |
| `tunnel` | `systemctl is-active drpargal-stg-tunnel` + public HTTPS probe | unit not active, or no 200/302 within 8 s |
| `auth_rejections` | distinct limiter subjects charged a strike in 15 min | above 30 subjects |

The queue and rejection probes read the database through the Postgres container's local
socket as the container superuser. The monitor runs as root on the host, so the probe adds no
privilege root does not already hold; no new database credential is provisioned (ADR-0021).

## Alert path

1. The third consecutive failure of a signal opens one alert and sends one email.
2. A success while an alert is open sends exactly one recovery notice and clears it.
3. A still-failing signal re-notifies after six hours, not every two minutes.
4. Every transition is written to the journal and to `/var/lib/drpargal-monitor/alerts.jsonl`
   (0600, 5 MB × 3). The ledger never contains the destination address or the API key.
5. Email is sent through Brevo when `/etc/dr-pargal/secrets/alert.env` carries
   `DPA_BREVO_API_KEY`, `DPA_ALERT_EMAIL_FROM`, and `DPA_ALERT_EMAIL_TO`. Without that file the
   alert is still recorded locally with `email: absent` — local alerting is the documented
   backup channel (owner decision P-C).

**The destination address exists only in that sealed file.** It is not in this repository, in
the state file, in the ledger, in a log line, or in a receipt.

## Operator commands

```bash
# Current state, one JSON line
/usr/local/sbin/drpargal-monitor --json

# Prove the failure path without breaking anything
/usr/local/sbin/drpargal-monitor --json --inject api_ready=fail   # x3 opens one alert
/usr/local/sbin/drpargal-monitor --json --inject api_ready=ok     # sends one recovery

# Raise a one-off alert (used by reconciliation)
/usr/local/sbin/drpargal-monitor --raise-signal reconcile --severity critical --message "..."

systemctl list-timers 'drpargal-*'
journalctl -t drpargal-monitor -n 50
cat /var/lib/drpargal-monitor/state.json
```

Injection is a documented test surface for evidence capture. Production runs the timer with no
flags.

## Limits

- The tunnel probe accepts an Access `302` because no Access service token is currently
  provisioned; it proves DNS, the Cloudflare edge, and the tunnel route, while origin health is
  covered by `api_ready` through the loopback.
- A host reboot is required to prove timer boot behaviour; that drill is still outstanding.
- Email delivery is unverified until a Brevo credential exists (recorded in
  `docs/verification/INCREMENT-9.md`).
