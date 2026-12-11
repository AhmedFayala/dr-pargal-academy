# ADR-0023: Multi-provider transactional email with ordered failover

**Status:** Accepted — owner-ratified 2026-12-11; merged via PR #33
**Date:** 2026-12-11
**Deciders:** Ahmed (Lead Architect), Hermes

## Context

ADR-0021 made Brevo the only external sender. Brevo is domain- and sender-verified but still
blocked on phone verification, so no provider key exists and live alert delivery is unverified
(KI-02). The owner has now activated two providers for `ahmedsaleh.pro` — Mailjet (free 200/day,
6,000/month) and Resend (free 100/day, 3,000/month) — and holds both API keys. Brevo joins later
as a third entry without a redesign. The sending identity is
`Dr. Pargal Academy <no-reply@ahmedsaleh.pro>`.

Two requirements dominate the design:

1. **Never send one message twice.** A slow or ambiguous provider response must not produce a
   duplicate verification code or reset email.
2. **Never depend on one provider.** Delivery is an ordered chain with per-provider health,
   bounded circuit breaking, and daily-cap awareness.

The outbox already carries one row per business event with a unique `dedupe_key`; its `params`
are sealed AES-256-GCM (ADR-0022). The missing layer is the provider chain and its durable
attempt record.

## Decision

### 1. Provider order

**Resend is primary; Mailjet is backup; Brevo is the third entry.** This reverses the order
proposed in the brief on evidence:

- Resend documents a true `Idempotency-Key` header on `POST /emails`, retained for 24 hours
  (`https://resend.com/docs/dashboard/emails/idempotency-keys`). A repeated request with the same
  key and payload returns the original response and creates no second email.
- Mailjet documents no idempotency key. `CustomID` is a correlation handle only; a retry of
  `POST /v3.1/send` can double-send (`https://dev.mailjet.com/docs/email-api/send-api-v31/tag-email-messages`,
  migration guidance at `https://bird.com/docs/guides/email/migrate/mailjet`).
- The no-duplicate requirement is a hard contract; provider order is a reversible method choice.
  The lower daily cap is handled by cap-aware failover: at 90% of Resend's 100/day the chain moves
  new traffic to Mailjet, which has twice the headroom.

The order is configuration (`DPA_EMAIL_PROVIDER_ORDER`), not code. Setting it to
`mailjet,resend,brevo` restores the brief's order without a deploy.

### 2. Exactly-once semantics

- The outbox row id is the message identity. It is sent as Resend's `Idempotency-Key` and as
  Mailjet's `CustomID`.
- **Accepted** (2xx with a provider message id): mark the row `sent`; one delivery.
- **Rejected** (4xx, 5xx, connection refused, DNS failure): the provider did not accept the
  message. Record the attempt and continue to the next provider. A 5xx is treated as
  non-acceptance by decision, matching the brief's failover requirement.
- **Ambiguous** (timeout, abort, connection reset after the request was written): the provider may
  have accepted. For an idempotent provider (Resend), retry the **same provider once** with the
  same idempotency key after a one-second pause. A second acceptance is still one delivery; a
  second ambiguous or rejected result is an honest failure. For a non-idempotent provider
  (Mailjet, Brevo after it joins), do **not** retry and do **not** fail over: mark the row `dead`
  with `ambiguous_delivery` and alert. This is the only honest option without provider-side
  idempotency.
- No path sends the same outbox row to two providers after an ambiguous result.

### 3. Health, circuit breaker, and caps

- Three consecutive rejections open a provider circuit for 5 minutes; each further failure doubles
  the window up to 1 hour. After `open_until`, the next message probes the provider; one success
  closes the circuit.
- Daily caps are read from configuration (Resend 100, Mailjet 200, Brevo 300) with a 10% reserve.
  At 90 accepted-or-ambiguous messages in a UTC day, the provider is skipped and traffic moves to
  the next entry. A `429` increments the rejection count and fails over immediately.
- `ambiguous` outcomes count against the cap because they may have consumed provider quota.
- Skipped providers are recorded (`skipped_circuit`, `skipped_cap`) so a silent queue cannot hide
  a dead chain.

### 4. Durable attempt ledger

Migration `0005` adds three global tables:

- `email_delivery_attempts` — one row per provider attempt: outbox id, outbox attempt number,
  provider, outcome, HTTP status, provider message id, bounded detail, timestamp. No code, token,
  recipient, or key is stored.
- `email_provider_daily` — accepted/rejected/ambiguous counts per provider per UTC day.
- `email_provider_health` — consecutive failures, `open_until`, last error, last success.

The tables have no user subject, so they are RLS-exempt for the same reason as `email_outbox`;
the written reason is added to `docs/security/database-hardening.md`. Only `dpa_app` writes them.

### 5. One chain, two callers

The provider adapters and chain live in a new `@dr-pargal/email` package with no external
dependencies. The worker renders the message through `@dr-pargal/i18n` and calls the chain with a
SQL ledger. The Increment 9 monitor no longer speaks Brevo directly: it invokes the same chain
through `/usr/local/sbin/drpargal-alert-send` with a file ledger, because alerting must still work
when the database is down. Both callers read the same provider order, keys, sender, timeouts, and
cap settings.

### 6. Warm backup and observability

- `drpargal-email-warmup.timer` sends one message through the backup provider weekly, proving the
  backup path and keeping the Mailjet account active (Mailjet deletes free accounts after 400 days
  of inactivity). The receipt is appended to `/var/lib/dr-pargal-email/warmup.jsonl`.
- A ninth monitor signal, `email_transport`, fails on any dead outbox row in the last 24 hours,
  any ambiguous attempt in the last 24 hours, or any open provider circuit.
- The alert destination remains only in `/etc/dr-pargal/secrets/alert.env`; the provider keys live
  only in `/etc/dr-pargal/secrets/email.env`. Neither file is in the repository.

## Alternatives rejected

- **Mailjet primary as proposed.** Higher cap, but no idempotency; every ambiguous timeout would
  become an honest failure on the dominant path. Resend primary makes the common path exactly-once
  and uses Mailjet's larger cap as overflow.
- **One provider with retries.** Rejected by the owner's ruling: one service is a single point of
  failure.
- **Provider SDKs.** Three SDKs add supply-chain and version surface for five HTTP fields each;
  the adapters are small, testable, and use the runtime `fetch`.
- **Retry after ambiguity at Mailjet.** Would duplicate messages when the first request was in
  fact accepted.
- **Fail over after ambiguity.** Would send the same message through two providers.
- **In-memory circuit state.** Lost on restart; a restart would reopen a failing provider
  immediately. The worker uses PostgreSQL; the alert CLI uses an atomic 0600 file.
- **Alerting through the outbox.** The database is one of the signals; an alert about a database
  outage cannot depend on inserting a row.

## Consequences

- New package `packages/email`, migration `0005`, worker wiring, monitor signal, warm-up timer,
  and two sealed env files.
- `DPA_EMAIL_TRANSPORT=chain` is the new worker mode; `log` remains for development. `brevo` as a
  single transport is retired but Brevo remains a chain entry.
- Ambiguous Mailjet failures are dead letters by design. The alert signal and the attempt ledger
  make them visible; an operator decides whether to re-issue the message.
- Resend's 24-hour idempotency window bounds the retry path. The outbox backoff caps at 6 hours,
  so every retry stays inside the window.
- Provider webhooks (bounce/complaint) remain out of scope; delivery acceptance is the contract,
  not final inbox placement.
- Adding Brevo is configuration only: add its key and include `brevo` in the order.

## Evidence

- Resend idempotency: `https://resend.com/docs/dashboard/emails/idempotency-keys` (header, 24 h,
  1–256 characters); `https://emulate.dev/docs/resend` (same key + payload returns the original
  response, 409 on a different payload).
- Mailjet `CustomID`: `https://dev.mailjet.com/docs/email-api/send-api-v31/tag-email-messages`;
  no documented idempotency key; migration guidance states `CustomID` does not deduplicate.
- DNS observed 2026-12-11: SPF includes `spf.mailjet.com`, `_spf.mx.cloudflare.net`, and
  `spf.sendinblue.com`; `mailjet._domainkey` and `resend._domainkey` TXT records exist; DMARC is
  `p=quarantine`; `send.ahmedsaleh.pro` carries Resend's return-path SPF.
