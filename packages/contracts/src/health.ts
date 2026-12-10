import { z } from "zod";
import { strictObject } from "./primitives.js";
import { CONTRACT_VERSION } from "./version.js";

export const HealthResponseSchema = strictObject({
  status: z.literal("ok"),
  service: z.literal("api"),
  contractVersion: z.literal(CONTRACT_VERSION),
}).meta({ id: "HealthResponse" });

export type HealthResponse = z.infer<typeof HealthResponseSchema>;
