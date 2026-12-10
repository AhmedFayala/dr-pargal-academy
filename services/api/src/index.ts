import { serve } from "@hono/node-server";
import { loadApiConfig } from "@dr-pargal/config";
import { createApp } from "./app.js";
import { createShutdownHandler } from "./shutdown.js";

const config = loadApiConfig();
const app = createApp();

const server = serve(
  { fetch: app.fetch, hostname: config.host, port: config.port },
  (info) => {
    console.log(
      JSON.stringify({
        level: "info",
        msg: "api listening",
        host: info.address,
        port: info.port,
      }),
    );
  },
);

const shutdown = createShutdownHandler(server, { timeoutMs: 10_000 });

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
