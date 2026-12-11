# Increment 12 — Multi-provider email transport (ADR-0023)

**Date/time:** 2026-12-11 (Africa/Cairo)
**Model / provider:** `deepseek-ai/DeepSeek-V4.1-Flash-1017` (custom gateway)
**Host:** MyAi — Ubuntu 26.04.1 LTS, kernel 7.0.0-43-generic
**Base commit:** `2460cd391a27ddc0ec3317f85d1ee9e1c373f907` (`main`, brand close-out)
**Branch:** `feat/email-provider-failover`
**Change class:** C2 — new package, migration, infra units, ADR; protected paths under owner approval
**Status:** Delivered; live sends, received-header authentication, forced-failure drill on the live
providers, and staging deploy are **pending the owner key handover**.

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
| Live Resend/Mailjet delivery works and passes SPF/DKIM/DMARC | **UNVERIFIED** | Pending owner key handover and received `Authentication-Results` |
| The forced-failure drill delivers from Mailjet on the live credentials | **UNVERIFIED** | Pending keys |
| Staging runs the chain | **UNVERIFIED** | Pending merge, key seal, and annotated-tag deploy |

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

## 5. Live evidence — pending key handover

The owner stages `MAILJET_API_KEY`, `MAILJET_API_SECRET`, and `RESEND_API_KEY` in
`/root/.hermes/custody/incoming/dr-pargal-email.env` at 0600. The agent then:

1. Validates shapes and live-verifies each provider before sealing.
2. Seals `DPA_MAILJET_API_KEY`, `DPA_MAILJET_API_SECRET`, and `DPA_RESEND_API_KEY` into
   `/etc/dr-pargal/secrets/email.env` at 0600; reads back fingerprints; shreds the staging file.
3. Sends one real message through Resend and one through Mailjet to the private alert address.
4. Runs the forced-failure drill with `DPA_RESEND_ENDPOINT=http://127.0.0.1:9`; Mailjet must deliver
   exactly one message and the output must show `resend rejected` → `mailjet accepted`.
5. Records the provider message ids and the received `Authentication-Results` (SPF, DKIM, DMARC).
6. Owner approves the PR; merge; annotated tag; deploy; 22/22 tunnel smoke; `email_transport` green.

## 6. Not verified

- Live Resend and Mailjet delivery; provider acceptance is not inbox placement.
- SPF/DKIM/DMARC results on a received message; DNS selectors are observed, not the received headers.
- The live forced-failure drill.
- Staging runtime with `DPA_EMAIL_TRANSPORT=chain` and the sealed `email.env`.
- The weekly warm-up timer has not fired yet; its first run is the first receipt.
- Brevo live delivery remains blocked on the owner's phone verification.

## 7. Rollback

- Code: revert the merge commit; the previous image is `staging-2026.12.11.2`.
- Env: remove `DPA_EMAIL_TRANSPORT=chain` or set it to `log`; the worker returns to the log
  transport without a schema change.
- Database: migration `0005` is additive. It is not rolled back in place; the three tables remain and
  are ignored by the previous image. A forward migration would drop them if ever required.
- Units: disable `drpargal-email-warmup.timer`; the monitor falls back to local journal + ledger when
  `email.env`/`alert.env` are absent.
