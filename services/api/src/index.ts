import { serve } from "@hono/node-server";
import { loadApiConfig } from "@dr-pargal/config";
import { createApp } from "./app.js";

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

function shutdown(signal: string): void {
  console.log(JSON.stringify({ level: "info", msg: "shutting down", signal }));
  server.close(() => process.exit(0));
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
