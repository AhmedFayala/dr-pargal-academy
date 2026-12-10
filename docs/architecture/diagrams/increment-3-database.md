# Increment 3 database architecture

**Type:** Diagram source (Mermaid). Rendered by GitHub and any Mermaid-capable viewer.
**Scope:** roles, schema groups, RLS path, and the migration job.

```mermaid
flowchart LR
  subgraph Callers
    API[API process<br/>dpa_app]
    WORKER[Worker process<br/>dpa_app]
    REPORT[Reporting<br/>dpa_readonly]
    MIGJOB[Migration job<br/>dpa_migrator]
  end

  subgraph PostgreSQL["PostgreSQL 18.7"]
    subgraph Subject["User-subject tables — RLS enabled, default deny"]
      USERS[users]
      CONSENT[consent_records]
      GUARDIAN[guardian_consents]
      LEDGER[entitlement_events<br/>append-only]
      ORDERS[orders]
      SESSIONS[playback_sessions]
      PLAYBACK[playback_events<br/>append-only]
      VIEW[entitlement_access<br/>security_invoker view]
    end
    subgraph Global["Global tables — exempt, reason in security doc"]
      COURSES[courses]
      CONFIG[app_config]
      RELEASES[app_releases]
      POLICIES[consent_policies]
      PAYEV[payment_events]
      OUTBOX[email_outbox]
      AUDIT[audit_log<br/>append-only]
    end
    FUNCS["app schema<br/>current_user_id()<br/>auth_user_by_email()<br/>claim_outbox()"]
  end

  API -->|SET app.user_id| FUNCS
  API --> Subject
  API --> Global
  WORKER -->|claim_outbox| OUTBOX
  REPORT -->|read-all policy| LEDGER
  REPORT --> AUDIT
  MIGJOB -->|DDL + migrations| PostgreSQL
  FUNCS -->|definer read| USERS
```

```mermaid
erDiagram
  users ||--o{ consent_records : accepts
  consent_policies ||--o{ consent_records : versions
  users ||--o{ guardian_consents : guardian_seam
  users ||--o{ entitlement_events : owns
  courses ||--o{ entitlement_events : grants
  users ||--o{ orders : places
  courses ||--o{ orders : sells
  orders ||--o{ payment_events : reconciled_by
  users ||--o{ playback_sessions : watches
  courses ||--o{ playback_sessions : contains
  playback_sessions ||--o{ playback_events : emits
  users ||--o{ playback_events : subject
```

## Reading notes

- `entitlement_access` is not a table; it derives the latest event per `(user, course)` and is
  read through `security_invoker`, so the caller's RLS applies.
- `payment_events` is the only table that references an order without a user subject; it is
  ingestion-only and has no student-facing read.
- `audit_log` has no user subject; the app can insert but not read.
- The migration job is the only `dpa_migrator` session; it owns the objects and is not exposed to
  the API.
