import { assertLoopbackHost } from "@dr-pargal/core";

export type ApiConfig = {
  host: string;
  port: number;
  /** Exact browser origins allowed to call the API. Empty means no CORS headers. */
  corsOrigins: string[];
  /** Proxy networks whose socket address may defer to the Cloudflare client header. */
  trustedProxyCidrs: string[];
};

const DEFAULT_HOST = "127.0.0.1";
const DEFAULT_PORT = 9081;

const LOOPBACK_HOSTNAMES = new Set(["127.0.0.1", "::1", "localhost"]);
const CIDR = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\/(\d{1,2})$/;

function splitList(raw: string | undefined): string[] {
  if (raw === undefined || raw.trim() === "") return [];
  return raw
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part !== "");
}

export function parseCorsOrigins(raw: string | undefined): string[] {
  const origins = splitList(raw);
  const seen = new Set<string>();
  for (const value of origins) {
    if (value === "*") throw new Error("DPA_CORS_ORIGINS must list exact origins, never '*'");
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      throw new Error(`DPA_CORS_ORIGINS contains an invalid origin: ${value}`);
    }
    if (url.origin !== value) {
      throw new Error(`DPA_CORS_ORIGINS must be a bare origin without a path: ${value}`);
    }
    if (url.protocol !== "https:" && !(url.protocol === "http:" && LOOPBACK_HOSTNAMES.has(url.hostname))) {
      throw new Error(`DPA_CORS_ORIGINS requires https, except on loopback: ${value}`);
    }
    if (seen.has(value)) throw new Error(`DPA_CORS_ORIGINS repeats an origin: ${value}`);
    seen.add(value);
  }
  return origins;
}

export function parseTrustedProxyCidrs(raw: string | undefined): string[] {
  const cidrs = splitList(raw);
  for (const value of cidrs) {
    const match = CIDR.exec(value);
    if (!match) throw new Error(`DPA_TRUSTED_PROXY_CIDRS contains an invalid CIDR: ${value}`);
    const octets = match.slice(1, 5).map(Number);
    const prefix = Number(match[5]);
    if (octets.some((octet) => octet > 255) || prefix > 32) {
      throw new Error(`DPA_TRUSTED_PROXY_CIDRS contains an invalid CIDR: ${value}`);
    }
  }
  return cidrs;
}

/**
 * Parse and validate the API listener config. A public bind is refused, not defaulted.
 * The single exception is an explicit container bind: inside a container network
 * namespace `0.0.0.0` is namespace-local, and the deployment must promise no
 * published API port (ADR-0019). The flag is never implied.
 */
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

  const containerBind = env.DPA_CONTAINER_BIND_ALLOWED === "1";
  if (host === "0.0.0.0" && containerBind) {
    // Allowed by the deployment contract only; no other non-loopback host is accepted.
  } else {
    assertLoopbackHost(host);
  }

  return {
    host,
    port,
    corsOrigins: parseCorsOrigins(env.DPA_CORS_ORIGINS),
    trustedProxyCidrs: parseTrustedProxyCidrs(env.DPA_TRUSTED_PROXY_CIDRS),
  };
}
