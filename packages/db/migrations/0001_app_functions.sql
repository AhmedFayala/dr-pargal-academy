-- 0001 — database functions, triggers, and the derived entitlement view.
-- Applied by the dpa_migrator role through src/migrate.ts. Forward-only.

CREATE SCHEMA IF NOT EXISTS app;

REVOKE ALL ON SCHEMA app FROM PUBLIC;
GRANT USAGE ON SCHEMA app TO dpa_app, dpa_readonly;

-- The only source of the request subject for RLS. An unset or empty setting
-- yields NULL, so every policy denies by default.
CREATE OR REPLACE FUNCTION app.current_user_id()
RETURNS uuid
LANGUAGE sql
STABLE
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT nullif(current_setting('app.user_id', true), '')::uuid
$$;

REVOKE ALL ON FUNCTION app.current_user_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.current_user_id() TO dpa_app;

-- Login must resolve an email before a subject exists. This SECURITY DEFINER
-- function is the only pre-auth read path; it returns exactly one row and the
-- columns the password check needs. It is owned by the table owner, which is
-- not the app role, and its search_path is pinned.
CREATE OR REPLACE FUNCTION app.auth_user_by_email(p_email text)
RETURNS TABLE (
  id uuid,
  email text,
  password_hash text,
  status text,
  email_verified_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT u.id, u.email, u.password_hash, u.status, u.email_verified_at
  FROM public.users AS u
  WHERE u.email = lower(p_email)
  LIMIT 1
$$;

REVOKE ALL ON FUNCTION app.auth_user_by_email(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.auth_user_by_email(text) TO dpa_app;

-- Claim a bounded batch of due outbox rows without two workers taking the same
-- row. The worker owns retry/backoff/jitter and the dead-letter transition.
CREATE OR REPLACE FUNCTION app.claim_outbox(
  p_limit integer DEFAULT 20,
  p_worker text DEFAULT 'worker'
)
RETURNS SETOF public.email_outbox
LANGUAGE sql
SET search_path = public, pg_temp
AS $$
  WITH claimed AS (
    SELECT o.id
    FROM public.email_outbox AS o
    WHERE o.status = 'pending'
      AND o.next_attempt_at <= now()
    ORDER BY o.next_attempt_at
    LIMIT greatest(1, least(coalesce(p_limit, 20), 100))
    FOR UPDATE SKIP LOCKED
  )
  UPDATE public.email_outbox AS o
  SET status = 'processing',
      locked_at = now(),
      locked_by = p_worker,
      attempts = o.attempts + 1,
      updated_at = now()
  FROM claimed AS c
  WHERE o.id = c.id
  RETURNING o.*
$$;

REVOKE ALL ON FUNCTION app.claim_outbox(integer, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.claim_outbox(integer, text) TO dpa_app;

-- Append-only enforcement at the database level, independent of grants.
CREATE OR REPLACE FUNCTION app.deny_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  RAISE EXCEPTION 'append-only table % rejects %', TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'restrict_violation';
END;
$$;

CREATE TRIGGER entitlement_events_append_only
  BEFORE UPDATE OR DELETE ON public.entitlement_events
  FOR EACH ROW EXECUTE FUNCTION app.deny_mutation();

CREATE TRIGGER playback_events_append_only
  BEFORE UPDATE OR DELETE ON public.playback_events
  FOR EACH ROW EXECUTE FUNCTION app.deny_mutation();

CREATE TRIGGER audit_log_append_only
  BEFORE UPDATE OR DELETE ON public.audit_log
  FOR EACH ROW EXECUTE FUNCTION app.deny_mutation();

CREATE OR REPLACE FUNCTION app.touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER users_touch_updated_at
  BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION app.touch_updated_at();

CREATE TRIGGER guardian_consents_touch_updated_at
  BEFORE UPDATE ON public.guardian_consents
  FOR EACH ROW EXECUTE FUNCTION app.touch_updated_at();

CREATE TRIGGER orders_touch_updated_at
  BEFORE UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION app.touch_updated_at();

CREATE TRIGGER app_config_touch_updated_at
  BEFORE UPDATE ON public.app_config
  FOR EACH ROW EXECUTE FUNCTION app.touch_updated_at();

CREATE TRIGGER courses_touch_updated_at
  BEFORE UPDATE ON public.courses
  FOR EACH ROW EXECUTE FUNCTION app.touch_updated_at();

CREATE TRIGGER email_outbox_touch_updated_at
  BEFORE UPDATE ON public.email_outbox
  FOR EACH ROW EXECUTE FUNCTION app.touch_updated_at();

-- Access is derived, never stored: the latest event for (user, course) decides.
-- security_invoker makes the view obey the caller's RLS policies.
CREATE VIEW public.entitlement_access
WITH (security_invoker = true)
AS
SELECT DISTINCT ON (e.user_id, e.course_id)
  e.user_id,
  e.course_id,
  e.event_type,
  e.occurred_at,
  (e.event_type = 'grant') AS has_access
FROM public.entitlement_events AS e
ORDER BY e.user_id, e.course_id, e.occurred_at DESC, e.id DESC;
