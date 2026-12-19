-- 0015 — slug length bound (hardening H4).
--
-- SlugSchema now caps slugs at 160 characters so the catalog keyset cursor
-- (base64url of v1:<0|1>:<slug>, contract max 256 chars) always fits. The two
-- checks mirror the contract and reject the previously legal 188+ character
-- slugs that overflowed the cursor. Additive for the previous API: existing
-- slugs are short, the old code ignores the constraints, and rollback drops the
-- two checks.

ALTER TABLE "courses" ADD CONSTRAINT "courses_slug_len_ck"
  CHECK (length("slug") <= 160);--> statement-breakpoint
ALTER TABLE "plans" ADD CONSTRAINT "plans_slug_len_ck"
  CHECK (length("slug") <= 160);
