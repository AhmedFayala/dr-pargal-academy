DROP INDEX "entitlement_events_user_course_time_idx";--> statement-breakpoint
ALTER TABLE "entitlement_events" ADD COLUMN "seq" bigint NOT NULL GENERATED ALWAYS AS IDENTITY (sequence name "entitlement_events_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1);--> statement-breakpoint
CREATE INDEX "entitlement_events_user_course_seq_idx" ON "entitlement_events" USING btree ("user_id","course_id","seq" DESC NULLS LAST);--> statement-breakpoint

-- Everything below is hand-written for Increment 5 (ADR-0018). The app role keeps its
-- INSERT/SELECT grants and its own-row RLS policies; the cross-subject admin append is a
-- SECURITY DEFINER function, so no table grant changes.

-- A junk key would sit in the ledger forever; match the idempotency_records bound.
ALTER TABLE "entitlement_events"
  ADD CONSTRAINT "entitlement_events_idempotency_key_ck"
  CHECK (length("idempotency_key") between 16 and 128);--> statement-breakpoint

-- Derived access, now ordered by the database-assigned total order. `seq` is appended as
-- the last column so CREATE OR REPLACE VIEW stays legal and the existing grants survive.
CREATE OR REPLACE VIEW public.entitlement_access
WITH (security_invoker = true)
AS
SELECT DISTINCT ON (e.user_id, e.course_id)
  e.user_id,
  e.course_id,
  e.event_type,
  e.occurred_at,
  (e.event_type = 'grant') AS has_access,
  e.seq
FROM public.entitlement_events AS e
ORDER BY e.user_id, e.course_id, e.seq DESC;--> statement-breakpoint

-- The only cross-subject ledger write path (ADR-0015 §Amendment, ADR-0018 item 3).
-- The admin gate is the WHERE clause of the inserting statement: no SELECT decides whether
-- the write may happen, and the audit row is written in the same transaction as the event.
CREATE OR REPLACE FUNCTION app.append_entitlement(
  p_actor_id uuid,
  p_user_id uuid,
  p_course_id uuid,
  p_event_type text,
  p_reason text,
  p_source text,
  p_external_ref text,
  p_idempotency_key text,
  p_request_id text,
  p_ip inet,
  p_user_agent text
)
RETURNS TABLE (
  id uuid,
  seq bigint,
  user_id uuid,
  course_id uuid,
  event_type text,
  actor_type text,
  actor_id uuid,
  reason text,
  source text,
  external_ref text,
  idempotency_key text,
  occurred_at timestamptz,
  created_at timestamptz,
  inserted boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
#variable_conflict use_column
DECLARE
  v_id uuid;
  v_seq bigint;
BEGIN
  INSERT INTO public.entitlement_events AS e
    (user_id, course_id, event_type, actor_type, actor_id, reason, source,
     external_ref, idempotency_key)
  SELECT p_user_id, p_course_id, p_event_type, 'admin', p_actor_id,
         p_reason, p_source, p_external_ref, p_idempotency_key
    FROM public.users AS u
   WHERE u.id = p_actor_id
     AND u.role = 'admin'
     AND u.status = 'active'
  ON CONFLICT (idempotency_key) DO NOTHING
  RETURNING e.id, e.seq INTO v_id, v_seq;

  IF v_id IS NOT NULL THEN
    INSERT INTO public.audit_log
      (actor_type, actor_id, action, target_type, target_id,
       request_id, ip, user_agent, details)
    VALUES
      ('admin', p_actor_id, 'entitlement.' || p_event_type, 'entitlement_event',
       v_id::text, p_request_id, p_ip, p_user_agent,
       jsonb_build_object(
         'eventId', v_id,
         'seq', v_seq,
         'userId', p_user_id,
         'courseId', p_course_id,
         'eventType', p_event_type,
         'reason', p_reason,
         'source', p_source,
         'externalRef', p_external_ref,
         'idempotencyKey', p_idempotency_key
       ));

    RETURN QUERY
      SELECT e.id, e.seq, e.user_id, e.course_id, e.event_type, e.actor_type,
             e.actor_id, e.reason, e.source, e.external_ref, e.idempotency_key,
             e.occurred_at, e.created_at, true
        FROM public.entitlement_events AS e
       WHERE e.id = v_id;
    RETURN;
  END IF;

  -- No insert: the key already exists (replay) or the actor is not an active admin.
  -- The replay read is gated by the same admin check, so a non-admin cannot probe keys.
  RETURN QUERY
    SELECT e.id, e.seq, e.user_id, e.course_id, e.event_type, e.actor_type,
           e.actor_id, e.reason, e.source, e.external_ref, e.idempotency_key,
           e.occurred_at, e.created_at, false
      FROM public.entitlement_events AS e
     WHERE e.idempotency_key = p_idempotency_key
       AND EXISTS (
         SELECT 1
           FROM public.users AS u
          WHERE u.id = p_actor_id
            AND u.role = 'admin'
            AND u.status = 'active'
       );
END;
$$;--> statement-breakpoint

REVOKE ALL ON FUNCTION app.append_entitlement(uuid, uuid, uuid, text, text, text, text, text, text, inet, text) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.append_entitlement(uuid, uuid, uuid, text, text, text, text, text, text, inet, text) TO dpa_app;
