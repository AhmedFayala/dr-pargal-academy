import { createPrivateKey, createPublicKey, generateKeyPairSync, type KeyObject } from "node:crypto";
import postgres from "postgres";
import { createHasher, keyId, type Hasher, type SigningKey } from "./crypto.js";
import { createBreachCheck, createLimiter, type BreachCheck, type Limiter } from "./limiter.js";
import { AuthService, type AuthRuntime } from "./service.js";

export type AuthEnv = NodeJS.ProcessEnv;

export type Runtime = {
  sql: postgres.Sql;
  service: AuthService;
  serviceRuntime: AuthRuntime;
  hasher: Hasher;
  limiter: Limiter;
  breach: BreachCheck;
  signing: SigningKey;
  previous?: SigningKey;
  close(): Promise<void>;
};

function signingKeyFromPem(privatePem: string, publicPem?: string): SigningKey {
  const privateKey = createPrivateKey(privatePem);
  const publicKey: KeyObject = publicPem
    ? createPublicKey(publicPem)
    : createPublicKey(privateKey);
  return { kid: keyId(publicKey), privateKey, publicKey };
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

  const signing = env.DPA_ACCESS_TOKEN_PRIVATE_KEY
    ? signingKeyFromPem(env.DPA_ACCESS_TOKEN_PRIVATE_KEY, env.DPA_ACCESS_TOKEN_PUBLIC_KEY)
    : env.DPA_AUTH_EPHEMERAL_KEYS === "1"
      ? ephemeralKeys()
      : (() => {
          throw new Error("DPA_ACCESS_TOKEN_PRIVATE_KEY is required (or DPA_AUTH_EPHEMERAL_KEYS=1 in development)");
        })();

  const previous = env.DPA_ACCESS_TOKEN_PRIVATE_KEY_PREVIOUS
    ? signingKeyFromPem(env.DPA_ACCESS_TOKEN_PRIVATE_KEY_PREVIOUS, env.DPA_ACCESS_TOKEN_PUBLIC_KEY_PREVIOUS)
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
    log: (line) => console.log(JSON.stringify(line)),
  };

  return {
    sql,
    service: new AuthService(serviceRuntime),
    serviceRuntime,
    hasher,
    limiter,
    breach,
    signing,
    ...(previous ? { previous } : {}),
    close: async () => {
      await sql.end({ timeout: 5 });
    },
  };
}
