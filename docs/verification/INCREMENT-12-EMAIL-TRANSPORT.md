# Increment 12 — Multi-provider email transport (ADR-0023)

**Date/time:** 2026-12-11 (Africa/Cairo)
**Model / provider:** `deepseek-ai/DeepSeek-V4.1-Flash-1017` (custom gateway)
**Host:** MyAi — Ubuntu 26.04.1 LTS, kernel 7.0.0-43-generic
**Base commit:** `2460cd391a27ddc0ec3317f85d1ee9e1c373f907` (`main`, brand close-out)
**Branch:** `feat/email-provider-failover`
**Change class:** C2 — new package, migration, infra units, ADR; protected paths under owner approval
**Status:** Delivered, merged as `df3d03b` via PR #33, and deployed as `staging-2026.12.11.3`.
Live sends through Resend and Mailjet accepted; forced-failure drill passed; both backup warm-ups
and the monitor alert path delivered; 22/22 tunnel smoke and nine monitor signals green. Received
`Authentication-Results` remain **unverified** (no inbox access).

## Claim ledger

| Claim | Grade | Evidence |
|---|---|---|
| Resend is primary and Mailjet backup because Resend enforces an idempotency key | SOURCE-DERIVED | ADR-0023 §1; Resend idempotency docs; Mailjet docs state `CustomID` does not deduplicate |
| A rejection fails over; an ambiguous result never does | OBSERVED | `packages/email` chain tests: 34 passed / 34 |
| An ambiguous Resend timeout is retried once with the same key and yields one delivery | OBSERVED | `chain.test.ts` "idempotent provider is retried once…": 2 calls, one accepted, backup 0 calls |
| An ambiguous non-idempotent result is never retried or failed over | OBSERVED | `chain.test.ts` "non-idempotent ambiguous result…": primary 1 call, backup 0 calls |
| A 5xx fails over mid-flight and exactly one provider accepts | OBSERVED | `chain.test.ts` "a rejection fails over mid-flight…": rejected → accepted, one backup call |
| The worker dead-letters an ambiguous delivery immediately | OBSERVED | `outbox.test.ts` "ambiguous delivery is dead-lettered immediately": `dead: 1`, update sets `status='dead'` |
| The worker still retries a rejected delivery with backoff | OBSERVED | `outbox.test.ts` "rejected delivery is retried": `retried: 1`, update sets `status='pending'` |
| Circuit opens after three rejections and resets on acceptance | OBSERVED | `file-ledger.test.ts` and the SQL ledger probe (below) |
| Soft caps reserve 10% and skip to the backup | OBSERVED | `chain.test.ts`: `softCap(100,10)=90`, skip at 90 to Mailjet |
| The provider-attempt ledger and quota state apply from zero | OBSERVED | Scratch PostgreSQL 18.7: migration `applied: 6`; `email_delivery_attempts` accepted/rejected/ambiguous rows; daily `used` 2; health failures 3 → `open_until` set |
| The app role can write the ledger but cannot delete | OBSERVED | `database.test.ts` grant test: attempts `INSERT,SELECT`; daily/health `INSERT,SELECT,UPDATE`; no `DELETE` |
| The monitor uses the same chain and has a ninth signal | OBSERVED | `infra/monitor/tests`: 15 passed; `monitor-guard` PASS |
| The full gate is green | OBSERVED | `TURBO_FORCE=true pnpm check` with `DPA_TEST_ADMIN_URL`: 17/17 tasks, exit 0, 263 tests |
| Live Resend and Mailjet sends are accepted on the owner keys | OBSERVED | `01a265c6-b866-7997-932c-1c884f61f722` (Resend), `288230419381062500` (Mailjet), 2026-12-11T15:44Z |
| Received SPF/DKIM/DMARC results on the private address | **UNVERIFIED** | No inbox access; Gmail connector authorization is pending the owner |
| The forced-failure drill delivers from Mailjet on the live credentials | OBSERVED | Resend `ECONNREFUSED` → Mailjet accepted once, `288230419381099600`, drill state one accepted attempt |
| Staging runs the chain | OBSERVED | Tag `staging-2026.12.11.3` live; worker log `transport:"chain"`; migration count 6; receipt `20261211T155431Z` |

## 1. What changed

| Area | Change |
|---|---|
| Package | New `packages/email`: Resend, Mailjet, Brevo adapters; ordered chain; circuit breaker; soft caps; file ledger; CLI |
| Database | Migration `0005`: `email_delivery_attempts`, `email_provider_daily`, `email_provider_health`; grants, no RLS (global tables) |
| Worker | `DPA_EMAIL_TRANSPORT=chain`; `SqlProviderLedger`; chain adapter renders through `@dr-pargal/i18n`; ambiguous delivery dead-letters immediately |
| Monitor | `email_transport` signal; alert delivery invokes `/usr/local/sbin/drpargal-alert-send`; reads `email.env` and `alert.env` |
| Infra | `drpargal-email-warmup.timer` (weekly Monday 03:40 UTC); installer extracts the chain from the worker image; deploy installs both units |
| Docs | ADR-0023, STATE, handover, security exemption, `.env.example`, module READMEs |

## 2. No-duplicate semantics

| Provider result | Meaning | Action |
|---|---|---|
| 2xx with message id | Accepted | Mark outbox `sent`; one delivery |
| 4xx / 5xx / connection refused / DNS failure | Definitely not accepted | Record `rejected`; continue to next provider |
| Timeout / abort / reset after write, idempotent provider | May have been accepted | Record `ambiguous`; retry the **same** provider once with the same key; acceptance is still one delivery |
| Timeout / abort / reset after write, non-idempotent provider | May have been accepted | Record `ambiguous`; dead-letter `ambiguous_delivery`; never retry, never fail over |

The outbox row id is Resend's `Idempotency-Key` and Mailjet's `CustomID`. The Resend window is 24 h;
the outbox backoff caps at 6 h, so every retry stays inside it.

## 3. Measured evidence

| Evidence | Value |
|---|---|
| Email package | 34 tests / 4 files, exit 0 |
| Worker package | 18 source tests / 5 files (24 with compiled-dist duplicates), exit 0 |
| DB package | 24 tests, including migration `0005` and grant assertions |
| Full forced gate | 17/17 tasks, 263 tests, exit 0, 0 cached |
| Migration from zero | `{"level":"info","msg":"migrations_complete","applied":6}` in scratch DB `dpa_emailtest_20261211` |
| SQL ledger probe | accepted → `used 1, failures 0`; rejected ×3 → `failures 3, open_until` set; ambiguous → `used 2, failures 4` |
| Monitor suite | 15 tests, exit 0 |
| Guards | naming, docs, staging, backup, monitor, contracts, boundaries, typecheck, lint all green |

## 4. Host installation (after deploy)

```bash
bash infra/email/install-email-units.sh /srv/drpargal/staging/repo drpargal-worker:stg-<tag>
systemctl list-timers 'drpargal-email-*'
```

The installer extracts `packages/email/dist` and `packages/email/package.json` from the worker image,
writes `/usr/local/sbin/drpargal-alert-send` with the pinned `/usr/local/bin/node`, installs the
warm-up script, and enables the timer. The monitor service gains
`ReadWritePaths=/var/lib/dr-pargal-email`.

## 5. Live evidence — key handover, sends, drill, warm-up, alert path

### 5.1 Custody

The owner staged the three-key bundle at `/root/.hermes/custody/incoming/dr-pargal-email.env`
(mode `0600`, root:root). Each value passed its shape check and a provider verification before
sealing:

| Variable | Provider check | Fingerprint `sha256[:12]` |
|---|---|---|
| `DPA_RESEND_API_KEY` | `GET /domains` returned `restricted_api_key` — the key is recognized and scoped to send-only (least privilege) | `2eb339b1efb1` |
| `DPA_MAILJET_API_KEY` | `GET /v3/REST/user` → 200 | `a5cf9a15aa1f` |
| `DPA_MAILJET_API_SECRET` | same Basic-auth check → 200 | `f1badabf49f6` |

Sealed atomically into `/etc/dr-pargal/secrets/email.env` (mode `0600`, root:root); the alert
destination was written to `/etc/dr-pargal/secrets/alert.env` (mode `0600`; fingerprint
`31d6722c2d8f`, domain `gmail.com`). Read-back matched every fingerprint; the staging file was
shredded; a literal rescan found each value only in the durable `email.env` (one path per value,
zero residual copies in the custody and scratch roots).

### 5.2 Provider sends

| Send | UTC | Result | Provider message id |
|---|---|---|---|
| Resend primary | 2026-12-11T15:44:11Z | `accepted` | `01a265c6-b866-7997-932c-1c884f61f722` |
| Mailjet backup | 2026-12-11T15:44:13Z | `accepted` | `288230419381062500` |
| Brevo third | — | `absent`, `provider_not_configured`, `DPA_BREVO_API_KEY` missing | — |

Provider acceptance is not inbox placement; the received `Authentication-Results` leg is **not
verified** (see §5.5).

### 5.3 Forced-failure drill

The first drill used the documented port 9. Node's `fetch` blocks port 9 as a bad port, so the
client-side failure was classified **ambiguous** and the chain correctly did **not** fail over
(`drill-20261211T1545Z-0001`; Resend ambiguous twice, no Mailjet send). That is the no-duplicate
rule working, but not the intended rejection test; `infra/email/README.md` was corrected to use a
high closed port and an override env file, because the CLI reads env files and not the shell
environment.

The corrected drill at `127.0.0.1:65534` produced exactly one acceptance:

```json
{"status":"sent","provider":"mailjet","message_id":"288230419381099600",
 "attempts":[{"provider":"resend","outcome":"rejected","detail":"TypeError: fetch failed ECONNREFUSED"},
             {"provider":"mailjet","outcome":"accepted"}]}
```

Drill state `/var/lib/dr-pargal-email/drill-state-20261211.json`: Resend `rejected=1`,
`consecutiveFailures=1`, no circuit; Mailjet `accepted=1`; one accepted attempt for
`drill-20261211T1547Z-0002`.

### 5.4 Warm-up and alert path

| Check | UTC | Result |
|---|---|---|
| First backup warm-up (`infra/email/warmup.sh`, Mailjet only) | 2026-12-11T15:45:24Z | `sent`, `576460795475258900`; receipt `/var/lib/dr-pargal-email/warmup.jsonl` mode `0600` |
| Monitor alert path, `--raise-signal email_transport_check` | 2026-12-11T15:50:02Z | `email=sent`; Resend accepted `0b6f8b19-41a8-4f8c-bc1c-80f5d9682685`; ledger records `email=sent` |

The alert send used the new monitor code, `/etc/dr-pargal/secrets/email.env` plus `alert.env`, and
the same provider chain as the worker; it arrived through Resend primary after the temporary
circuit from the port-9 attempt expired.

### 5.5 Received authentication — unverified

The messages were accepted by both providers, but no Gmail inbox is reachable from the host: the
Gmail connector is not connected and no app-password or OAuth token exists in the estate. The
received `Authentication-Results` header, and therefore `spf=pass`, `dkim=pass`, and `dmarc=pass`
on a delivered message, remain **UNVERIFIED**. DNS configuration is observed (SPF includes Mailjet,
Cloudflare, and Sendinblue; `mailjet._domainkey` and `resend._domainkey` exist; DMARC
`p=quarantine`; `send.ahmedsaleh.pro` carries Resend's return-path SPF), but DNS is configuration,
not received-message proof.

### 5.6 Deploy and runtime

| Check | Result |
|---|---|
| Merge | PR #33 squash `df3d03b`, 2026-12-11T15:53:26Z, owner-approved; ruleset bypass recorded in the PR |
| Tag | Annotated `staging-2026.12.11.3` on `df3d03b` |
| Deploy receipt | `/srv/drpargal/staging/receipts/20261211T155431Z-staging-2026.12.11.3.json`; previous `staging-2026.12.11.2`; health live 200 / ready 200 |
| Migration | `drizzle.__drizzle_migrations` = 6; `email_delivery_attempts`, `email_provider_daily`, `email_provider_health` present |
| Worker | `worker_started transport="chain"`; container env `DPA_EMAIL_TRANSPORT=chain`, order `resend,mailjet,brevo`, key fingerprints match the sealed store |
| Tunnel smoke | 22 passed, 0 failed; temporary Access token deleted (`remaining_temporary_tokens=0`, policy count 1) |
| Monitor | nine signals, `failing=0`; `email_transport` `{dead_outbox_24h:0, ambiguous_attempts_24h:0, open_circuits:0}` |
| Post-deploy warm-up | Installed `/usr/local/sbin/drpargal-email-warmup`: Mailjet `sent`, `1152921547775805700` |
| Post-deploy alert | Installed monitor + `/usr/local/sbin/drpargal-alert-send`: `email=sent`, Resend `b86f785a-602b-40af-a20d-fdc898a0c20e` |

### 5.7 Remaining

1. Owner authorizes inbox access (Gmail connector or an app password through the sealed staging
   channel); read the test messages and record the received `Authentication-Results`.

## 6. Not verified

- Inbox placement and the received `Authentication-Results` (SPF/DKIM/DMARC); provider acceptance is
  not inbox placement, and no inbox is reachable from the host.
- The weekly warm-up timer has not fired on its schedule; the manual and post-deploy runs are the
  receipts so far.
- Brevo live delivery remains blocked on the owner's phone verification and API key.

## 7. Rollback

- Code: revert the merge commit; the previous image is `staging-2026.12.11.2`.
- Env: remove `DPA_EMAIL_TRANSPORT=chain` or set it to `log`; the worker returns to the log
  transport without a schema change.
- Database: migration `0005` is additive. It is not rolled back in place; the three tables remain and
  are ignored by the previous image. A forward migration would drop them if ever required.
- Units: disable `drpargal-email-warmup.timer`; the monitor falls back to local journal + ledger when
  `email.env`/`alert.env` are absent.
