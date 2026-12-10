import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema.js";

/** One pool per process; the caller owns closing it. */
export function createDb(url: string) {
  const sql = postgres(url, { max: 4 });
  const db = drizzle(sql, { schema });

  return {
    db,
    sql,
    close: async (): Promise<void> => {
      await sql.end({ timeout: 5 });
    },
  };
}

/**
 * Set the database session context used by RLS policies. The API must call this
 * once per request on a dedicated connection, and clear it before the connection
 * returns to the pool. Session scope (false) is deliberate; a transaction-local
 * scope would silently drop the context between statements.
 */
export async function setUserContext(
  sql: postgres.Sql,
  userId: string | null,
): Promise<void> {
  await sql`select set_config('app.user_id', ${userId ?? ""}, false)`;
}

export type DbHandle = ReturnType<typeof createDb>;
