# ADR-0021: Monitoring, structured logs, and email alerting

**Status:** Accepted — merged as `eebc7bf` via PR #24 (owner-approved 2026-12-11)
**Date:** 2026-12-11
**Deciders:** Ahmed (Lead Architect), Hermes

## Context

ADR-0009 fixes the observability contract: `/health/live` is process-only, `/health/ready` is a
bounded database probe, logs are structured JSON with request IDs and redacted secrets, Docker log
rotation is 10 MB × 3, a local health timer runs every two minutes over HTTP health, disk, memory,
queue age, backup age, and the tunnel process, three consecutive failures raise an alert, and an
external channel carries the alert. ADR-0020 shipped the backup-age signal
(`/var/lib/dr-pargal-backup/status.json`, `drpargal-backup-age`). Increment 9 implements the rest and
closes the deferred email transport (Brevo) named in `docs/STATE.md` and the owner decision P-C.

Current gaps this decision closes:

- `createApp` logs only an unhandled-error line with no request ID; no request is logged at all.
- `compose.stg.yml` declares no `logging` driver, so Docker's default `json-file` grows without a
  bound — ADR-0009 requires 10 MB × 3.
- The outbox worker hard-codes `logTransport`; no Brevo transport exists, and no sending-domain
  authentication (SPF/DKIM/DMARC) is configured for `ahmedsaleh.pro`.
- No scheduled monitor exists; `drpargal-disk-guard.timer` checks disk only, and its alert is a local
  file plus journal line. `drpargal-backup-age` is a human surface, not a schedule.
- The entitlement reconciliation CLI (`pnpm db:reconcile`) is manual; a mismatch has no schedule and
  no alert.
- Auth rejections are charged into `rate_limit_buckets.strikes`; nothing counts them over a window.

## Decision

1. **One JSON logger and one redaction function, shared.** `packages/core/src/log.ts` exports
   `redact`, `redactString`, and `createLogger`. Every line is
   `{ts, level, msg, ...fields}` with fields passed through `redact`. Redaction is two-sided:
   - key-based — any key matching `pass|secret|token|api[-_]?key|authorization|cookie|private[-_]?key|
     credential|dsn|database[-_]?url|session[-_]?secret` is replaced with `[REDACTED]`;
   - value-based — JWT-shaped strings, `Bearer` credentials, `xkeysib-` keys, PEM blocks, and
     `scheme://user:password@host` URLs are replaced; email addresses are masked to `***@domain`.
   The walker is depth-capped, tolerates cycles, never mutates its input, and never throws.
2. **Request IDs are assigned at the HTTP boundary and echoed.** A middleware accepts an inbound
   `x-request-id` only when it matches `^[A-Za-z0-9._-]{1,64}$`, otherwise it generates a UUID,
   stores it for the request, sets it on the response, and logs one line per request:
   `{msg:"http_request", request_id, method, path, status, duration_ms}`. Path only — the query
   string is dropped, headers and bodies are never logged. `app.onError` logs `unhandled_error`
   with the same request ID and the redacted error name only.
3. **Log rotation is configured at the container boundary.** Every service in `compose.stg.yml`
   carries `logging: {driver: json-file, options: {max-size: "10m", max-file: "3"}}`. Host jobs
   (monitor, backup, reconcile) log to the journal, which systemd rotates by its own configuration;
   the monitor additionally writes a bounded JSONL alert ledger (5 MB × 3).
4. **A host systemd timer evaluates eight signals every two minutes.** `drpargal-monitor.timer`
   runs `drpargal-monitor` (`OnCalendar=*:0/2`, `Persistent=true`), which evaluates:
   `api_live`, `api_ready` (loopback through Caddy, 200 required), `disk` (used % below the ADR-0009
   critical floor), `memory` (MemAvailable floor), `queue_age` (oldest due `email_outbox` row),
   `backup_age` (Increment 8 `status.json`, 7-hour bound), `tunnel` (unit active **and** the public
   hostname answers 200 or an Access 302 within 8 s), and `auth_rejections` (a rate, see item 6).
   A probe that raises is a failure, not a crash.
5. **Alert state is a three-strike machine with one open and one recovery.** State lives in
   `/var/lib/dr-pargal-monitor/state.json` (0600). A signal alerts on its third consecutive failure
   and only once; a success after an open alert emits exactly one recovery and clears it; a signal
   still failing re-notifies after 6 hours rather than every two minutes. Every transition is written
   to the journal and to `/var/lib/dr-pargal-monitor/alerts.jsonl`. The monitor can inject a forced
   result per signal (`--inject name=ok|fail`) so the failure and recovery path is provable on demand;
   injection is a test surface, never a production configuration.
6. **Auth rejections alert on rate, never on a single event.** The signal counts distinct limiter
   subjects charged a strike inside a 15-minute window
   (`rate_limit_buckets.strikes > 0 and updated_at > now() - interval '15 minutes'`) and fails above
   a configured subject count (default 30). No email address, IP, or subject hash leaves the database
   query; only the aggregate count is logged.
7. **Email alerts and auth email share one provider.** Brevo transactional API
   (`POST https://api.brevo.com/v3/smtp/email`) is the only external sender. The worker selects it
   with `DPA_EMAIL_TRANSPORT=brevo` and constructs it from `DPA_BREVO_API_KEY`, `DPA_EMAIL_FROM`, and
   `DPA_EMAIL_FROM_NAME`; the default remains `log` so no environment sends by accident. The monitor
   reads the same shared secret file (`/etc/dr-pargal/secrets/alert.env`, 0600) for
   `DPA_BREVO_API_KEY`, `DPA_ALERT_EMAIL_FROM`, and `DPA_ALERT_EMAIL_TO`. **The alert destination is
   never written to the repository, a log line, an alert body, or a PR**; the monitor's log records
   only `alert_email=configured|absent`. Auth email keeps the outbox retry and dead-letter path; a
   transport failure is retried with the existing backoff.
8. **Reconciliation runs daily and alerts on mismatch.** `drpargal-reconcile.timer` runs
   `drpargal-reconcile` (`OnCalendar=*-*-* 04:15:00 UTC`), which executes the existing
   `packages/db/dist/reconcile-cli.js` inside the running API container. The DSN is passed through the
   process environment (`docker exec -e NAME`, value taken from the exec client's environment), never
   on the command line or in the process table. Exit 0 is healthy; exit 1 (mismatch) or 2 (missing
   URL) opens a monitor alert of severity `critical` through the same alert path.
9. **Static invariants are enforceable.** `scripts/monitor-guard.sh` asserts the timer cadence, the
   three-strike threshold, the eight signal names, the presence of rotation options, the absence of an
   email literal or API key in the tree, the sealed-file indirection, the reconcile wiring, and the
   Python unit suite result. It runs in `pnpm check` and in CI `verify`.
10. **The service→i18n dependency is allowed, and only that one.** Owner ruling 9 requires every
    user-facing string to pass through the i18n catalogs, and transactional email is user-facing.
    The boundary rule keeps `design-tokens` app-only and narrows the prohibition to it; a service
    may import `@dr-pargal/i18n` for the `email.*` keys. Duplicating the copy in the worker or
    shipping English-only strings would have violated the ruling this decision is meant to honour.

## Alternatives rejected

| Alternative | Reason |
|---|---|
| Prometheus + Alertmanager on the host | Disproportionate for one host and <100 students (ADR-0009 already rejected it); two new daemons and a retention surface for eight checks |
| Alert on every failed request or every rejection | Alert fatigue; the owner decision is rate-based alerting, and a per-event channel would page on a single typo |
| Parsing container logs to count rejections | Depends on log retention and format, and would put identity data into a second system; the limiter table already holds the aggregate |
| Sending alerts through Hermes cron or a Hermes background process | Production must not depend on the agent (ADR-0009); systemd owns every schedule |
| A new database function or role for monitor reads | Forces a migration and a staging deploy inside a PR-only increment; the monitor runs as root on the host and reads two aggregates over the container's local socket, adding no privilege root does not already hold |
| Storing the alert destination in a repo config default | Violates P-C and the public-repository rule; the address would be in git history permanently |
| Verifying the tunnel only by `systemctl is-active` | A running process with no healthy connection passes; the public probe adds the edge and DNS leg |
| Using the app credential for reconciliation | `dpa_app` has INSERT-only on `audit_log`; the ledger check cannot read it. The migrator credential is read-only in practice here and is already in the sealed store |

## Consequences

- Log lines can no longer carry a secret by accident; the cost is that a legitimate value under a
  secret-named key is also masked, which is the intended trade.
- The monitor is a host unit like the backup jobs; a host reboot is required to prove boot behaviour
  (still unperformed — foreign workloads share the host).
- `queue_age` and `auth_rejections` depend on the staging container names resolved by Compose labels;
  a stopped stack fails those two signals and the HTTP signals together, which is the correct signal.
- The tunnel probe accepts an Access 302 as healthy because no service token is currently provisioned;
  origin health is covered by the loopback readiness probe. A service token would strengthen it.
- Brevo delivery and SPF/DKIM/DMARC remain **unverified** until an owner-supplied Brevo credential
  exists. The transport, payload shape, retry path, and alert state machine are proven locally against
  a loopback receiver; the live send and DNS authentication are recorded as blocked, not as done.
- The 6-hour re-notification means a long outage produces at most four mails a day per signal.

## Evidence

- Contract: `docs/adr/0009-observability-backups-and-disk.md`.
- Prior signal: `infra/backup/backup-age.sh`, `/var/lib/dr-pargal-backup/status.json` (Increment 8).
- Implementation receipt: `docs/verification/INCREMENT-9.md`.
