import { serve } from "@hono/node-server";
import { loadApiConfig } from "@dr-pargal/config";
import { createApp } from "./app.js";
import { createShutdownHandler } from "./shutdown.js";
import { loadRuntime } from "./auth/runtime.js";

const config = loadApiConfig();

// The runtime is optional so a liveness-only process can start before secrets or a
// database exist; a configured deployment gets the full auth surface.
let runtime: Awaited<ReturnType<typeof loadRuntime>> | undefined;
try {
  runtime = await loadRuntime();
} catch (error) {
  console.warn(
    JSON.stringify({
      level: "warn",
      msg: "auth runtime not configured; serving liveness only",
      reason: error instanceof Error ? error.message : "unknown",
    }),
  );
}

/**
 * Readiness is a bounded database probe. Liveness never consults it; a database
 * outage must not turn into a restart loop.
 */
const readiness = runtime
  ? async (): Promise<boolean> => {
      let timer: NodeJS.Timeout | undefined;
      try {
        const rows = await Promise.race([
          runtime.sql`select 1 as ok`,
          new Promise<never>((_, reject) => {
            timer = setTimeout(() => reject(new Error("readiness_timeout")), 2_000);
            timer.unref();
          }),
        ]);
        const first = (rows as Array<{ ok?: number }>)[0];
        return first?.ok === 1;
      } catch {
        return false;
      } finally {
        if (timer) clearTimeout(timer);
      }
    }
  : undefined;

const app = createApp({
  ...(runtime ? { runtime } : {}),
  corsOrigins: config.corsOrigins,
  ...(readiness ? { readiness } : {}),
});

const server = serve(
  { fetch: app.fetch, hostname: config.host, port: config.port },
  (info) => {
    console.log(
      JSON.stringify({
        level: "info",
        msg: "api listening",
        host: info.address,
        port: info.port,
        auth: runtime ? "enabled" : "disabled",
      }),
    );
  },
);

const shutdown = createShutdownHandler(server, { timeoutMs: 10_000 });

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("beforeExit", () => {
  void runtime?.close();
});
