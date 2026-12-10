CREATE TABLE "auth_sessions" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"user_id" uuid NOT NULL,
	"family_id" uuid NOT NULL,
	"device_id" uuid NOT NULL,
	"device_platform" text DEFAULT 'android' NOT NULL,
	"refresh_hash" text NOT NULL,
	"previous_refresh_hash" text,
	"reuse_detected_at" timestamp with time zone,
	"issued_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_used_at" timestamp with time zone,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"ip" "inet",
	"user_agent" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "auth_sessions_hash_ck" CHECK ("auth_sessions"."refresh_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "auth_sessions_prev_hash_ck" CHECK ("auth_sessions"."previous_refresh_hash" is null or "auth_sessions"."previous_refresh_hash" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
CREATE TABLE "auth_tokens" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"attempts_used" integer DEFAULT 0 NOT NULL,
	"max_attempts" integer DEFAULT 5 NOT NULL,
	"consumed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "auth_tokens_kind_ck" CHECK ("auth_tokens"."kind" in ('email_verification','password_reset')),
	CONSTRAINT "auth_tokens_hash_ck" CHECK ("auth_tokens"."token_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "auth_tokens_attempts_ck" CHECK ("auth_tokens"."attempts_used" >= 0 and "auth_tokens"."max_attempts" between 1 and 20)
);
--> statement-breakpoint
CREATE TABLE "idempotency_records" (
	"scope" text NOT NULL,
	"key" text NOT NULL,
	"request_hash" text NOT NULL,
	"status_code" integer,
	"body_json" jsonb,
	"session_ref" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "idempotency_records_pk" PRIMARY KEY("scope","key"),
	CONSTRAINT "idempotency_records_key_ck" CHECK (length("idempotency_records"."key") between 16 and 128),
	CONSTRAINT "idempotency_records_hash_ck" CHECK ("idempotency_records"."request_hash" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
CREATE TABLE "rate_limit_buckets" (
	"scope" text NOT NULL,
	"subject_hash" text NOT NULL,
	"tat" timestamp with time zone NOT NULL,
	"strikes" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rate_limit_buckets_pk" PRIMARY KEY("scope","subject_hash"),
	CONSTRAINT "rate_limit_buckets_scope_ck" CHECK (length("rate_limit_buckets"."scope") between 1 and 64),
	CONSTRAINT "rate_limit_buckets_hash_ck" CHECK ("rate_limit_buckets"."subject_hash" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "role" text DEFAULT 'student' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "totp_secret" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "totp_enabled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "password_changed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "auth_sessions" ADD CONSTRAINT "auth_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auth_tokens" ADD CONSTRAINT "auth_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "auth_sessions_refresh_uq" ON "auth_sessions" USING btree ("refresh_hash");--> statement-breakpoint
CREATE INDEX "auth_sessions_user_idx" ON "auth_sessions" USING btree ("user_id","issued_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "auth_sessions_family_idx" ON "auth_sessions" USING btree ("family_id");--> statement-breakpoint
CREATE INDEX "auth_tokens_user_kind_idx" ON "auth_tokens" USING btree ("user_id","kind");--> statement-breakpoint
CREATE UNIQUE INDEX "auth_tokens_hash_uq" ON "auth_tokens" USING btree ("kind","token_hash");--> statement-breakpoint
CREATE INDEX "idempotency_records_expiry_idx" ON "idempotency_records" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "rate_limit_buckets_updated_idx" ON "rate_limit_buckets" USING btree ("updated_at");--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_role_ck" CHECK ("users"."role" in ('student','admin','support'));--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- Hand-written section: functions, grants, and RLS for the auth tables.
-- drizzle-kit cannot express these; they follow the 0001/0002 conventions.
-- Every statement is separated by a breakpoint so the migrator applies it alone.
-- ---------------------------------------------------------------------------

-- Refresh rotation is pre-auth by definition: the caller presents only an opaque
-- token. This is the second controlled pre-auth seam (ADR-0015 item 5 names one);
-- it returns exactly the columns a rotation decision needs and nothing else.
CREATE OR REPLACE FUNCTION app.auth_session_by_refresh(p_hash text)
RETURNS TABLE (
  id uuid,
  user_id uuid,
  family_id uuid,
  device_id uuid,
  device_platform text,
  refresh_hash text,
  previous_refresh_hash text,
  expires_at timestamptz,
  revoked_at timestamptz,
  user_status text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT s.id, s.user_id, s.family_id, s.device_id, s.device_platform,
         s.refresh_hash, s.previous_refresh_hash, s.expires_at, s.revoked_at,
         u.status
  FROM public.auth_sessions AS s
  JOIN public.users AS u ON u.id = s.user_id
  -- A rotated-out token must still resolve, so reuse is detectable and revokes the
  -- family instead of silently failing as an unknown token.
  WHERE s.refresh_hash = p_hash OR s.previous_refresh_hash = p_hash
  ORDER BY (s.refresh_hash = p_hash) DESC
  LIMIT 1
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app.auth_session_by_refresh(text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.auth_session_by_refresh(text) TO dpa_app;
--> statement-breakpoint
-- Password reset is pre-auth by definition: the caller presents only the opaque
-- token. This returns the minimum row the reset decision needs.
CREATE OR REPLACE FUNCTION app.auth_token_by_hash(p_kind text, p_hash text)
RETURNS TABLE (
  id uuid,
  user_id uuid,
  expires_at timestamptz,
  attempts_used integer,
  max_attempts integer,
  consumed_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT t.id, t.user_id, t.expires_at, t.attempts_used, t.max_attempts, t.consumed_at
  FROM public.auth_tokens AS t
  WHERE t.kind = p_kind AND t.token_hash = p_hash
  LIMIT 1
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app.auth_token_by_hash(text, text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.auth_token_by_hash(text, text) TO dpa_app;
--> statement-breakpoint
CREATE TRIGGER auth_sessions_touch_updated_at
  BEFORE UPDATE ON public.auth_sessions
  FOR EACH ROW EXECUTE FUNCTION app.touch_updated_at();
--> statement-breakpoint
-- Sessions and tokens are user-subject: SELECT/INSERT/UPDATE only, and RLS
-- below confines every row to the current subject.
GRANT SELECT, INSERT ON public.auth_sessions TO dpa_app;
--> statement-breakpoint
GRANT UPDATE (refresh_hash, previous_refresh_hash, reuse_detected_at, last_used_at,
              revoked_at, updated_at)
  ON public.auth_sessions TO dpa_app;
--> statement-breakpoint
GRANT SELECT, INSERT ON public.auth_tokens TO dpa_app;
--> statement-breakpoint
GRANT UPDATE (attempts_used, consumed_at)
  ON public.auth_tokens TO dpa_app;
--> statement-breakpoint
-- Role is deliberately absent from the UPDATE grant: the app role can never
-- change an authorization role, so a role change is a migrator/admin action.
GRANT UPDATE (display_name, locale, password_hash, status, email_verified_at,
              last_login_at, updated_at, password_changed_at, totp_secret,
              totp_enabled_at)
  ON public.users TO dpa_app;
--> statement-breakpoint
-- Disposable state: the worker sweeps expired rows, so the app role may delete.
GRANT SELECT, INSERT, UPDATE, DELETE ON public.idempotency_records TO dpa_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON public.rate_limit_buckets TO dpa_app;
--> statement-breakpoint
ALTER TABLE public.auth_sessions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.auth_tokens ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY auth_sessions_select_own ON public.auth_sessions
  FOR SELECT TO dpa_app
  USING (user_id = app.current_user_id());
--> statement-breakpoint
CREATE POLICY auth_sessions_insert_own ON public.auth_sessions
  FOR INSERT TO dpa_app
  WITH CHECK (user_id = app.current_user_id());
--> statement-breakpoint
CREATE POLICY auth_sessions_update_own ON public.auth_sessions
  FOR UPDATE TO dpa_app
  USING (user_id = app.current_user_id())
  WITH CHECK (user_id = app.current_user_id());
--> statement-breakpoint
CREATE POLICY auth_tokens_select_own ON public.auth_tokens
  FOR SELECT TO dpa_app
  USING (user_id = app.current_user_id());
--> statement-breakpoint
CREATE POLICY auth_tokens_insert_own ON public.auth_tokens
  FOR INSERT TO dpa_app
  WITH CHECK (user_id = app.current_user_id());
--> statement-breakpoint
CREATE POLICY auth_tokens_update_own ON public.auth_tokens
  FOR UPDATE TO dpa_app
  USING (user_id = app.current_user_id())
  WITH CHECK (user_id = app.current_user_id());
--> statement-breakpoint
-- Registration creates the very first row of a new subject, so no subject exists to
-- satisfy the users policy. This SECURITY DEFINER function is the narrow write seam
-- for exactly that: it inserts a 'pending' user and returns its id, or returns no row
-- when the email already exists. It cannot read, update, or delete anything.
CREATE OR REPLACE FUNCTION app.create_pending_user(
  p_email text,
  p_password_hash text,
  p_display_name text,
  p_locale text
)
RETURNS uuid
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  INSERT INTO public.users (email, password_hash, display_name, locale, status)
  VALUES (lower(p_email), p_password_hash, p_display_name, p_locale, 'pending')
  ON CONFLICT (email) DO NOTHING
  RETURNING id
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app.create_pending_user(text, text, text, text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.create_pending_user(text, text, text, text) TO dpa_app;
--> statement-breakpoint
-- The login lookup must return every column the auth flow reads, including the
-- authorization role and the TOTP state. Widening a RETURNS TABLE needs a drop.
DROP FUNCTION IF EXISTS app.auth_user_by_email(text);
--> statement-breakpoint
CREATE FUNCTION app.auth_user_by_email(p_email text)
RETURNS TABLE (
  id uuid,
  email text,
  password_hash text,
  status text,
  email_verified_at timestamptz,
  display_name text,
  locale text,
  role text,
  totp_secret text,
  totp_enabled_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT u.id, u.email, u.password_hash, u.status, u.email_verified_at,
         u.display_name, u.locale, u.role, u.totp_secret, u.totp_enabled_at
  FROM public.users AS u
  WHERE u.email = lower(p_email)
  LIMIT 1
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app.auth_user_by_email(text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.auth_user_by_email(text) TO dpa_app;
