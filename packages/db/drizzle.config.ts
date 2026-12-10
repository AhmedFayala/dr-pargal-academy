import { defineConfig } from "drizzle-kit";

/**
 * Forward-only migration generation. `drizzle-kit generate` reads src/schema.ts
 * and writes SQL plus meta/_journal.json under ./migrations. Applying migrations
 * is a separate job (src/migrate.ts) run with the dpa_migrator role; drizzle-kit
 * never touches a database in this repository's workflow.
 */
export default defineConfig({
  schema: "./src/schema.ts",
  out: "./migrations",
  dialect: "postgresql",
  strict: true,
  verbose: true,
});
