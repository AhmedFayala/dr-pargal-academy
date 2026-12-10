-- 0002 — least-privilege grants and row-level security.
-- Roles are created by infra/postgres/bootstrap.sql before this migration runs.
-- Forward-only. Every user-data table is RLS-enabled with default deny; the
-- exempt tables are global tables without a user subject and are named with a
-- written reason in docs/security/database-hardening.md.

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC;

-- Global catalog and configuration: readable, never writable by the app role.
GRANT SELECT ON public.courses TO dpa_app, dpa_readonly;
GRANT SELECT ON public.app_config TO dpa_app, dpa_readonly;
GRANT SELECT ON public.app_releases TO dpa_app, dpa_readonly;
GRANT SELECT ON public.consent_policies TO dpa_app, dpa_readonly;

-- Identity. The app may create the user it is acting as, read its own row,
-- and update only the columns its flows own. email_verified_at and status are
-- included for the Increment 4 verification flow.
GRANT SELECT ON public.users TO dpa_app;
GRANT INSERT (id, email, password_hash, status, locale, display_name)
  ON public.users TO dpa_app;
GRANT UPDATE (display_name, locale, password_hash, status, email_verified_at,
              last_login_at, updated_at)
  ON public.users TO dpa_app;

GRANT SELECT, INSERT ON public.consent_records TO dpa_app;
GRANT SELECT, INSERT ON public.guardian_consents TO dpa_app;
GRANT UPDATE (status, granted_at, revoked_at, updated_at)
  ON public.guardian_consents TO dpa_app;

-- Append-only ledger and telemetry: INSERT and SELECT only. No UPDATE/DELETE.
GRANT SELECT, INSERT ON public.entitlement_events TO dpa_app;
GRANT SELECT, INSERT ON public.playback_events TO dpa_app;

GRANT SELECT, INSERT ON public.orders TO dpa_app;
GRANT SELECT, INSERT ON public.payment_events TO dpa_app;

GRANT SELECT, INSERT ON public.playback_sessions TO dpa_app;
GRANT UPDATE (ended_at, last_position_seconds)
  ON public.playback_sessions TO dpa_app;

-- Queue worker uses the same app role; the table has no user subject.
GRANT SELECT, INSERT ON public.email_outbox TO dpa_app;
GRANT UPDATE (status, attempts, next_attempt_at, locked_at, locked_by,
              last_error, updated_at, sent_at)
  ON public.email_outbox TO dpa_app;

-- Audit is write-only for the app. Reads belong to the reporting role.
GRANT INSERT ON public.audit_log TO dpa_app;
GRANT USAGE, SELECT ON SEQUENCE public.audit_log_id_seq TO dpa_app;

GRANT EXECUTE ON FUNCTION app.auth_user_by_email(text) TO dpa_app;
GRANT EXECUTE ON FUNCTION app.claim_outbox(integer, text) TO dpa_app;

-- Reporting role: no identity table, no payment payload, no outbox contents.
GRANT SELECT ON public.entitlement_events TO dpa_readonly;
GRANT SELECT ON public.audit_log TO dpa_readonly;
GRANT SELECT ON public.entitlement_access TO dpa_app, dpa_readonly;

-- Row-level security: default deny for every table with a user subject.
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consent_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guardian_consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.entitlement_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.playback_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.playback_events ENABLE ROW LEVEL SECURITY;

-- users
CREATE POLICY users_select_own ON public.users
  FOR SELECT TO dpa_app
  USING (id = app.current_user_id());
CREATE POLICY users_insert_own ON public.users
  FOR INSERT TO dpa_app
  WITH CHECK (id = app.current_user_id());
CREATE POLICY users_update_own ON public.users
  FOR UPDATE TO dpa_app
  USING (id = app.current_user_id())
  WITH CHECK (id = app.current_user_id());

-- consent_records
CREATE POLICY consent_records_select_own ON public.consent_records
  FOR SELECT TO dpa_app
  USING (user_id = app.current_user_id());
CREATE POLICY consent_records_insert_own ON public.consent_records
  FOR INSERT TO dpa_app
  WITH CHECK (user_id = app.current_user_id());

-- guardian_consents
CREATE POLICY guardian_consents_select_own ON public.guardian_consents
  FOR SELECT TO dpa_app
  USING (user_id = app.current_user_id());
CREATE POLICY guardian_consents_insert_own ON public.guardian_consents
  FOR INSERT TO dpa_app
  WITH CHECK (user_id = app.current_user_id());
CREATE POLICY guardian_consents_update_own ON public.guardian_consents
  FOR UPDATE TO dpa_app
  USING (user_id = app.current_user_id())
  WITH CHECK (user_id = app.current_user_id());

-- entitlement_events: no UPDATE or DELETE policy exists, so those operations
-- are denied by default even before the missing grant is considered.
CREATE POLICY entitlement_events_select_own ON public.entitlement_events
  FOR SELECT TO dpa_app
  USING (user_id = app.current_user_id());
CREATE POLICY entitlement_events_insert_own ON public.entitlement_events
  FOR INSERT TO dpa_app
  WITH CHECK (user_id = app.current_user_id());

-- orders
CREATE POLICY orders_select_own ON public.orders
  FOR SELECT TO dpa_app
  USING (user_id = app.current_user_id());
CREATE POLICY orders_insert_own ON public.orders
  FOR INSERT TO dpa_app
  WITH CHECK (user_id = app.current_user_id());

-- playback_sessions
CREATE POLICY playback_sessions_select_own ON public.playback_sessions
  FOR SELECT TO dpa_app
  USING (user_id = app.current_user_id());
CREATE POLICY playback_sessions_insert_own ON public.playback_sessions
  FOR INSERT TO dpa_app
  WITH CHECK (user_id = app.current_user_id());
CREATE POLICY playback_sessions_update_own ON public.playback_sessions
  FOR UPDATE TO dpa_app
  USING (user_id = app.current_user_id())
  WITH CHECK (user_id = app.current_user_id());

-- playback_events: append-only, like the entitlement ledger.
CREATE POLICY playback_events_select_own ON public.playback_events
  FOR SELECT TO dpa_app
  USING (user_id = app.current_user_id());
CREATE POLICY playback_events_insert_own ON public.playback_events
  FOR INSERT TO dpa_app
  WITH CHECK (user_id = app.current_user_id());

-- The reporting role is allowed to read the whole ledger; the app role never is.
CREATE POLICY entitlement_events_readonly_all ON public.entitlement_events
  FOR SELECT TO dpa_readonly
  USING (true);
