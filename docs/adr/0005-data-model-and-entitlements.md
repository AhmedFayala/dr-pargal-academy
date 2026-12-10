# ADR-0005: Data model and entitlement ledger

**Status:** Accepted — owner ruling, 2026-12-10; the clause "No RLS in v1; one API owns authorization" is superseded by ADR-0015 on its adoption
**Date:** 2026-12-10
**Deciders:** Ahmed (Lead Architect), Hermes

## Context

Access must survive refunds, chargebacks, manual grants, and reconciliation. A bare subscription flag loses history and cannot explain why a student has access.

## Decision

- **Append-only `entitlement_events`** with `grant`, `revoke`, `refund`, and `chargeback`; each event has an actor, reason, source, external reference, and unique idempotency key.
- Access is a **derived fact**: a grant exists and no later revoke/refund/chargeback for the same `(user, course)`.
- The app role has `INSERT`/`SELECT` on the ledger, not `UPDATE`/`DELETE`. Corrections are new events.
- Payment webhooks land in `payment_events` with a unique provider event ID before processing.
- Orders, playback sessions, playback events, audit log, email outbox, and app config are separate tables.
- Money is integer piastres + ISO currency. Times are `timestamptz` UTC. IDs are UUIDv7 where supported (PostgreSQL 18), else UUIDv4.
- Database roles: `dpa_owner` (NOLOGIN), `dpa_migrator` (DDL), `dpa_app` (DML), `dpa_readonly` (SELECT). No superuser in the app. No RLS in v1; one API owns authorization.

## Alternatives rejected

| Alternative | Reason |
|---|---|
| Mutable `is_subscribed` flag | No history, no refund/chargeback explanation |
| Auto-grant on unique amount match | The prior review correctly calls this weak; admin confirms |
| RLS as the primary boundary | One API, no direct client DB access; RLS adds complexity without a second consumer |
| Float money | Rounding and reconciliation errors |

## Consequences

- Every access decision is explainable from events.
- Duplicate webhooks are harmless.
- Reporting reads events or a materialized view; no destructive updates.
- A future second service can add RLS without changing the ledger.

## Evidence

- Proposal §3.4.
