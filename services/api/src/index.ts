import { serve } from "@hono/node-server";
import { loadApiConfig } from "@dr-pargal/config";
import { createLogger } from "@dr-pargal/core";
import { createApp } from "./app.js";
import { logLevelFromEnv } from "./logging.js";
import { createShutdownHandler } from "./shutdown.js";
import { loadRuntime } from "./auth/runtime.js";

const config = loadApiConfig();
const logger = createLogger({ level: logLevelFromEnv(process.env.DPA_LOG_LEVEL) });

// The runtime is optional so a liveness-only process can start before secrets or a
// database exist; a configured deployment gets the full auth surface.
let runtime: Awaited<ReturnType<typeof loadRuntime>> | undefined;
try {
  runtime = await loadRuntime();
} catch (error) {
  logger.warn("auth_runtime_unconfigured", {
    reason: error instanceof Error ? error.message : "unknown",
  });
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
  logger,
});

const server = serve(
  { fetch: app.fetch, hostname: config.host, port: config.port },
  (info) => {
    logger.info("api_listening", {
      host: info.address,
      port: info.port,
      auth: runtime ? "enabled" : "disabled",
    });
  },
);

const shutdown = createShutdownHandler(server, { timeoutMs: 10_000 });

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("beforeExit", () => {
  void runtime?.close();
});
