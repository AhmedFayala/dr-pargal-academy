# ADR-0028: Dashboard correction round — behavior truth, tables, and consistency

**Status:** Accepted — owner assignment 2026-12-18 (the 11-defect correction brief)
**Date:** 2026-12-18
**Deciders:** Ahmed (Lead Architect), Hermes
**Implements:** owner brief "What We Are Discussing" (2026-12-18); Increment 6 dashboard
**Change class:** C2 — public contract, migration 0011, design-token layout, admin UI

## Context

The owner's full non-mutating inspection confirmed eleven defects across three linked areas:
behavior truth (search, course detail, Overview KPI, audit semantics, dialog primary actions),
the table system (column integrity and wide-desktop layout), and consistency (date controls,
numeral policy, course/lecture affordances). The foundation — identity, sign-in, confirmation
code, Arabic/English, light/dark — is working and is not reopened. The brief authorizes the
smallest backend change needed for the KPI and audit items and requires every other premise to
be fixed at its root, not cell by cell.

This ADR records the four decisions that change a contract, a schema, a published token, or a
shared display rule. UI defect fixes that do not change a contract are recorded in the work
record (`docs/verification/INCREMENT-6-DASHBOARD-CORRECTIONS.md`), not here.

## Decision

### 1. Overview "Payments awaiting verification" is a real count

`AdminOverviewKpis` gains `pendingPayments: integer ≥ 0`. Its definition is exactly:

```sql
select count(*) from orders where status = 'pending'
```

`pending` is the only order state that is recorded but not settled: `paid`, `refunded`,
`failed`, and `cancelled` are all terminal for this purpose. The count is the same set the
Payments section shows when filtered to `status=pending`; the KPI label and the filter therefore
mean one thing. The card's meta line states the definition ("Orders in pending status"). The
count is computed by the overview endpoint, never estimated in the client.

Rejected alternatives: counting manual-transfer orders only (the API does not distinguish an
awaiting-verification manual order from any other pending order, and inventing that predicate
would make the KPI and the list disagree); counting `payment_events` with `status='received'`
(a provider event can exist for an order that is already paid; it is not the same concept);
leaving the gap statement (the brief requires the number, and the endpoint can compute it).

### 2. Audit distinguishes denied-before-execution from failure

The audit outcome enum is extended from `success | failure` to
`success | failure | denied` (migration 0011 relaxes `audit_log_outcome_ck`).

- `denied` — the action was refused **before execution** because a required confirmation was
  absent, invalid, expired, or bound to another action. Nothing ran. `requireSensitiveStepUp`
  writes this outcome (replacing the previous `failure`) with `details.reason =
  "step_up_required"`.
- `failure` — an action ran or was attempted and failed for a business or internal reason
  (validation, conflict, dependency, server error). A real CSV generation failure is recorded
  as `failure` with its error code, so it remains distinguishable from a cancel.

Cancelling the confirmation dialog leaves the server-observable truth: the request that opened
the dialog was denied before execution. The client sends nothing after a cancel, so no success
row is written. A successful confirmation and replay writes `denied` then `success`; that is
the true history, not a failed export. The audit list renders the new outcome with its own
label and tone; existing rows are untouched (append-only).

Rejected alternatives: not auditing the initial 403 (loses the refusal trail the security
model requires); a client "cancelled" call (a client claim is not evidence, and abandoning the
dialog is indistinguishable from closing the tab); reusing `failure` with a detail flag (the
list's outcome column would still say "Failure", which is the defect).

### 3. Wide-desktop content uses the available width

The published `layout-content` measure stays **1120 px** for the reading layout. A new
`layout-content-wide` token (**1600 px**) applies at viewports **≥ 1800 px**, where the shell
otherwise centres a 1120 px column inside ~1600 px of main area and compresses tables. One
container still governs header, page and content; the change is a width, not a second grid.
Below 1800 px nothing moves. Text-bearing elements keep short measures; the added width is
used by tables, KPI cards and the chart.

Rejected alternatives: removing the cap entirely (text lines and controls become unreadably
wide at 2560 px); widening only tables (breaks the one-container rule and produces misaligned
headers); a per-section width prop (duplicates the layout decision in seven places).

### 4. Dates and numerals are one deliberate system

- **Date control.** The Reports range uses an in-system accessible calendar dialog built from
  the design tokens, not the browser-native picker (whose popup cannot be themed or localized
  and shows Latin digits in the Arabic UI). The visible value stays a localized date in the
  page language. This removes the last native control whose appearance the product does not own.
- **Date format.** Date-only values and the date portion of timestamps use the locale's
  **short** date (`Intl` with the page locale); timestamps append the locale's short time.
  Reports buckets, table rows and date fields therefore agree on the date form.
- **Numerals.** Human-facing numerals use the page locale's numbering system: Arabic-Indic
  (`arab`) for `ar`, Latin (`latn`) for `en`. Machine identifiers — course slugs, audit action
  names, UUIDs, CSRF header names — stay Latin because they are literal protocol values, and
  numeric inputs accept both Arabic-Indic and Latin digits (normalised to ASCII before parsing)
  so the Arabic helper text and the accepted input agree. No surface mixes numbering systems
  inside one table family.

Rejected alternatives: forcing Latin digits everywhere (contradicts the Arabic-first ruling and
the existing D1/i18n decision); forcing Arabic-Indic on identifiers (breaks copy/paste and
protocol values); keeping the native picker and documenting its appearance (the brief asks for
proof or replacement, and the popup is not stylable).

## Consequences

- The contract snapshot and generated client change (`pendingPayments`, `denied` outcome).
- Migration 0011 is additive to the check constraint; rollback restores the two-value
  constraint after no `denied` rows remain, or keeps it (denied rows remain readable).
- Receipts gain a table-integrity probe (token-safe wrapping at 320/390/768/1440/1920 in ar/en,
  light/dark), a numerals probe, and a date-control probe.
- Refusals previously counted as `failure` in audit reconciliation become `denied`; tests and
  receipts are updated to the new label, and business failures stay `failure`.
- No production, gate, owner-account, seed meaning, session-lifetime, step-up classification or
  confirmation-code behaviour changes. Staging only.
