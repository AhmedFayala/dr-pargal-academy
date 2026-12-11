# Increment 9 verification — monitoring, structured logs, and email alerting

**Date:** 2026-12-11 (Africa/Cairo)
**Branch:** `feat/phase1-increment9-monitoring` (PR pending owner approval)
**Decision records:** ADR-0009 (contract), ADR-0021 (implementation)
**Runtime host:** `myai`; staging stack `drpargal-stg`

## 1. What was delivered

| Artifact | Purpose |
|---|---|
| `packages/core/src/log.ts` | One JSON logger and one redaction function, shared by the API and the worker |
| `services/api/src/logging.ts` | Request-ID middleware, request log line, unhandled-error log, level from env |
| `services/api/src/app.ts`, `auth/routes.ts`, `index.ts` | Logger wired at the HTTP boundary; one request-ID source for logs and response bodies |
| `services/worker/src/brevo.ts` | Brevo transactional transport; payload builder, error sanitizer, env selection |
| `services/worker/src/main.ts` | Transport chosen by `DPA_EMAIL_TRANSPORT` (`log` default, `brevo` opt-in) |
| `packages/i18n/src/email.ts` | Transactional email copy from the existing `ar`/`en` catalogs |
| `infra/monitor/health_monitor.py` | Eight signals, three-strike state machine, recovery, Brevo alerting, injection test surface |
| `infra/monitor/reconcile-check.sh` | Daily reconciliation through the existing CLI; mismatch raises an alert |
| `infra/monitor/install-monitor-units.sh` | Installs both scripts and four units; enables both timers |
| `infra/systemd/drpargal-monitor.{service,timer}` | Two-minute timer, `Persistent=true` |
| `infra/systemd/drpargal-reconcile.{service,timer}` | Daily 04:15 UTC timer, `Persistent=true` |
| `infra/compose/compose.stg.yml` | `json-file` rotation 10 MB × 3 on all five services |
| `scripts/monitor-guard.sh` | Static invariants plus the Python unit suite; wired into `pnpm check` and CI |
| `docs/adr/0021-monitoring-and-email-alerting.md` | The decision record, including the service→i18n boundary amendment |

## 2. Structured logs and redaction

The logger emits `{ts, level, msg, ...fields}` and passes every field through two-sided
redaction: secret-shaped **keys** are replaced with `[REDACTED]`; credential-shaped **values**
(JWT, `Bearer`, `xkeysib-`, PEM, `scheme://user:password@host`, email local parts) are replaced
inside strings. The walker is depth-capped, cycle-safe, non-mutating, and cannot throw into the
caller.

Observed line from the built API on loopback (the request carried an `authorization`, a `cookie`,
and a query token — none appear):

```
{"ts":"2026-12-11T06:16:34.328Z","level":"info","msg":"http_request","request_id":"demo-req-123","method":"GET","path":"/health/live","status":200,"duration_ms":4.054}
```

Proof by test (not by inspection):

| Test | Assertion |
|---|---|
| `packages/core/src/log.test.ts` — 13 tests | Key redaction at depth, no mutation, cycle and depth caps, JWT/Bearer/Brevo/PEM/DSN/email masking, level gate, throwing sink containment |
| `services/api/src/logging.test.ts` — 6 tests | Request ID assigned and echoed, inbound ID validated, malformed ID replaced, query string and headers absent from the log, one ID shared by the request line and the error line, error message never logged |

The error path logs only the error **name** and the request ID; the response body remains
`{"error":"INTERNAL_ERROR"}`. `requestId(c)` now returns the middleware's ID, so the response body,
the `x-request-id` header, and the log line cannot disagree.

## 3. Log rotation

`compose.stg.yml` now carries, on every one of the five services:

```yaml
logging:
  driver: json-file
  options:
    max-size: "10m"
    max-file: "3"
```

`monitor-guard.sh` asserts the count is exactly five of each option. Host jobs (monitor, reconcile,
backup) write to the journal; the monitor's own ledger rotates at 5 MB and keeps three files.

## 4. Signal matrix

Live values from `systemctl start drpargal-monitor.service` at 06:14Z, all eight healthy:

| Signal | Probe | Threshold | Live value |
|---|---|---|---|
| `api_live` | `GET 127.0.0.1:18080/health/live` | 200 | 200 |
| `api_ready` | `GET 127.0.0.1:18080/health/ready` | 200 | 200 |
| `disk` | `shutil.disk_usage("/")` | used % < 80 | 55.7 %, 62.5 GiB free |
| `memory` | `/proc/meminfo` MemAvailable | ≥ 1024 MB | 9,600.1 MB |
| `queue_age` | oldest due `email_outbox` row | ≤ 900 s | 0 s |
| `backup_age` | Increment 8 `status.json` | ≤ 25,200 s | 1,985 s, snapshot `497e4e7b` |
| `tunnel` | unit active + public HTTPS | active and 200/302 | active, **302** (Access gate, redirect not followed) |
| `auth_rejections` | distinct limiter subjects with strikes in 15 min | ≤ 30 | 0 |

**Defect found and fixed by live verification.** The first live run recorded `public_status: 200`
for the tunnel. `urllib` had followed the Access redirect to the login page, which answers 200 even
when the origin is dead — a false healthy. `_NoRedirect` now returns the 302 itself, and a
regression test (`test_http_probe_reports_the_redirect_instead_of_following_it`) pins it. The state
file now records `302`.

## 5. Forced failure and recovery — all eight signals

Transcript: `/root/.hermes/cache/scratch/inc9-transcripts/forced-failures.txt`.
Failures were forced through the **real probe path** where possible (wrong port, impossible
threshold, wrong database name, missing status file) and through a real unit stop for the tunnel.
A scratch state directory was used; production state was untouched, and the monitor timer was
paused for the tunnel outage.

| Signal | Forced failure | Runs 1–2 | Run 3 | Recovery |
|---|---|---|---|---|
| `api_live` | API base → `127.0.0.1:9` | consecutive 1 → 2, no alert | alert opened, `email=absent` | recovery, closed |
| `api_ready` | same base (couples honestly with `api_live`) | 1 → 2 | alert | recovery |
| `disk` | critical 10 % while used is 55.7 % | 1 → 2 | alert | recovery |
| `memory` | minimum 999,999 MB | 1 → 2 | alert | recovery |
| `queue_age` | Postgres DB `no_such_db` (couples with `auth_rejections`) | 1 → 2 | alert | recovery |
| `backup_age` | status path → `/nonexistent/status.json` | 1 → 2 | alert | recovery |
| `auth_rejections` | limit −1 with 0 observed | 1 → 2 | alert | recovery |
| `tunnel` | `systemctl stop drpargal-stg-tunnel` (unit inactive) | 1 → 2 | alert | unit restarted → `active`, public `302`, recovery |

Representative transcript lines:

```
run failure#1 consecutive=1 alert_open=False transitions=[]
run failure#2 consecutive=2 alert_open=False transitions=[]
run failure#3 consecutive=3 alert_open=True  transitions=['alert:disk:email=absent']
recovery     consecutive=0 alert_open=False transitions=['recovery:disk:email=absent']
```

```
-- unit stopped: inactive
run failure#3 unit=inactive status=None consecutive=3 alert_open=True transitions=['alert']
-- unit restarted: active
recovery unit=active status=302 consecutive=0 alert_open=False transitions=['recovery']
```

The schema's coupling is real and reported: one wrong API base fails both HTTP signals, and one
wrong database fails both SQL signals. No third consecutive failure produced a second mail inside
the six-hour re-notification window (unit-tested in `test_alert_opens_on_the_third_failure_and_only_once`).

## 6. Email leg — proven locally, blocked live

The monitor binary was run against a loopback HTTP server with a sealed-style `alert.env`. It sent
the exact Brevo payload shape on the third failure and one recovery notice
(transcript `/root/.hermes/cache/scratch/inc9-transcripts/email-leg.txt`):

```
run 3: consecutive=3 alert_open=True transitions=[('alert', 'sent')]
recovery: consecutive=0 alert_open=False transitions=[('recovery', 'sent')]
request 1: path=/v3/smtp/email api_key_header=True content_type=application/json
  to=[{'email': 'demo-destination@example.invalid'}] sender={'email': 'monitor@example.invalid', ...}
  subject=[dr-pargal] FAILING disk (x3)
ledger contains destination: False
ledger contains api key: False
```

The worker's Brevo transport is proven by `services/worker/src/brevo.test.ts` (10 tests): payload
shape, no HTML part, unknown template refuses before sending, 401 surfaces the status and never the
key, missing configuration names the variable only, and `AbortSignal` is passed.

**Blocked:** no Brevo account or API key exists in this estate. A live send and SPF/DKIM/DMARC
verification cannot be produced and are **not** claimed. See §9.

## 7. Reconciliation on a schedule

`drpargal-reconcile.timer` (04:15 UTC, `Persistent=true`) runs the existing
`packages/db/dist/reconcile-cli.js` inside the live API container. The DSN is handed to
`docker exec -e DPA_RECONCILE_DATABASE_URL` through the process environment; it never appears in
argv, the process table, or a log line. A mismatch or configuration fault calls
`drpargal-monitor --raise-signal reconcile`.

Live run at 06:15Z, forced through the unit:

```
{"level":"info","msg":"reconcile_complete","ok":true,"checks":[
  {"name":"view_mismatch","failures":0},{"name":"duplicate_seq","failures":0},
  {"name":"duplicate_idempotency_key","failures":0},{"name":"admin_event_without_audit","failures":0},
  {"name":"view_row_without_event","failures":0},{"name":"invalid_seq","failures":0}],
 "totals":{"events":0,"grants":0,"revokes":0,"refunds":0,"chargebacks":0,"subjects":0,"activeEntitlements":0}}
reconcile-check: consistent (exit 0)
```

The mismatch branch is exercised by the monitor unit suite (`--raise-signal` path) and the script's
exit-code mapping; a real ledger mismatch on staging was **not** induced (that would require
corrupting the live ledger).

## 8. Rate-based auth rejection alerting

Individual rejections are never alerted. `auth_rejections` counts distinct limiter subjects charged
a strike inside a 15-minute window:

```sql
select count(*) from rate_limit_buckets
 where strikes > 0 and updated_at > now() - interval '900 seconds'
```

No address, IP, or subject hash leaves the query; only the aggregate count is recorded. The
threshold is 30 subjects (`DPA_MONITOR_AUTH_REJECTION_LIMIT`). Live value: 0.

## 9. DNS authentication — current state and blocked close-out

Observed 2026-12-11T06:15:41Z (`dig +short`, transcript in
`/root/.hermes/cache/scratch/inc9-transcripts/dns-current.txt`):

| Record | Value |
|---|---|
| `ahmedsaleh.pro TXT` | `v=spf1 include:_spf.mx.cloudflare.net ~all` (Cloudflare Email Routing only) |
| `_dmarc.ahmedsaleh.pro TXT` | `v=DMARC1; p=quarantine; rua=mailto:…@dmarc-reports.cloudflare.net` |
| `mail._domainkey.ahmedsaleh.pro TXT` | **absent** |
| `brevo._domainkey.ahmedsaleh.pro TXT` | **absent** |
| `brevo-code.ahmedsaleh.pro TXT` | **absent** |
| `ahmedsaleh.pro MX` | Cloudflare Email Routing (`route1/2/3.mx.cloudflare.net`) |

No DNS record was changed in this increment. With no Brevo account there is no DKIM key and no
authentication code to publish; inventing one is impossible, and adding an SPF include for a sender
that does not exist would be an unverifiable change to a live zone. The exact close-out, once an
owner-supplied key exists:

1. Create the sending domain in Brevo; it issues the DKIM selector/value and the `brevo-code` TXT.
2. Publish the DKIM TXT at the selector Brevo names (commonly `mail._domainkey` or
   `brevo._domainkey`) and the `brevo-code` TXT at the root.
3. Merge SPF to `v=spf1 include:spf.brevo.com include:_spf.mx.cloudflare.net ~all` (single record,
   Cloudflare Email Routing retained).
4. Keep DMARC `p=quarantine`; tighten to `p=reject` only after a clean reporting period.
5. Prove by `dig +short TXT <selector>._domainkey.ahmedsaleh.pro`, a Brevo "verified" state, and a
   received message whose headers show `dkim=pass` and `spf=pass`.
6. Set `DPA_EMAIL_TRANSPORT=brevo` in the sealed staging env and restart the worker.

## 10. Tests and gates

- `pnpm check` exit 0 on the branch (guards, contracts, build, boundaries, typecheck, lint, tests).
- **228 tests / 28 files, 0 failed** with the DB leg enabled
  (`DPA_TEST_ADMIN_URL=postgres://dpa@127.0.0.1:55432/postgres`, the project's dev cluster):
  api 67, worker 32, contracts 29, core 28, db 23, contracts-gen 17, config 12, i18n 9, guards 7,
  design-tokens 4. Before this increment: 186 / 24.
- New tests: 13 in core (logger), 6 in api (request logging), 10 in worker (Brevo), 3 in i18n
  (email templates), 14 in the monitor suite (state machine, email shape, redirect, redaction).
- `scripts/monitor-guard.sh`: 46 assertions PASS, including the Python suite.
- `sh scripts/docs-check.sh`, `naming-guard.sh`, `staging-guard.sh`, `backup-guard.sh`: PASS.

## 11. Static scans (bounded)

| Scan | Caps | Result |
|---|---|---|
| gitleaks 8.30.1 | full history, `--redact`, 180 s | 78 commits, no leaks |
| semgrep 1.182.1 `p/ci` | 300 s wall, `--timeout 120`, `--max-memory 2048`, excludes node_modules/graphify-out/.git/dist/.turbo | 1 pre-existing accepted finding (`pnpm minimumReleaseAge` 1440 vs 10080, Increment 2); 0 in changed files |
| trivy 0.76.1 fs | `--timeout 10m`, HIGH/CRITICAL, excludes node_modules/.git/graphify-out/.turbo/dist | 0 vulnerabilities, 0 misconfigurations |
| shellcheck | `-x` on the three new/changed shell scripts | clean |

No dynamic pentest: not authorized for this round (L-09).

## 12. Graphify

| | Nodes | Links | Build |
|---|---|---|---|
| Before | 1,631 | 2,656 | `b7d2858` |
| After | 1,781 | 2,973 | working tree on the branch, 25 files re-extracted, 124 communities |

Pre-change queries were captured before the first edit (`inc9-baseline/queries.before.txt`) and the
same three were re-run after (`queries.after.txt`). Before, "health monitor systemd timer alerting"
resolved only `health()` in `deploy-staging.sh`; after, it resolves `probe_*`, `signal_state`,
`rotate_ledger`, `_NoRedirect`, `parse_injections`, and `monitor-guard.sh`. Before, the email query
stopped at `outbox.ts`/`logTransport`; after, it resolves `brevo.ts`, `brevoPayload`,
`brevoTransportFromEnv`, `selectTransport`, `renderEmail`, and the `email.*` catalog nodes.
`graphify-out/` is gitignored; no generated graph is committed.

## 13. Install evidence

```
4221113d…  /usr/local/sbin/drpargal-monitor   == infra/monitor/health_monitor.py
95034710…  /usr/local/sbin/drpargal-reconcile == infra/monitor/reconcile-check.sh
```

```
NEXT                            LEFT     UNIT
Fri 2026-12-11 08:16:00 EET     1min     drpargal-monitor.timer
Sat 2026-12-12 06:15:00 EET     22h      drpargal-reconcile.timer
```

Both units are enabled (`timers.target.wants` symlinks created) and `Persistent=true`.

## 14. Other projects untouched

No foreign container, unit, volume, network, or firewall rule was started, stopped, or modified.
Only `drpargal-*` units were installed. The staging stack was read (HTTP, `docker exec psql SELECT`,
`docker exec node` for reconciliation); its containers were not restarted, reconfigured, or
recreated. UFW was not touched and no listener was added.

## 15. Not verified

- **Brevo live delivery and DNS authentication** are blocked on an owner-supplied API key; no email
  was sent to the approved destination and no DKIM/SPF record was published (§9).
- **Staging does not run the new logging middleware yet.** It is deployed from
  `staging-2026.12.10.4`; this increment is PR-only. The JSON line in §2 was produced by the built
  API on a loopback port on this host, not through the staging deploy.
- **The worker was not exercised against a live Brevo endpoint**, only against injected fetch and
  the monitor's loopback receiver.
- **A real ledger mismatch** was not induced; only the healthy reconciliation path and the alert
  wiring were exercised.
- **Host reboot** was not performed; timer boot behaviour is `enabled` + `Persistent=true`, not a
  power cycle.
- **The tunnel signal accepts a 302.** Without an Access service token it proves DNS, edge, and
  tunnel routing; origin health rests on the loopback readiness probe.
- **Email localization**: the outbox does not carry a recipient locale, so the worker renders
  `DEFAULT_LOCALE`. The Arabic catalog is proven by test but unused until the column exists.
- Prior outstanding items are unchanged: offline restic-password copy, two offline signing-key
  copies, owner interactive Access login, Strix static review at Increment 10, K1/K3 legs.

## 16. Evidence paths

- Forced-failure transcript: `/root/.hermes/cache/scratch/inc9-transcripts/forced-failures.txt`
- Email loopback transcript: `/root/.hermes/cache/scratch/inc9-transcripts/email-leg.txt`
- DNS capture: `/root/.hermes/cache/scratch/inc9-transcripts/dns-current.txt`
- Monitor state: `/var/lib/dr-pargal-monitor/state.json`; ledger `alerts.jsonl`
- Installed binaries: `/usr/local/sbin/drpargal-monitor`, `/usr/local/sbin/drpargal-reconcile`
- Units: `/etc/systemd/system/drpargal-{monitor,reconcile}.{service,timer}`
- Graphify baseline: `/root/.hermes/cache/scratch/inc9-baseline/`
