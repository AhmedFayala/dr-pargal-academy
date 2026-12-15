CREATE TABLE "admin_enrolments" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admin_enrolments_hash_ck" CHECK ("admin_enrolments"."token_hash" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
ALTER TABLE "admin_enrolments" ADD CONSTRAINT "admin_enrolments_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "admin_enrolments_token_uq" ON "admin_enrolments" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "admin_enrolments_user_idx" ON "admin_enrolments" USING btree ("user_id","created_at" DESC NULLS LAST);

-- 0007 — owner self-enrolment (ADR-0025).
-- dpa_app reads and inserts its own enrolment tokens and consumes one once; the
-- pending admin_totp row may be written only through the own-row policies. A
-- confirmed enrolment is immutable through this path because the service checks
-- confirmed_at and the token is single-use.
GRANT SELECT, INSERT ON public.admin_enrolments TO dpa_app;--> statement-breakpoint
GRANT UPDATE (consumed_at) ON public.admin_enrolments TO dpa_app;--> statement-breakpoint
GRANT INSERT ON public.admin_totp TO dpa_app;--> statement-breakpoint
GRANT UPDATE (secret_enc, confirmed_at, updated_at) ON public.admin_totp TO dpa_app;--> statement-breakpoint

ALTER TABLE public.admin_enrolments ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY admin_enrolments_select_own ON public.admin_enrolments
  FOR SELECT TO dpa_app USING (user_id = app.current_user_id());--> statement-breakpoint
CREATE POLICY admin_enrolments_insert_own ON public.admin_enrolments
  FOR INSERT TO dpa_app WITH CHECK (user_id = app.current_user_id());--> statement-breakpoint
CREATE POLICY admin_enrolments_update_own ON public.admin_enrolments
  FOR UPDATE TO dpa_app USING (user_id = app.current_user_id())
  WITH CHECK (user_id = app.current_user_id());--> statement-breakpoint
CREATE POLICY admin_totp_insert_own ON public.admin_totp
  FOR INSERT TO dpa_app WITH CHECK (user_id = app.current_user_id());--> statement-breakpoint
