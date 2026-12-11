# Email transport (ADR-0023)

The outbox worker, the monitor alert path, and the weekly warm-up all run the same ordered provider
chain from `packages/email`.

| Artifact | Purpose |
|---|---|
| `install-email-units.sh` | Extracts the compiled chain from the worker image, installs `/usr/local/sbin/drpargal-alert-send`, the warm-up script, and the timer |
| `warmup.sh` | Sends one message through the backup provider only; appends a 0600 receipt |
| `../systemd/drpargal-email-warmup.{service,timer}` | Weekly Monday 03:40 UTC backup-path proof |

## Provider order

`DPA_EMAIL_PROVIDER_ORDER` defaults to `resend,mailjet,brevo`.

| Provider | Role | Plan cap | Idempotent |
|---|---|---|---|
| Resend | primary | 100/day | yes (`Idempotency-Key`, 24 h) |
| Mailjet | backup | 200/day | no (`CustomID` correlates only) |
| Brevo | third | 300/day | no |

The order is configuration; Mailjet-primary is a one-line env change, with the documented
consequence that every ambiguous Mailjet timeout becomes an honest dead letter.

## Files on the host

| Path | Mode | Contents |
|---|---|---|
| `/etc/dr-pargal/secrets/email.env` | 0600 | provider keys, order, caps, sender |
| `/etc/dr-pargal/secrets/alert.env` | 0600 | alert destination and sender |
| `/var/lib/dr-pargal-email/state.json` | 0600 | alert-path daily counters and circuits |
| `/var/lib/dr-pargal-email/warmup.jsonl` | 0600 | warm-up receipts, one JSON line per run |
| `/usr/local/lib/drpargal-email/` | 0755 | compiled chain + package metadata |
| `/usr/local/sbin/drpargal-alert-send` | 0755 | Node shim |

No key, destination, code, or token is written to the repository, a log line, or a receipt.

## Operator commands

```bash
# One alert-path send through the full chain
/usr/local/sbin/drpargal-alert-send \
  --env-file /etc/dr-pargal/secrets/email.env \
  --env-file /etc/dr-pargal/secrets/alert.env \
  --state-file /var/lib/dr-pargal-email/state.json \
  --subject "test" --text "test"

# Prove the backup provider alone
/usr/local/sbin/drpargal-alert-send ... --only-provider mailjet --subject ... --text ...

# Forced-failure drill: an override env file points the primary at a closed high
# port, so the connection is refused before acceptance and the backup must deliver
# exactly once. Do not use port 9: Node's fetch blocks it as a bad port and the
# client-side failure is classified ambiguous (no failover, by design). The CLI
# reads env files only; a shell prefix such as DPA_RESEND_ENDPOINT=... is not seen.
printf 'DPA_RESEND_ENDPOINT=http://127.0.0.1:65534\n' > /root/drill-resend-refused.env
chmod 600 /root/drill-resend-refused.env
/usr/local/sbin/drpargal-alert-send \
  --env-file /etc/dr-pargal/secrets/email.env \
  --env-file /etc/dr-pargal/secrets/alert.env \
  --env-file /root/drill-resend-refused.env \
  --state-file /var/lib/dr-pargal-email/state.json \
  --subject "[dr-pargal] failover drill" --text "primary refused, backup delivers"

systemctl list-timers 'drpargal-email-*'
journalctl -t drpargal-monitor -n 50
```

## Semantics in one line

Rejections fail over; ambiguity never does. Resend is retried once with the same idempotency key;
Mailjet ambiguity is dead-lettered. The attempt ledger records every provider decision.
