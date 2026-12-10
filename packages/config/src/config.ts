import { assertLoopbackHost } from "@dr-pargal/core";

export type ApiConfig = {
  host: string;
  port: number;
};

const DEFAULT_HOST = "127.0.0.1";
const DEFAULT_PORT = 9081;

/** Parse and validate the API listener config. A public bind is refused, not defaulted. */
export function loadApiConfig(env: NodeJS.ProcessEnv = process.env): ApiConfig {
  const host = env.DPA_API_HOST?.trim() || DEFAULT_HOST;
  const rawPort = env.DPA_API_PORT?.trim();

  let port = DEFAULT_PORT;
  if (rawPort !== undefined && rawPort !== "") {
    if (!/^[0-9]+$/.test(rawPort)) {
      throw new Error(`DPA_API_PORT must be an integer, got "${rawPort}"`);
    }
    port = Number(rawPort);
    if (port < 1 || port > 65535) {
      throw new Error(`DPA_API_PORT must be between 1 and 65535, got "${rawPort}"`);
    }
  }

  assertLoopbackHost(host);
  return { host, port };
}
