-- 0013 — student device registry: the device_management token kind, device
-- notices, and the one-time trim of existing accounts over the three-device cap
-- (ADR-0030).
--
-- Additive for the previous API: it ignores device_notices and the widened
-- auth_tokens check. Rollback: delete device_management tokens, drop
-- device_notices, and restore auth_tokens_kind_ck to its 0003 definition. The trim
-- revokes sessions (a data change); the pre-deploy dump is the restore path.

ALTER TABLE "auth_tokens" DROP CONSTRAINT "auth_tokens_kind_ck";--> statement-breakpoint
ALTER TABLE "auth_tokens" ADD CONSTRAINT "auth_tokens_kind_ck"
  CHECK ("auth_tokens"."kind" in ('email_verification','password_reset','admin_mfa','device_management'));--> statement-breakpoint

CREATE TABLE "device_notices" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"details" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "device_notices_kind_ck" CHECK ("device_notices"."kind" in ('devices_trimmed'))
);--> statement-breakpoint
ALTER TABLE "device_notices" ADD CONSTRAINT "device_notices_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "device_notices_user_idx" ON "device_notices" USING btree ("user_id","created_at" DESC NULLS LAST);--> statement-breakpoint
GRANT SELECT ON public.device_notices TO dpa_app;--> statement-breakpoint
ALTER TABLE public.device_notices ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY device_notices_select_own ON public.device_notices
  FOR SELECT TO dpa_app USING (user_id = app.current_user_id());--> statement-breakpoint

-- One-time trim of existing accounts over the cap: keep the three devices with
-- the most recent activity (max of last_used_at/issued_at per device; device_id
-- ascending breaks ties), revoke every active session on the rest, and record
-- one notice row and one audit row per affected account.
WITH ranked AS (
  SELECT s.user_id,
         s.device_id,
         row_number() OVER (
           PARTITION BY s.user_id
           ORDER BY max(greatest(coalesce(s.last_used_at, s.issued_at), s.issued_at)) DESC,
                    s.device_id ASC
         ) AS device_rank,
         count(*) OVER (PARTITION BY s.user_id) AS device_count
    FROM public.auth_sessions AS s
   WHERE s.revoked_at IS NULL
     AND s.expires_at > now()
   GROUP BY s.user_id, s.device_id
),
removed AS (
  SELECT user_id, device_id
    FROM ranked
   WHERE device_count > 3 AND device_rank > 3
),
revoked AS (
  UPDATE public.auth_sessions AS s
     SET revoked_at = now(),
         updated_at = now()
    FROM removed AS r
   WHERE s.user_id = r.user_id
     AND s.device_id = r.device_id
     AND s.revoked_at IS NULL
     AND s.expires_at > now()
  RETURNING s.user_id, s.device_id
),
removed_per_user AS (
  SELECT user_id, count(DISTINCT device_id)::int AS removed_count
    FROM revoked
   GROUP BY user_id
),
notice_rows AS (
  INSERT INTO public.device_notices (user_id, kind, details)
  SELECT user_id,
         'devices_trimmed',
         jsonb_build_object('limit', 3, 'removedCount', removed_count, 'keptCount', 3)
    FROM removed_per_user
  RETURNING user_id
)
INSERT INTO public.audit_log (actor_type, actor_id, action, outcome, target_type, target_id, details)
SELECT 'system',
       NULL,
       'auth.devices_trimmed',
       'success',
       'user',
       r.user_id::text,
       jsonb_build_object('limit', 3, 'removedCount', r.removed_count, 'keptCount', 3)
  FROM removed_per_user AS r;
