CREATE TABLE "admin_sessions" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"previous_hash" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_used_at" timestamp with time zone DEFAULT now() NOT NULL,
	"absolute_expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"reuse_detected_at" timestamp with time zone,
	"ip" "inet",
	"user_agent" text,
	CONSTRAINT "admin_sessions_hash_ck" CHECK ("admin_sessions"."token_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "admin_sessions_prev_hash_ck" CHECK ("admin_sessions"."previous_hash" is null or "admin_sessions"."previous_hash" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
CREATE TABLE "admin_step_ups" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"user_id" uuid NOT NULL,
	"session_id" uuid NOT NULL,
	"action" text NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admin_step_ups_hash_ck" CHECK ("admin_step_ups"."token_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "admin_step_ups_action_ck" CHECK ("admin_step_ups"."action" ~ '^[a-z]+(\.[a-z]+)+$' and length("admin_step_ups"."action") <= 120)
);
--> statement-breakpoint
CREATE TABLE "admin_totp" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"secret_enc" jsonb NOT NULL,
	"confirmed_at" timestamp with time zone,
	"last_used_step" bigint,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admin_totp_step_ck" CHECK ("admin_totp"."last_used_step" is null or "admin_totp"."last_used_step" >= 0)
);
--> statement-breakpoint
CREATE TABLE "lessons" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"course_id" uuid NOT NULL,
	"title_ar" text NOT NULL,
	"title_en" text NOT NULL,
	"position" integer NOT NULL,
	"duration_seconds" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lessons_course_position_uq" UNIQUE("course_id","position"),
	CONSTRAINT "lessons_position_ck" CHECK ("lessons"."position" > 0),
	CONSTRAINT "lessons_duration_ck" CHECK ("lessons"."duration_seconds" >= 0),
	CONSTRAINT "lessons_status_ck" CHECK ("lessons"."status" in ('draft','published')),
	CONSTRAINT "lessons_title_ar_ck" CHECK (length("lessons"."title_ar") between 1 and 200),
	CONSTRAINT "lessons_title_en_ck" CHECK (length("lessons"."title_en") between 1 and 200)
);
--> statement-breakpoint
CREATE TABLE "plans" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"slug" text NOT NULL,
	"name_ar" text NOT NULL,
	"name_en" text NOT NULL,
	"price_piastres" bigint DEFAULT 0 NOT NULL,
	"duration_days" integer,
	"course_id" uuid NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "plans_slug_ck" CHECK ("plans"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
	CONSTRAINT "plans_price_ck" CHECK ("plans"."price_piastres" >= 0),
	CONSTRAINT "plans_duration_ck" CHECK ("plans"."duration_days" is null or "plans"."duration_days" > 0),
	CONSTRAINT "plans_status_ck" CHECK ("plans"."status" in ('active','archived')),
	CONSTRAINT "plans_name_ar_ck" CHECK (length("plans"."name_ar") between 1 and 160),
	CONSTRAINT "plans_name_en_ck" CHECK (length("plans"."name_en") between 1 and 160)
);
--> statement-breakpoint
ALTER TABLE "auth_tokens" DROP CONSTRAINT "auth_tokens_kind_ck";--> statement-breakpoint
ALTER TABLE "audit_log" ADD COLUMN "outcome" text DEFAULT 'success' NOT NULL;--> statement-breakpoint
ALTER TABLE "admin_sessions" ADD CONSTRAINT "admin_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_step_ups" ADD CONSTRAINT "admin_step_ups_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_step_ups" ADD CONSTRAINT "admin_step_ups_session_id_admin_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."admin_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_totp" ADD CONSTRAINT "admin_totp_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plans" ADD CONSTRAINT "plans_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "admin_sessions_token_uq" ON "admin_sessions" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "admin_sessions_user_idx" ON "admin_sessions" USING btree ("user_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE UNIQUE INDEX "admin_step_ups_token_uq" ON "admin_step_ups" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "admin_step_ups_session_idx" ON "admin_step_ups" USING btree ("session_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "lessons_course_idx" ON "lessons" USING btree ("course_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "plans_slug_uq" ON "plans" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "plans_course_idx" ON "plans" USING btree ("course_id");--> statement-breakpoint
CREATE INDEX "audit_log_action_time_idx" ON "audit_log" USING btree ("action","created_at" DESC NULLS LAST);--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_outcome_ck" CHECK ("audit_log"."outcome" in ('success','failure'));--> statement-breakpoint
ALTER TABLE "auth_tokens" ADD CONSTRAINT "auth_tokens_kind_ck" CHECK ("auth_tokens"."kind" in ('email_verification','password_reset','admin_mfa'));

-- 0006 — grants, RLS and admin functions (ADR-0024).
-- The app role writes the dashboard tables; audit stays append-only and is read
-- through a gated SECURITY DEFINER function.

-- Catalog writes used by the dashboard (courses and their lessons/plans).
GRANT INSERT ON public.courses TO dpa_app;--> statement-breakpoint
GRANT UPDATE (title, status, updated_at) ON public.courses TO dpa_app;--> statement-breakpoint
GRANT SELECT, INSERT ON public.lessons TO dpa_app;--> statement-breakpoint
GRANT UPDATE (title_ar, title_en, position, duration_seconds, status, updated_at)
  ON public.lessons TO dpa_app;--> statement-breakpoint
GRANT SELECT ON public.lessons TO dpa_readonly;--> statement-breakpoint
GRANT SELECT, INSERT ON public.plans TO dpa_app;--> statement-breakpoint
GRANT UPDATE (slug, name_ar, name_en, price_piastres, duration_days, course_id,
              status, updated_at)
  ON public.plans TO dpa_app;--> statement-breakpoint
GRANT SELECT ON public.plans TO dpa_readonly;--> statement-breakpoint

-- Manual payments/refunds update the order status; the ledger stays append-only.
GRANT UPDATE (status, updated_at) ON public.orders TO dpa_app;--> statement-breakpoint

-- Admin credential tables: the app reads and rotates its own rows.
GRANT SELECT, INSERT ON public.admin_sessions TO dpa_app;--> statement-breakpoint
GRANT UPDATE (token_hash, previous_hash, last_used_at, revoked_at, reuse_detected_at)
  ON public.admin_sessions TO dpa_app;--> statement-breakpoint
GRANT SELECT ON public.admin_totp TO dpa_app;--> statement-breakpoint
GRANT UPDATE (last_used_step, updated_at) ON public.admin_totp TO dpa_app;--> statement-breakpoint
GRANT SELECT, INSERT ON public.admin_step_ups TO dpa_app;--> statement-breakpoint
GRANT UPDATE (consumed_at) ON public.admin_step_ups TO dpa_app;--> statement-breakpoint

-- RLS on the credential tables: each owner sees only its own rows. The pre-auth
-- refresh lookup and the TOTP secret read use the narrow definer functions below.
ALTER TABLE public.admin_sessions ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.admin_totp ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.admin_step_ups ENABLE ROW LEVEL SECURITY;--> statement-breakpoint

CREATE POLICY admin_sessions_select_own ON public.admin_sessions
  FOR SELECT TO dpa_app USING (user_id = app.current_user_id());--> statement-breakpoint
CREATE POLICY admin_sessions_insert_own ON public.admin_sessions
  FOR INSERT TO dpa_app WITH CHECK (user_id = app.current_user_id());--> statement-breakpoint
CREATE POLICY admin_sessions_update_own ON public.admin_sessions
  FOR UPDATE TO dpa_app USING (user_id = app.current_user_id())
  WITH CHECK (user_id = app.current_user_id());--> statement-breakpoint
CREATE POLICY admin_totp_select_own ON public.admin_totp
  FOR SELECT TO dpa_app USING (user_id = app.current_user_id());--> statement-breakpoint
CREATE POLICY admin_totp_update_own ON public.admin_totp
  FOR UPDATE TO dpa_app USING (user_id = app.current_user_id())
  WITH CHECK (user_id = app.current_user_id());--> statement-breakpoint
CREATE POLICY admin_step_ups_select_own ON public.admin_step_ups
  FOR SELECT TO dpa_app USING (user_id = app.current_user_id());--> statement-breakpoint
CREATE POLICY admin_step_ups_insert_own ON public.admin_step_ups
  FOR INSERT TO dpa_app WITH CHECK (user_id = app.current_user_id());--> statement-breakpoint
CREATE POLICY admin_step_ups_update_own ON public.admin_step_ups
  FOR UPDATE TO dpa_app USING (user_id = app.current_user_id())
  WITH CHECK (user_id = app.current_user_id());--> statement-breakpoint

-- Admin read policies on the user-subject tables. The predicate is a definer
-- function, so the decision is made once and cannot be forged by a token.
CREATE OR REPLACE FUNCTION app.is_current_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users AS u
     WHERE u.id = app.current_user_id()
       AND u.role = 'admin'
       AND u.status = 'active'
  )
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION app.is_current_admin() FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.is_current_admin() TO dpa_app;--> statement-breakpoint

CREATE POLICY users_select_admin ON public.users
  FOR SELECT TO dpa_app USING (app.is_current_admin());--> statement-breakpoint
CREATE POLICY users_update_admin ON public.users
  FOR UPDATE TO dpa_app USING (app.is_current_admin())
  WITH CHECK (app.is_current_admin());--> statement-breakpoint
CREATE POLICY orders_select_admin ON public.orders
  FOR SELECT TO dpa_app USING (app.is_current_admin());--> statement-breakpoint
CREATE POLICY orders_update_admin ON public.orders
  FOR UPDATE TO dpa_app USING (app.is_current_admin())
  WITH CHECK (app.is_current_admin());--> statement-breakpoint
CREATE POLICY entitlement_events_select_admin ON public.entitlement_events
  FOR SELECT TO dpa_app USING (app.is_current_admin());--> statement-breakpoint
CREATE POLICY playback_events_select_admin ON public.playback_events
  FOR SELECT TO dpa_app USING (app.is_current_admin());--> statement-breakpoint

-- At most two active owners, enforced on every insert and role/status update.
CREATE OR REPLACE FUNCTION app.enforce_admin_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  active_admins integer;
BEGIN
  IF NEW.role = 'admin' AND NEW.status = 'active' THEN
    -- Count under a transaction-scoped advisory lock: without it two concurrent
    -- inserts each count the same committed set and a third active admin commits.
    PERFORM pg_advisory_xact_lock(hashtext('app.enforce_admin_limit'));
    SELECT count(*) INTO active_admins
      FROM public.users
     WHERE role = 'admin' AND status = 'active' AND id <> NEW.id;
    IF active_admins >= 2 THEN
      RAISE EXCEPTION 'admin_limit_reached' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION app.enforce_admin_limit() FROM PUBLIC;--> statement-breakpoint
DROP TRIGGER IF EXISTS users_admin_limit ON public.users;--> statement-breakpoint
CREATE TRIGGER users_admin_limit
  BEFORE INSERT OR UPDATE OF role, status ON public.users
  FOR EACH ROW EXECUTE FUNCTION app.enforce_admin_limit();--> statement-breakpoint

-- Pre-auth lookup by cookie hash. It returns the session and the owner row; the
-- hash is 256-bit random and is the bearer credential.
CREATE OR REPLACE FUNCTION app.admin_session_by_refresh(p_hash text)
RETURNS TABLE (
  id uuid,
  user_id uuid,
  token_hash text,
  previous_hash text,
  created_at timestamptz,
  last_used_at timestamptz,
  absolute_expires_at timestamptz,
  revoked_at timestamptz,
  reuse_detected_at timestamptz,
  email text,
  role text,
  status text,
  display_name text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT s.id, s.user_id, s.token_hash, s.previous_hash, s.created_at,
         s.last_used_at, s.absolute_expires_at, s.revoked_at,
         s.reuse_detected_at, u.email, u.role, u.status, u.display_name
    FROM public.admin_sessions AS s
    JOIN public.users AS u ON u.id = s.user_id
   -- A superseded token must still resolve to its session: that is what lets the
   -- service treat a replay as reuse and revoke the family (spec 0006 A-05). The
   -- current token wins when both match.
   WHERE s.token_hash = p_hash OR s.previous_hash = p_hash
   ORDER BY (s.token_hash = p_hash) DESC
   LIMIT 1
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION app.admin_session_by_refresh(text) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.admin_session_by_refresh(text) TO dpa_app;--> statement-breakpoint

-- The login-confirm step needs the sealed TOTP secret before a session exists.
CREATE OR REPLACE FUNCTION app.admin_totp_secret(p_user_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT secret_enc FROM public.admin_totp WHERE user_id = p_user_id
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION app.admin_totp_secret(uuid) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.admin_totp_secret(uuid) TO dpa_app;--> statement-breakpoint

-- Audit reads are gated by the acting owner; the table remains write-only to the
-- app role, exactly as in 0002.
CREATE OR REPLACE FUNCTION app.admin_audit_page(
  p_actor_id uuid,
  p_limit integer,
  p_before_id bigint
)
RETURNS TABLE (
  id bigint,
  actor_type text,
  actor_id uuid,
  actor_email text,
  action text,
  outcome text,
  target_type text,
  target_id text,
  request_id text,
  created_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT a.id, a.actor_type, a.actor_id, u.email, a.action, a.outcome,
         a.target_type, a.target_id, a.request_id, a.created_at
    FROM public.audit_log AS a
    LEFT JOIN public.users AS u ON u.id = a.actor_id
   WHERE EXISTS (
           SELECT 1 FROM public.users AS x
            WHERE x.id = p_actor_id AND x.role = 'admin' AND x.status = 'active'
         )
     AND (p_before_id IS NULL OR a.id < p_before_id)
   ORDER BY a.id DESC
   LIMIT LEAST(GREATEST(coalesce(p_limit, 50), 1), 100)
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION app.admin_audit_page(uuid, integer, bigint) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.admin_audit_page(uuid, integer, bigint) TO dpa_app;--> statement-breakpoint
