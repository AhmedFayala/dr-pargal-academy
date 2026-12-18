-- 0011 — an audit outcome for a refusal before execution (ADR-0028 §2).
--
-- `denied` records an action refused because a required step-up confirmation was
-- absent, invalid, expired, or bound to another action. Nothing ran. `failure` is
-- reserved for an action that ran or was attempted and failed for a business or
-- internal reason, so a cancelled confirmation can never look like a failed export.
--
-- Append-only: existing rows are untouched. The relaxed constraint accepts both
-- the old two values and the new one, so a rollback that only restores the old
-- constraint is valid once no `denied` rows are present.

ALTER TABLE "audit_log" DROP CONSTRAINT "audit_log_outcome_ck";--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_outcome_ck"
  CHECK ("outcome" in ('success','failure','denied'));--> statement-breakpoint
