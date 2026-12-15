import { createPrivateKey, createPublicKey, generateKeyPairSync, type KeyObject } from "node:crypto";
import { readFileSync } from "node:fs";
import type { MiddlewareHandler } from "hono";
import postgres from "postgres";
import { parseTrustedProxyCidrs } from "@dr-pargal/config";
import { parseKek } from "@dr-pargal/core";
import { createHasher, keyId, type Hasher, type SigningKey } from "./crypto.js";
import { createBreachCheck, createLimiter, type BreachCheck, type Limiter } from "./limiter.js";
import { AuthService, type AuthRuntime } from "./service.js";
import { createAccessVerifier, createGateMiddleware } from "../admin/gate.js";
import { AdminService } from "../admin/service.js";

export type AuthEnv = NodeJS.ProcessEnv;

export type AdminRuntime = {
  service: AdminService;
  gate: MiddlewareHandler;
};

export type Runtime = {
  sql: postgres.Sql;
  service: AuthService;
  serviceRuntime: AuthRuntime;
  hasher: Hasher;
  limiter: Limiter;
  breach: BreachCheck;
  signing: SigningKey;
  previous?: SigningKey;
  /** Present only when DPA_ADMIN_ENABLED=1 (ADR-0024). */
  admin?: AdminRuntime;
  /** Proxy networks allowed to supply CF-Connecting-IP (ADR-0019). */
  trustedProxyCidrs: string[];
  close(): Promise<void>;
};

function signingKeyFromPem(privatePem: string, publicPem?: string): SigningKey {
  const privateKey = createPrivateKey(privatePem);
  const publicKey: KeyObject = publicPem
    ? createPublicKey(publicPem)
    : createPublicKey(privateKey);
  return { kid: keyId(publicKey), privateKey, publicKey };
}

/**
 * Key material can arrive inline or through a mounted file. A deployment keeps
 * PEMs out of environment values with the `*_FILE` variants; both are read here.
 */
export function keyMaterial(env: AuthEnv, name: string): string | undefined {
  const file = env[`${name}_FILE`];
  if (file !== undefined && file !== "") return readFileSync(file, "utf8");
  return env[name];
}


function ephemeralKeys(): SigningKey {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  return { kid: keyId(publicKey), privateKey, publicKey };
}

/**
 * Builds the auth runtime from the environment. Keys come from the environment and
 * never from the repository (ADR-0014 item 3); an ephemeral pair is allowed only
 * when DPA_AUTH_EPHEMERAL_KEYS=1, which is a development affordance, not a default.
 */
export async function loadRuntime(env: AuthEnv = process.env): Promise<Runtime> {
  const databaseUrl = env.DPA_DATABASE_URL;
  if (!databaseUrl) throw new Error("DPA_DATABASE_URL is required");

  const pepper = env.DPA_RATE_LIMIT_PEPPER;
  if (!pepper || pepper.length < 32) {
    throw new Error("DPA_RATE_LIMIT_PEPPER is required and must be at least 32 characters");
  }

  // KI-46: the outbox seals delivery credentials, so the API cannot start without
  // a valid key. A missing key is a configuration error, never a plaintext fallback.
  const keyKek = parseKek(keyMaterial(env, "DPA_KEY_KEK"));

  const privatePem = keyMaterial(env, "DPA_ACCESS_TOKEN_PRIVATE_KEY");
  const signing = privatePem
    ? signingKeyFromPem(privatePem, keyMaterial(env, "DPA_ACCESS_TOKEN_PUBLIC_KEY"))
    : env.DPA_AUTH_EPHEMERAL_KEYS === "1"
      ? ephemeralKeys()
      : (() => {
          throw new Error(
            "DPA_ACCESS_TOKEN_PRIVATE_KEY (or _FILE) is required (or DPA_AUTH_EPHEMERAL_KEYS=1 in development)",
          );
        })();

  const previousPrivate = keyMaterial(env, "DPA_ACCESS_TOKEN_PRIVATE_KEY_PREVIOUS");
  const previous = previousPrivate
    ? signingKeyFromPem(
        previousPrivate,
        keyMaterial(env, "DPA_ACCESS_TOKEN_PUBLIC_KEY_PREVIOUS"),
      )
    : undefined;


  const workers = Number(env.DPA_ARGON2_WORKERS ?? "4");
  const sql = postgres(databaseUrl, { max: Number(env.DPA_DATABASE_POOL_MAX ?? "20") });
  const hasher = await createHasher({ poolSize: Number.isFinite(workers) && workers > 0 ? workers : 4 });
  const limiter = createLimiter(sql);
  const breach = createBreachCheck({ enabled: env.DPA_BREACH_CHECK !== "off" });

  const serviceRuntime: AuthRuntime = {
    sql,
    hasher,
    limiter,
    breach,
    signing,
    ...(previous ? { previous } : {}),
    issuer: "dr-pargal-api",
    audience: "dr-pargal-app",
    pepper,
    keyKek,
    log: (line) => console.log(JSON.stringify(line)),
  };

  const service = new AuthService(serviceRuntime);

  // The admin surface is opt-in by configuration. When enabled it fails closed:
  // a missing CSRF secret, owner list or gate configuration stops the process.
  let admin: AdminRuntime | undefined;
  if (env.DPA_ADMIN_ENABLED === "1") {
    const csrf = env.DPA_CSRF_SECRET;
    if (!csrf || csrf.length < 32) {
      throw new Error("DPA_CSRF_SECRET must be at least 32 characters when the admin surface is enabled");
    }
    const owners = (env.DPA_ADMIN_OWNER_EMAILS ?? "")
      .split(",")
      .map((value) => value.trim().toLowerCase())
      .filter((value) => value.length > 0);
    if (owners.length !== 2) {
      throw new Error("DPA_ADMIN_OWNER_EMAILS must name exactly two owner emails");
    }
    const gateMode = env.DPA_ADMIN_GATE ?? "access";
    let verifier: ReturnType<typeof createAccessVerifier> | null = null;
    if (gateMode === "access") {
      const teamDomain = env.DPA_ACCESS_TEAM_DOMAIN;
      const audience = env.DPA_ACCESS_AUD;
      if (!teamDomain || !audience) {
        throw new Error("DPA_ACCESS_TEAM_DOMAIN and DPA_ACCESS_AUD are required for the access gate");
      }
      verifier = createAccessVerifier({
        teamDomain,
        audience,
        allowedEmails: owners,
      });
    } else if (gateMode !== "dev") {
      throw new Error("DPA_ADMIN_GATE must be 'access' or 'dev'");
    }
    admin = {
      service: new AdminService(serviceRuntime, {
        csrfSecret: Buffer.from(csrf, "utf8"),
        allowedOwnerEmails: owners,
        readClaims: (token, audience) => service.readClaims(token, audience),
      }),
      gate: createGateMiddleware({ verifier, devBypass: gateMode === "dev" }),
    };
  }

  return {
    sql,
    service,
    serviceRuntime,
    hasher,
    limiter,
    breach,
    signing,
    ...(previous ? { previous } : {}),
    ...(admin ? { admin } : {}),
    trustedProxyCidrs: parseTrustedProxyCidrs(env.DPA_TRUSTED_PROXY_CIDRS),
    close: async () => {
      await sql.end({ timeout: 5 });
    },
  };
}
