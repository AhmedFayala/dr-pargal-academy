import { z } from "zod";
import { strictObject } from "./primitives.js";
import { CONTRACT_VERSION } from "./version.js";

export const HealthResponseSchema = strictObject({
  status: z.literal("ok"),
  service: z.literal("api"),
  contractVersion: z.literal(CONTRACT_VERSION),
}).meta({ id: "HealthResponse" });

export type HealthResponse = z.infer<typeof HealthResponseSchema>;

/**
 * Readiness reports whether the service can serve authenticated traffic. It is
 * deliberately separate from liveness: a database outage answers 503 here while
 * `/health/live` keeps returning 200.
 */
export const HealthReadyResponseSchema = strictObject({
  status: z.enum(["ready", "unavailable"]),
  service: z.literal("api"),
  contractVersion: z.literal(CONTRACT_VERSION),
}).meta({ id: "HealthReadyResponse" });

export type HealthReadyResponse = z.infer<typeof HealthReadyResponseSchema>;
