import { Hono } from "hono";
import {
  CONTRACT_VERSION,
  type ErrorResponse,
  type HealthResponse,
} from "@dr-pargal/contracts";

/** Liveness only: the process is up. It must never depend on a downstream service. */
export function createApp(): Hono {
  const app = new Hono();

  app.get("/health/live", (c) => {
    const body: HealthResponse = {
      status: "ok",
      service: "api",
      contractVersion: CONTRACT_VERSION,
    };
    return c.json(body, 200);
  });

  app.notFound((c) => c.json({ error: "NOT_FOUND" } satisfies ErrorResponse, 404));

  app.onError((error, c) => {
    console.error(
      JSON.stringify({
        level: "error",
        msg: "unhandled_error",
        name: error.name,
      }),
    );
    return c.json({ error: "INTERNAL_ERROR" } satisfies ErrorResponse, 500);
  });

  return app;
}
