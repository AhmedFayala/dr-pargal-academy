-- 0010 — subscription upgrades, plan association, and access expiry (ADR-0027, spec 0008).
-- The ledger stays append-only and access stays derived. Every grant now carries the plan
-- it bought, the value actually paid, the credit carried from a previous plan, and its
-- expiry; the view derives access from the latest event and its expiry.

ALTER TABLE "entitlement_events"
  ADD COLUMN "plan_id" uuid,
  ADD COLUMN "plan_duration_days" integer,
  ADD COLUMN "amount_paid_piastres" bigint DEFAULT 0 NOT NULL,
  ADD COLUMN "deducted_piastres" bigint DEFAULT 0 NOT NULL,
  ADD COLUMN "remaining_days" integer DEFAULT 0 NOT NULL,
  ADD COLUMN "previous_plan_id" uuid,
  ADD COLUMN "expires_at" timestamp with time zone;--> statement-breakpoint

ALTER TABLE "entitlement_events"
  ADD CONSTRAINT "entitlement_events_plan_id_plans_id_fk"
  FOREIGN KEY ("plan_id") REFERENCES "public"."plans"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entitlement_events"
  ADD CONSTRAINT "entitlement_events_previous_plan_id_plans_id_fk"
  FOREIGN KEY ("previous_plan_id") REFERENCES "public"."plans"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint

-- Existing grants are mapped to the plan their paid order bought (same course, same
-- amount). A grant with no order is accepted only when the course has exactly one plan.
-- The migration fails loudly if any legacy grant cannot be associated. Legacy access was
-- granted before expiry existed, so it must not lose access because of the migration:
-- a finite legacy grant starts its full purchased duration on the migration day.
DO $$
DECLARE
  ev record;
  v_order_amount bigint;
  v_plan uuid;
  v_duration integer;
  v_plan_count integer;
BEGIN
  -- The append-only trigger blocks every UPDATE, including this one-time backfill.
  -- It is disabled only for the loop and re-enabled on both the normal and error path.
  ALTER TABLE public.entitlement_events DISABLE TRIGGER entitlement_events_append_only;
  BEGIN
    FOR ev IN
      SELECT id, course_id, occurred_at, external_ref
        FROM public.entitlement_events
       WHERE event_type = 'grant'
       ORDER BY seq
    LOOP
      v_order_amount := NULL;
      IF ev.external_ref IS NOT NULL THEN
        SELECT o.amount_piastres INTO v_order_amount
          FROM public.orders AS o
         WHERE o.id::text = ev.external_ref
           AND o.course_id = ev.course_id
         LIMIT 1;
      END IF;

      v_plan := NULL;
      v_duration := NULL;
      SELECT p.id, p.duration_days INTO v_plan, v_duration
        FROM public.plans AS p
       WHERE p.course_id = ev.course_id
         AND (
           (v_order_amount IS NOT NULL AND p.price_piastres = v_order_amount)
           OR (
             v_order_amount IS NULL
             AND (SELECT count(*) FROM public.plans AS p2 WHERE p2.course_id = ev.course_id) = 1
           )
         )
       ORDER BY p.slug
       LIMIT 1;

      IF v_plan IS NULL THEN
        SELECT count(*) INTO v_plan_count FROM public.plans AS p WHERE p.course_id = ev.course_id;
        RAISE EXCEPTION 'cannot backfill plan for entitlement grant % (course has % plans, amount %)',
          ev.id, v_plan_count, coalesce(v_order_amount::text, 'none');
      END IF;

      UPDATE public.entitlement_events
         SET plan_id = v_plan,
             plan_duration_days = v_duration,
             amount_paid_piastres = coalesce(v_order_amount, 0),
             expires_at = CASE
               WHEN v_duration IS NULL THEN NULL
               ELSE now() + make_interval(days => v_duration)
             END
       WHERE id = ev.id;
    END LOOP;
  EXCEPTION WHEN OTHERS THEN
    ALTER TABLE public.entitlement_events ENABLE TRIGGER entitlement_events_append_only;
    RAISE;
  END;
  ALTER TABLE public.entitlement_events ENABLE TRIGGER entitlement_events_append_only;
END $$;--> statement-breakpoint

ALTER TABLE "entitlement_events"
  ADD CONSTRAINT "entitlement_events_plan_ck"
  CHECK (
    (event_type = 'grant' AND plan_id IS NOT NULL)
    OR (event_type <> 'grant' AND plan_id IS NULL)
  );--> statement-breakpoint
ALTER TABLE "entitlement_events"
  ADD CONSTRAINT "entitlement_events_duration_ck"
  CHECK (plan_duration_days IS NULL OR plan_duration_days > 0);--> statement-breakpoint
ALTER TABLE "entitlement_events"
  ADD CONSTRAINT "entitlement_events_plan_duration_ck"
  CHECK (
    event_type <> 'grant'
    OR ((plan_duration_days IS NULL) = (expires_at IS NULL))
  );--> statement-breakpoint
ALTER TABLE "entitlement_events"
  ADD CONSTRAINT "entitlement_events_amount_paid_ck"
  CHECK (amount_paid_piastres >= 0);--> statement-breakpoint
ALTER TABLE "entitlement_events"
  ADD CONSTRAINT "entitlement_events_deducted_ck"
  CHECK (deducted_piastres >= 0);--> statement-breakpoint
ALTER TABLE "entitlement_events"
  ADD CONSTRAINT "entitlement_events_remaining_ck"
  CHECK (remaining_days >= 0);--> statement-breakpoint

-- Derived access now honours expiry. The existing columns keep their names, types and
-- order; the two new columns are appended so CREATE OR REPLACE VIEW stays legal and the
-- existing grants survive.
CREATE OR REPLACE VIEW public.entitlement_access
WITH (security_invoker = true)
AS
SELECT DISTINCT ON (e.user_id, e.course_id)
  e.user_id,
  e.course_id,
  e.event_type,
  e.occurred_at,
  (e.event_type = 'grant' AND (e.expires_at IS NULL OR e.expires_at > now())) AS has_access,
  e.seq,
  e.plan_id,
  e.expires_at
FROM public.entitlement_events AS e
ORDER BY e.user_id, e.course_id, e.seq DESC;--> statement-breakpoint

-- The single cross-subject ledger write path now carries the subscription snapshot and
-- writes the complete operation into the entitlement audit row in the same transaction.
DROP FUNCTION app.append_entitlement(uuid, uuid, uuid, text, text, text, text, text, text, inet, text);--> statement-breakpoint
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
  p_user_agent text,
  p_plan_id uuid,
  p_plan_duration_days integer,
  p_amount_paid_piastres bigint,
  p_deducted_piastres bigint,
  p_remaining_days integer,
  p_previous_plan_id uuid,
  p_expires_at timestamptz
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
  plan_id uuid,
  plan_duration_days integer,
  amount_paid_piastres bigint,
  deducted_piastres bigint,
  remaining_days integer,
  previous_plan_id uuid,
  expires_at timestamptz,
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
     external_ref, idempotency_key, plan_id, plan_duration_days,
     amount_paid_piastres, deducted_piastres, remaining_days,
     previous_plan_id, expires_at)
  SELECT p_user_id, p_course_id, p_event_type, 'admin', p_actor_id,
         p_reason, p_source, p_external_ref, p_idempotency_key,
         p_plan_id, p_plan_duration_days, coalesce(p_amount_paid_piastres, 0),
         coalesce(p_deducted_piastres, 0), coalesce(p_remaining_days, 0),
         p_previous_plan_id, p_expires_at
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
         'idempotencyKey', p_idempotency_key,
         'planBefore', p_previous_plan_id,
         'planAfter', p_plan_id,
         'amountPaid', coalesce(p_amount_paid_piastres, 0),
         'deductedValue', coalesce(p_deducted_piastres, 0),
         'remainingDays', coalesce(p_remaining_days, 0),
         'newExpiry', p_expires_at
       ));

    RETURN QUERY
      SELECT e.id, e.seq, e.user_id, e.course_id, e.event_type, e.actor_type,
             e.actor_id, e.reason, e.source, e.external_ref, e.idempotency_key,
             e.occurred_at, e.created_at, e.plan_id, e.plan_duration_days,
             e.amount_paid_piastres, e.deducted_piastres, e.remaining_days,
             e.previous_plan_id, e.expires_at, true
        FROM public.entitlement_events AS e
       WHERE e.id = v_id;
    RETURN;
  END IF;

  -- No insert: the key already exists (replay) or the actor is not an active admin.
  -- The replay read is gated by the same admin check, so a non-admin cannot probe keys.
  RETURN QUERY
    SELECT e.id, e.seq, e.user_id, e.course_id, e.event_type, e.actor_type,
           e.actor_id, e.reason, e.source, e.external_ref, e.idempotency_key,
           e.occurred_at, e.created_at, e.plan_id, e.plan_duration_days,
           e.amount_paid_piastres, e.deducted_piastres, e.remaining_days,
           e.previous_plan_id, e.expires_at, false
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

REVOKE ALL ON FUNCTION app.append_entitlement(uuid, uuid, uuid, text, text, text, text, text, text, inet, text, uuid, integer, bigint, bigint, integer, uuid, timestamptz) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.append_entitlement(uuid, uuid, uuid, text, text, text, text, text, text, inet, text, uuid, integer, bigint, bigint, integer, uuid, timestamptz) TO dpa_app;
