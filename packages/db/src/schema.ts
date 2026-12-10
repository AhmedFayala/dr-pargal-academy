import { sql } from "drizzle-orm";
import { pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

/**
 * Disposable smoke table for Increment 1. It proves PostgreSQL 18 uuidv7() and the
 * Drizzle mapping without committing a migration; the real schema lands in Increment 3.
 */
export const smokeItems = pgTable("smoke_items", {
  id: uuid("id").primaryKey().default(sql`uuidv7()`),
  label: text("label").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
