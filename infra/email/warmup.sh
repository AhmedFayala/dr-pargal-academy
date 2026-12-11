#!/usr/bin/env bash
# Weekly backup-provider warm-up (ADR-0023 §6).
#
# Sends one message through the backup provider only, so the path that failover
# would use is exercised before it is needed. The receipt is a 0600 JSONL line;
# the message body carries no secret and no recipient.
set -euo pipefail

CLI="${DPA_ALERT_CLI:-/usr/local/sbin/drpargal-alert-send}"
MONITOR="${DPA_MONITOR_BIN:-/usr/local/sbin/drpargal-monitor}"
STATE_DIR="${DPA_EMAIL_STATE_DIR:-/var/lib/dr-pargal-email}"
PROVIDER="${DPA_WARMUP_PROVIDER:-mailjet}"

install -d -m 0700 "$STATE_DIR"

ENV_ARGS=()
for path in /etc/dr-pargal/secrets/email.env /etc/dr-pargal/secrets/alert.env; do
  if [ -r "$path" ]; then
    ENV_ARGS+=(--env-file "$path")
  fi
done

if [ "${#ENV_ARGS[@]}" -eq 0 ]; then
  echo "email-warmup: no sealed env file is readable" >&2
  "$MONITOR" --raise-signal email_warmup --severity warning \
    --message "backup email warm-up could not run: sealed env missing" || true
  exit 2
fi

stamp="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
set +e
result="$("$CLI" "${ENV_ARGS[@]}" \
  --state-file "$STATE_DIR/state.json" \
  --only-provider "$PROVIDER" \
  --source warmup \
  --subject "[dr-pargal] backup email transport warm-up ${stamp}" \
  --text "Scheduled warm-up of the backup transactional email provider (${PROVIDER}). No action needed.")"
rc=$?
set -e

printf '%s\n' "$result" >> "$STATE_DIR/warmup.jsonl"
chmod 0600 "$STATE_DIR/warmup.jsonl" || true

if [ "$rc" -ne 0 ] || [[ "$result" != *'"status":"sent"'* ]]; then
  echo "email-warmup: provider ${PROVIDER} did not deliver (exit ${rc})" >&2
  "$MONITOR" --raise-signal email_warmup --severity warning \
    --message "backup email warm-up failed for provider ${PROVIDER} (exit ${rc})" || true
  exit 1
fi

echo "email-warmup: ${PROVIDER} accepted the warm-up"
