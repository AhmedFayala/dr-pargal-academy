# Outbox dead-letter runbook

**Owner:** Ahmed (Lead Architect) is accountable for the queue; Hermes operates replays under his
authorization.
**Status:** The table, claim function, and retry columns are Increment 3; the worker's retry loop
and the dead-letter transition are implemented in Increment 4. This runbook is the agreed
procedure before the code exists.

## Lifecycle

`pending` → `processing` → `sent`, or `pending`/`processing` → `dead`.

- A worker claims up to 20 rows (hard cap 100) with `app.claim_outbox`, which uses
  `FOR UPDATE SKIP LOCKED` and increments `attempts` at claim time.
- On failure the worker sets `status='pending'`, records `last_error`, and schedules
  `next_attempt_at` with exponential backoff and jitter:
  `delay = min(30s × 2^(attempts-1), 1h) × (1 ± 0.2)`.
- When `attempts >= max_attempts` (default 8), the worker sets `status='dead'` and stops. There is
  no automatic retry from `dead`.

## Detection

```sql
select id, kind, to_email, template, attempts, max_attempts, last_error, updated_at
from email_outbox
where status = 'dead'
order by updated_at desc;
```

Also alert on a growing `pending` count older than one hour; that is a stalled worker, not a
dead letter.

## Triage before replay

1. Read `last_error`. Classify: provider outage, permanent address error, template/parameter bug,
   or credential failure.
2. A permanent address or template error is not replayed; fix the source flow and let the user
   request a new email.
3. A provider outage is replayed after the provider is healthy.
4. A credential failure is fixed and the worker restarted before any replay.

## Replay procedure

Replay one row at a time, with an audit record in the same transaction:

```sql
begin;

insert into audit_log (actor_type, actor_id, action, target_type, target_id, details)
values ('admin', '<admin-user-id>', 'outbox.replay', 'email_outbox', '<outbox-id>',
        jsonb_build_object('previous_attempts', <attempts>, 'reason', '<reason>'));

update email_outbox
set status = 'pending',
    attempts = 0,
    next_attempt_at = now(),
    locked_at = null,
    locked_by = null,
    last_error = null
where id = '<outbox-id>' and status = 'dead';

commit;
```

Rules:

- Replay is idempotent at the handler: the `dedupe_key` is unique, so a duplicate enqueue cannot
  create a second row, and the provider handler must treat `dedupe_key` as its idempotency key.
- Never replay a batch with a single `UPDATE ... WHERE status='dead'`; each row needs its own
  reason and audit entry.
- After replay, confirm the row reaches `sent`; if it returns to `dead`, stop and escalate.
- A replay during an incident is a Yellow action on a project-scoped table. A bulk replay or a
  schema change is Red and needs explicit authorization.

## Caps and escalation

- Batch size: 20 default, 100 hard maximum.
- Attempts: 8 default, 50 hard maximum (CHECK constraint).
- If more than 10 rows are dead in 24 hours, stop replaying and report to the Lead Architect with
  the error classes; that is a systemic failure, not a queue hiccup.

## Why the table is exempt from RLS

The worker claims rows for every user. A user-scoped policy would make delivery impossible. The
table has no user-facing read path; the residual risk is recorded in
`docs/security/database-hardening.md`.
