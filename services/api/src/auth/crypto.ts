import { createHash, createHmac, randomBytes, randomUUID, sign as edSign, verify as edVerify, type KeyObject } from "node:crypto";
import { hash as argonHash, verify as argonVerify } from "@node-rs/argon2";
import {
  ACCESS_TOKEN_TTL_SECONDS,
  ARGON2_PARAMS,
  CLOCK_SKEW_SECONDS,
  POOL_WAIT_MS,
  type Argon2Params,
} from "./params.js";

export class PoolSaturatedError extends Error {
  constructor() {
    super("password verification pool is saturated");
    this.name = "PoolSaturatedError";
  }
}

/**
 * A fixed-size worker pool for the expensive KDF (ADR-0017 item 8). A caller waits
 * at most `waitMs` for a slot and is then rejected fast, so saturation becomes a
 * uniform 429 instead of unbounded latency and memory growth.
 */
export class VerificationPool {
  private active = 0;
  private readonly queue: Array<{
    resolve: (release: () => void) => void;
    reject: (error: Error) => void;
    timer: NodeJS.Timeout;
  }> = [];

  constructor(
    readonly size: number,
    private readonly waitMs: number = POOL_WAIT_MS,
  ) {
    if (size < 1) throw new Error("pool size must be at least 1");
  }

  get inFlight(): number {
    return this.active;
  }

  get queued(): number {
    return this.queue.length;
  }

  private acquire(): Promise<() => void> {
    const release = (): void => {
      this.active -= 1;
      const next = this.queue.shift();
      if (next) {
        clearTimeout(next.timer);
        this.active += 1;
        next.resolve(release);
      }
    };

    if (this.active < this.size) {
      this.active += 1;
      return Promise.resolve(release);
    }

    return new Promise((resolve, reject) => {
      const waiter = { resolve, reject, timer: setTimeout(() => {
        const index = this.queue.indexOf(waiter);
        if (index >= 0) this.queue.splice(index, 1);
        reject(new PoolSaturatedError());
      }, this.waitMs) };
      this.queue.push(waiter);
    });
  }

  async run<T>(work: () => Promise<T>): Promise<T> {
    const release = await this.acquire();
    try {
      return await work();
    } finally {
      release();
    }
  }
}

export type Hasher = {
  params: Argon2Params;
  hash(password: string): Promise<string>;
  /** Verifies a real hash. Callers must not branch on the string form. */
  verify(hash: string, password: string): Promise<boolean>;
  /** Same work as `verify` against a boot-generated dummy hash (ADR-0017 item 7). */
  verifyDummy(password: string): Promise<boolean>;
  pool: VerificationPool;
};

export async function createHasher(
  options: { params?: Argon2Params; poolSize?: number; waitMs?: number } = {},
): Promise<Hasher> {
  const params = options.params ?? ARGON2_PARAMS;
  const pool = new VerificationPool(options.poolSize ?? 4, options.waitMs ?? POOL_WAIT_MS);

  // Argon2id, version 0x13 (19). Written as literals because the library's enums are
  // ambient const enums, which verbatimModuleSyntax forbids importing as values.
  const argonOptions = {
    algorithm: 2,
    version: 1,
    memoryCost: params.memoryCostKiB,
    timeCost: params.timeCost,
    parallelism: params.parallelism,
  };

  // Generated at boot, not embedded: a parameter change can never leave the dummy
  // path doing different work from a real verification.
  const dummy = await argonHash(randomBytes(32).toString("base64url"), argonOptions);

  return {
    params,
    pool,
    hash: (password) => pool.run(() => argonHash(password, argonOptions)),
    verify: (hash, password) => pool.run(() => argonVerify(hash, password)),
    verifyDummy: async (password) => {
      try {
        return await pool.run(() => argonVerify(dummy, password));
      } catch {
        return false;
      }
    },
  };
}

/** Opaque token: 32 random bytes, base64url (43 characters). */
export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

/** Six-digit numeric code, uniformly distributed. */
export function randomNumericCode(): string {
  return String(randomBytes(4).readUInt32BE(0) % 1_000_000).padStart(6, "0");
}

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

/**
 * Verification codes are hashed with the user id as a salt: the code space is only
 * 10^6, so an unsalted hash would be offline-enumerable.
 */
export function verificationCodeHash(userId: string, code: string): string {
  return sha256Hex(`${userId}:${code}`);
}

/**
 * Device-management codes are salted with both the user id and the device id:
 * the code only redeems from the refused device and a 10^6 preimage space cannot
 * be enumerated offline.
 */
export function deviceManagementCodeHash(userId: string, deviceId: string, code: string): string {
  return sha256Hex(`${userId}:${deviceId}:${code}`);
}

export function opaqueTokenHash(token: string): string {
  return sha256Hex(token);
}

/** A stable, non-reversible subject key for rate limiting and logs. */
export function rateSubject(pepper: string, value: string): string {
  return sha256Hex(`${pepper}:${value}`);
}

export type AccessTokenClaims = {
  iss: string;
  aud: string;
  sub: string;
  sid: string;
  /**
   * Present only on scoped tokens (ADR-0030): `device_management` tokens may
   * only list and revoke devices. Student sessions carry no scope claim, and
   * every full-session surface refuses a token that carries one.
   */
  scope?: string;
  iat: number;
  exp: number;
  jti: string;
};

export type SigningKey = {
  kid: string;
  privateKey: KeyObject;
  publicKey: KeyObject;
};

export type JwksDocument = {
  keys: Array<{
    kty: "OKP";
    crv: "Ed25519";
    x: string;
    kid: string;
    alg: "EdDSA";
    use: "sig";
  }>;
};

function base64url(input: Buffer | string): string {
  return Buffer.from(input).toString("base64url");
}

/** kid is the first 16 hex characters of SHA-256 over the public key's SPKI DER. */
export function keyId(publicKey: KeyObject): string {
  const der = publicKey.export({ type: "spki", format: "der" });
  return createHash("sha256").update(der).digest("hex").slice(0, 16);
}

export function rawPublicKey(publicKey: KeyObject): string {
  const jwk = publicKey.export({ format: "jwk" }) as { x?: string };
  if (!jwk.x) throw new Error("public key has no raw x coordinate");
  return jwk.x;
}

export function signAccessToken(
  claims: Omit<AccessTokenClaims, "iat" | "exp" | "jti"> & {
    jti?: string;
    now?: number;
    ttlSeconds?: number;
  },
  key: SigningKey,
): string {
  const now = claims.now ?? Math.floor(Date.now() / 1000);
  const payload: AccessTokenClaims = {
    iss: claims.iss,
    aud: claims.aud,
    sub: claims.sub,
    sid: claims.sid,
    ...(claims.scope !== undefined ? { scope: claims.scope } : {}),
    iat: now,
    exp: now + (claims.ttlSeconds ?? ACCESS_TOKEN_TTL_SECONDS),
    jti: claims.jti ?? randomUUID(),
  };
  const header = { alg: "EdDSA", typ: "JWT", kid: key.kid };
  const signingInput = `${base64url(JSON.stringify(header))}.${base64url(JSON.stringify(payload))}`;
  const signature = edSign(null, Buffer.from(signingInput, "utf8"), key.privateKey);
  return `${signingInput}.${base64url(signature)}`;
}

export class TokenError extends Error {
  constructor(readonly reason: "malformed" | "bad_alg" | "unknown_kid" | "bad_signature" | "expired" | "not_yet_valid" | "wrong_issuer" | "wrong_audience") {
    super(reason);
    this.name = "TokenError";
  }
}

/**
 * Verifies signature and registered claims. `keys` is keyed by kid so a rotation
 * overlap works: the previous public key stays published until the overlap ends.
 */
export function verifyAccessToken(
  token: string,
  options: {
    keys: Map<string, KeyObject>;
    issuer: string;
    audience: string;
    now?: number;
    skewSeconds?: number;
  },
): AccessTokenClaims {
  const parts = token.split(".");
  if (parts.length !== 3) throw new TokenError("malformed");
  const [rawHeader, rawPayload, rawSignature] = parts as [string, string, string];

  let header: { alg?: string; kid?: string };
  let payload: AccessTokenClaims;
  try {
    header = JSON.parse(Buffer.from(rawHeader, "base64url").toString("utf8"));
    payload = JSON.parse(Buffer.from(rawPayload, "base64url").toString("utf8"));
  } catch {
    throw new TokenError("malformed");
  }

  if (header.alg !== "EdDSA") throw new TokenError("bad_alg");
  if (!header.kid) throw new TokenError("unknown_kid");
  const key = options.keys.get(header.kid);
  if (!key) throw new TokenError("unknown_kid");

  const signatureOk = edVerify(
    null,
    Buffer.from(`${rawHeader}.${rawPayload}`, "utf8"),
    key,
    Buffer.from(rawSignature, "base64url"),
  );
  if (!signatureOk) throw new TokenError("bad_signature");

  const now = options.now ?? Math.floor(Date.now() / 1000);
  const skew = options.skewSeconds ?? CLOCK_SKEW_SECONDS;

  if (payload.iss !== options.issuer) throw new TokenError("wrong_issuer");
  if (payload.aud !== options.audience) throw new TokenError("wrong_audience");
  if (typeof payload.exp !== "number" || now - skew > payload.exp) throw new TokenError("expired");
  if (typeof payload.iat === "number" && payload.iat - skew > now) throw new TokenError("not_yet_valid");
  if (typeof payload.sub !== "string" || typeof payload.sid !== "string") {
    throw new TokenError("malformed");
  }
  if (
    payload.scope !== undefined &&
    (typeof payload.scope !== "string" || payload.scope.length === 0 || payload.scope.length > 64)
  ) {
    throw new TokenError("malformed");
  }

  return payload;
}

export function jwksDocument(signing: SigningKey, previous?: SigningKey): JwksDocument {
  const keys: JwksDocument["keys"] = [
    {
      kty: "OKP",
      crv: "Ed25519",
      x: rawPublicKey(signing.publicKey),
      kid: signing.kid,
      alg: "EdDSA",
      use: "sig",
    },
  ];
  if (previous && previous.kid !== signing.kid) {
    keys.push({
      kty: "OKP",
      crv: "Ed25519",
      x: rawPublicKey(previous.publicKey),
      kid: previous.kid,
      alg: "EdDSA",
      use: "sig",
    });
  }
  return { keys };
}

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Decode(input: string): Buffer {
  const clean = input.toUpperCase().replace(/=+$/, "");
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const char of clean) {
    const index = BASE32_ALPHABET.indexOf(char);
    if (index === -1) throw new Error("invalid base32 character");
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      out.push((value >>> bits) & 0xff);
    }
  }
  return Buffer.from(out);
}

/** RFC 6238 TOTP, SHA-1, 6 digits, 30-second step, ±1 step of drift. */
export function totpCode(secretBase32: string, counter: number): string {
  const key = base32Decode(secretBase32);
  const buffer = Buffer.alloc(8);
  buffer.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac("sha1", key).update(buffer).digest();
  const offset = digest[digest.length - 1]! & 0x0f;
  const binary = digest.readUInt32BE(offset) & 0x7fffffff;
  return String(binary % 1_000_000).padStart(6, "0");
}

/** Constant-time comparison for short codes. */
export function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    // Still perform a comparison so the failure path costs the same.
    createHmac("sha256", "dpa").update(a).digest();
    return false;
  }
  return createHmac("sha256", "dpa").update(bufA).digest().equals(
    createHmac("sha256", "dpa").update(bufB).digest(),
  );
}

export function matchTotpCounter(
  secretBase32: string,
  code: string,
  options: { now?: number; window?: number } = {},
): number | null {
  if (!/^\d{6}$/.test(code)) return null;
  const now = options.now ?? Date.now();
  const window = options.window ?? 1;
  const counter = Math.floor(now / 1000 / 30);
  for (let drift = -window; drift <= window; drift += 1) {
    const candidate = counter + drift;
    if (safeEqual(totpCode(secretBase32, candidate), code)) return candidate;
  }
  return null;
}

export function verifyTotp(
  secretBase32: string,
  code: string,
  options: { now?: number; window?: number } = {},
): boolean {
  return matchTotpCounter(secretBase32, code, options) !== null;
}
