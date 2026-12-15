import {
  createPublicKey,
  verify as cryptoVerify,
  type KeyObject,
} from "node:crypto";
import type { MiddlewareHandler } from "hono";
import { errorResponse } from "@dr-pargal/contracts";
import { requestIdFor as requestId } from "../logging.js";

/**
 * The gate before sign-in (ADR-0024 §1). Cloudflare Access accepts only the two
 * owner emails; the origin verifies the signed assertion before it serves any admin
 * API response, so a leaked tunnel route is not an open sign-in page.
 */

export type AccessIdentity = { email: string };

export type AccessVerifier = {
  verify(assertion: string): Promise<AccessIdentity | null>;
};

type Jwk = {
  kid?: string;
  kty?: string;
  n?: string;
  e?: string;
  alg?: string;
  use?: string;
};

type JwksDocument = { keys?: Jwk[] };

export type AccessVerifierOptions = {
  /** Team domain, e.g. `ahmedsaleh.cloudflareaccess.com` (no scheme). */
  teamDomain: string;
  /** The Access application's AUD tag. */
  audience: string;
  /** Exactly the two owner emails, lowercased. */
  allowedEmails: readonly string[];
  /** Injectable for tests; defaults to the team's /cdn-cgi/access/certs. */
  fetchJwks?: () => Promise<JwksDocument>;
  now?: () => number;
  /** Certificate cache lifetime; 1 hour is the Cloudflare rotation window. */
  keyCacheSeconds?: number;
};

function decodeJson<T>(value: string): T {
  return JSON.parse(Buffer.from(value, "base64url").toString("utf8")) as T;
}

function normalizeTeamDomain(value: string): string {
  return value
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/\/+$/, "")
    .toLowerCase();
}

/**
 * Verifies a Cloudflare Access JWT (RS256) against the team certificate set and
 * checks audience, issuer, expiry and the owner allowlist. Unknown keys trigger one
 * refresh, because Cloudflare rotates signing certificates.
 */
export function createAccessVerifier(options: AccessVerifierOptions): AccessVerifier {
  const teamDomain = normalizeTeamDomain(options.teamDomain);
  const issuer = `https://${teamDomain}`;
  const allowed = new Set(options.allowedEmails.map((e) => e.trim().toLowerCase()));
  const now = options.now ?? (() => Date.now());
  const cacheSeconds = options.keyCacheSeconds ?? 3600;
  const fetchJwks =
    options.fetchJwks ??
    (async () => {
      const response = await fetch(`https://${teamDomain}/cdn-cgi/access/certs`);
      if (!response.ok) throw new Error(`access_certs_${response.status}`);
      return (await response.json()) as JwksDocument;
    });

  let keys = new Map<string, KeyObject>();
  let loadedAt = 0;

  async function loadKeys(): Promise<void> {
    const document = await fetchJwks();
    const next = new Map<string, KeyObject>();
    for (const jwk of document.keys ?? []) {
      if (
        jwk.kty !== "RSA" ||
        typeof jwk.kid !== "string" ||
        typeof jwk.n !== "string" ||
        typeof jwk.e !== "string"
      ) {
        continue;
      }
      next.set(
        jwk.kid,
        createPublicKey({
          key: { kty: "RSA", n: jwk.n, e: jwk.e },
          format: "jwk",
        }),
      );
    }
    keys = next;
    loadedAt = now();
  }

  async function keyFor(kid: string): Promise<KeyObject | null> {
    if (keys.size === 0 || now() - loadedAt > cacheSeconds * 1000) await loadKeys();
    let key = keys.get(kid);
    if (!key) {
      await loadKeys();
      key = keys.get(kid);
    }
    return key ?? null;
  }

  return {
    async verify(assertion: string): Promise<AccessIdentity | null> {
      const parts = assertion.split(".");
      if (parts.length !== 3) return null;
      const [rawHeader, rawPayload, rawSignature] = parts as [string, string, string];

      let header: { alg?: string; kid?: string };
      let payload: {
        aud?: string | string[];
        iss?: string;
        exp?: number;
        email?: string;
      };
      try {
        header = decodeJson(rawHeader);
        payload = decodeJson(rawPayload);
      } catch {
        return null;
      }
      if (header.alg !== "RS256" || typeof header.kid !== "string") return null;
      if (typeof payload.exp !== "number" || payload.exp * 1000 <= now()) return null;
      if (payload.iss !== issuer) return null;
      const audience = payload.aud;
      const audOk = Array.isArray(audience)
        ? audience.includes(options.audience)
        : audience === options.audience;
      if (!audOk) return null;
      const email = payload.email?.trim().toLowerCase();
      if (!email || !allowed.has(email)) return null;

      let key: KeyObject | null;
      try {
        key = await keyFor(header.kid);
      } catch {
        return null;
      }
      if (!key) return null;

      let signatureOk = false;
      try {
        signatureOk = cryptoVerify(
          "RSA-SHA256",
          Buffer.from(`${rawHeader}.${rawPayload}`, "utf8"),
          key,
          Buffer.from(rawSignature, "base64url"),
        );
      } catch {
        return null;
      }
      return signatureOk ? { email } : null;
    },
  };
}

export type GateOptions = {
  /** Null disables the gate for local development only. */
  verifier: AccessVerifier | null;
  /** Development-only header bypass; refused when NODE_ENV=production. */
  devBypass?: boolean;
};

/** The verified Access identity is exposed to downstream handlers under this key. */
export const ACCESS_EMAIL_KEY = "accessEmail";

/** Reads the identity the gate proved. Null when the request did not pass it. */
export function accessEmailFrom(c: { get(key: string): unknown }): string | null {
  const value = c.get(ACCESS_EMAIL_KEY);
  return typeof value === "string" && value.length > 0 ? value : null;
}

export function createGateMiddleware(options: GateOptions): MiddlewareHandler {
  const devBypass = options.devBypass === true && process.env.NODE_ENV !== "production";
  return async (c, next) => {
    if (options.verifier === null && devBypass) {
      // Test-only identity header; the production branch below never reads it.
      const devEmail = c.req.header("x-dev-access-email")?.trim().toLowerCase();
      if (devEmail) c.set(ACCESS_EMAIL_KEY as never, devEmail);
      await next();
      return;
    }
    if (options.verifier === null) {
      return c.json(errorResponse("GATE_REQUIRED", { requestId: requestId(c) }), 403);
    }
    const assertion = c.req.header("cf-access-jwt-assertion");
    if (!assertion) {
      return c.json(errorResponse("GATE_REQUIRED", { requestId: requestId(c) }), 403);
    }
    let identity: AccessIdentity | null = null;
    try {
      identity = await options.verifier.verify(assertion);
    } catch {
      identity = null;
    }
    if (!identity) {
      return c.json(errorResponse("GATE_REQUIRED", { requestId: requestId(c) }), 403);
    }
    c.set(ACCESS_EMAIL_KEY as never, identity.email);
    await next();
  };
}

/** Exported for tests that need the token shape without a browser. */
export function gateHeaderName(): string {
  return "cf-access-jwt-assertion";
}
