-- 0012 — release notes URL for the in-app update gate (ADR-0029).
--
-- Nullable: a release may have no notes page, and the API returns null rather
-- than inventing a URL. Additive only: a code-only rollback to the previous tag
-- ignores the column. Rollback: drop the constraint, then the column.

ALTER TABLE "app_releases" ADD COLUMN "release_notes_url" text;--> statement-breakpoint
ALTER TABLE "app_releases" ADD CONSTRAINT "app_releases_notes_url_ck"
  CHECK ("release_notes_url" is null or ("release_notes_url" ~ '^https://' and length("release_notes_url") between 1 and 2048));--> statement-breakpoint
