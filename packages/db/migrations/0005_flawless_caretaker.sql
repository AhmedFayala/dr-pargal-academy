CREATE TABLE "email_delivery_attempts" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"outbox_id" uuid NOT NULL,
	"outbox_attempt" integer NOT NULL,
	"provider" text NOT NULL,
	"outcome" text NOT NULL,
	"http_status" integer,
	"provider_message_id" text,
	"detail" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "email_delivery_attempts_outcome_ck" CHECK ("email_delivery_attempts"."outcome" in ('accepted','rejected','ambiguous','skipped_circuit','skipped_cap')),
	CONSTRAINT "email_delivery_attempts_attempt_ck" CHECK ("email_delivery_attempts"."outbox_attempt" >= 1),
	CONSTRAINT "email_delivery_attempts_detail_ck" CHECK ("email_delivery_attempts"."detail" is null or length("email_delivery_attempts"."detail") <= 500)
);
--> statement-breakpoint
CREATE TABLE "email_provider_daily" (
	"provider" text NOT NULL,
	"day" date NOT NULL,
	"accepted" integer DEFAULT 0 NOT NULL,
	"rejected" integer DEFAULT 0 NOT NULL,
	"ambiguous" integer DEFAULT 0 NOT NULL,
	"used" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "email_provider_daily_pk" PRIMARY KEY("provider","day"),
	CONSTRAINT "email_provider_daily_counts_ck" CHECK ("email_provider_daily"."accepted" >= 0 and "email_provider_daily"."rejected" >= 0 and "email_provider_daily"."ambiguous" >= 0 and "email_provider_daily"."used" >= 0)
);
--> statement-breakpoint
CREATE TABLE "email_provider_health" (
	"provider" text PRIMARY KEY NOT NULL,
	"consecutive_failures" integer DEFAULT 0 NOT NULL,
	"open_until" timestamp with time zone,
	"last_error" text,
	"last_success_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "email_provider_health_failures_ck" CHECK ("email_provider_health"."consecutive_failures" >= 0),
	CONSTRAINT "email_provider_health_error_ck" CHECK ("email_provider_health"."last_error" is null or length("email_provider_health"."last_error") <= 500)
);
--> statement-breakpoint
ALTER TABLE "email_delivery_attempts" ADD CONSTRAINT "email_delivery_attempts_outbox_id_email_outbox_id_fk" FOREIGN KEY ("outbox_id") REFERENCES "public"."email_outbox"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "email_delivery_attempts_outbox_idx" ON "email_delivery_attempts" USING btree ("outbox_id","created_at");--> statement-breakpoint
CREATE INDEX "email_delivery_attempts_provider_idx" ON "email_delivery_attempts" USING btree ("provider","created_at" DESC NULLS LAST);--> statement-breakpoint

-- 0005 — grants for the email delivery ledger (ADR-0023). All three tables are
-- global: they have no user subject, so they are RLS-exempt for the same reason
-- as email_outbox. Reasons are recorded in docs/security/database-hardening.md.
GRANT SELECT, INSERT ON public.email_delivery_attempts TO dpa_app;--> statement-breakpoint
GRANT SELECT ON public.email_delivery_attempts TO dpa_readonly;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON public.email_provider_daily TO dpa_app;--> statement-breakpoint
GRANT SELECT ON public.email_provider_daily TO dpa_readonly;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON public.email_provider_health TO dpa_app;--> statement-breakpoint
GRANT SELECT ON public.email_provider_health TO dpa_readonly;