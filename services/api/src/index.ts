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

const app = createApp(runtime ? { runtime } : {});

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
