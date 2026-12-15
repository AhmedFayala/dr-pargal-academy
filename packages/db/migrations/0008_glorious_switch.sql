ALTER TABLE "admin_sessions" ADD COLUMN "elevated_until" timestamp with time zone;
--> statement-breakpoint
-- 0008 — routine elevation window (ADR-0026). The app role may set and clear
-- the window on its own session rows; the own-row RLS policy still applies.
GRANT UPDATE (elevated_until) ON public.admin_sessions TO dpa_app;