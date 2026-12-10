import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

/**
 * Separate migration job. Runs as dpa_migrator with DPA_MIGRATION_DATABASE_URL.
 * Forward-only: there are no down migrations; rollback is a restore or a new
 * forward migration. Re-running is a no-op because drizzle records applied
 * migrations by hash in drizzle.__drizzle_migrations.
 */
const url = process.env.DPA_MIGRATION_DATABASE_URL;
if (!url) {
  console.error(
    JSON.stringify({
      level: "error",
      msg: "migration_url_missing",
      variable: "DPA_MIGRATION_DATABASE_URL",
    }),
  );
  process.exit(1);
}

const migrationsFolder = resolve(
  fileURLToPath(new URL("../migrations", import.meta.url)),
);
const sql = postgres(url, { max: 1 });

try {
  await migrate(drizzle(sql), { migrationsFolder });
  const applied = await sql<{ count: number }[]>`
    select count(*)::int as count from drizzle.__drizzle_migrations
  `;
  console.log(
    JSON.stringify({
      level: "info",
      msg: "migrations_complete",
      applied: applied[0]?.count ?? 0,
    }),
  );
} finally {
  await sql.end({ timeout: 5 });
}
