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

export type DbHandle = ReturnType<typeof createDb>;
