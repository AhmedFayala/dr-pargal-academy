import { pathToFileURL } from "node:url";
import postgres from "postgres";
import { runReconciliation } from "./reconcile.js";

/**
 * Operator entry point: `pnpm db:reconcile` (exit 0 = consistent, 1 = mismatch, 2 = missing URL).
 * Run with the read-only or migrator credential; the checks read the whole ledger.
 */
async function main(): Promise<void> {
  const url = process.env.DPA_RECONCILE_DATABASE_URL ?? process.env.DPA_DATABASE_URL;
  if (!url) {
    console.error(
      JSON.stringify({ level: "error", msg: "reconcile_url_missing" }),
    );
    process.exit(2);
  }
  const sql = postgres(url, { max: 1 });
  try {
    const result = await runReconciliation(sql);
    console.log(JSON.stringify({ level: "info", msg: "reconcile_complete", ...result }));
    process.exit(result.ok ? 0 : 1);
  } finally {
    await sql.end({ timeout: 5 });
  }
}

const isEntry = process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isEntry) await main();
