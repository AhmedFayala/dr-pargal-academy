import { describe, expect, test } from "vitest";
import { generateKeyPairSync } from "node:crypto";
import {
  createHasher,
  jwksDocument,
  keyId,
  PoolSaturatedError,
  safeEqual,
  signAccessToken,
  TokenError,
  totpCode,
  VerificationPool,
  verifyAccessToken,
  verifyTotp,
} from "./crypto.js";
import { createBreachCheck, TokenBucket } from "./limiter.js";
import { LIMITS } from "./params.js";

const { privateKey, publicKey } = generateKeyPairSync("ed25519");
const key = { kid: keyId(publicKey), privateKey, publicKey };

const baseClaims = {
  iss: "dr-pargal-api",
  aud: "dr-pargal-app",
  sub: "11111111-1111-7111-8111-111111111111",
  sid: "22222222-2222-7222-8222-222222222222",
  now: 1_800_000_000,
};

function decode(token: string): { header: Record<string, unknown>; payload: Record<string, unknown> } {
  const [h, p] = token.split(".");
  return {
    header: JSON.parse(Buffer.from(h!, "base64url").toString("utf8")),
    payload: JSON.parse(Buffer.from(p!, "base64url").toString("utf8")),
  };
}

describe("access tokens", () => {
  const keys = new Map([[key.kid, publicKey]]);

  test("round-trips and carries no roles or personal data", () => {
    const token = signAccessToken(baseClaims, key);
    const claims = verifyAccessToken(token, {
      keys,
      issuer: "dr-pargal-api",
      audience: "dr-pargal-app",
      now: baseClaims.now,
    });
    expect(claims.sub).toBe(baseClaims.sub);
    expect(claims.sid).toBe(baseClaims.sid);
    expect(claims.exp - claims.iat).toBe(900);
    const { header, payload } = decode(token);
    expect(header.alg).toBe("EdDSA");
    expect(header.kid).toBe(key.kid);
    for (const forbidden of ["role", "roles", "email", "entitlements", "name", "birthDate"]) {
      expect(payload).not.toHaveProperty(forbidden);
    }
  });

  test("carries a scope claim only when signed with one", () => {
    const scoped = signAccessToken({ ...baseClaims, scope: "device_management" }, key);
    const scopedClaims = verifyAccessToken(scoped, {
      keys,
      issuer: "dr-pargal-api",
      audience: "dr-pargal-app",
      now: baseClaims.now,
    });
    expect(scopedClaims.scope).toBe("device_management");

    const plain = signAccessToken(baseClaims, key);
    const plainClaims = verifyAccessToken(plain, {
      keys,
      issuer: "dr-pargal-api",
      audience: "dr-pargal-app",
      now: baseClaims.now,
    });
    expect(plainClaims).not.toHaveProperty("scope");
  });

  test("rejects a tampered payload and a tampered signature", () => {
    const token = signAccessToken(baseClaims, key);
    const [h, , s] = token.split(".");
    const payload = JSON.parse(Buffer.from(token.split(".")[1]!, "base64url").toString("utf8"));
    const forged = Buffer.from(JSON.stringify({ ...payload, sub: "attacker" })).toString("base64url");
    expect(() =>
      verifyAccessToken(`${h}.${forged}.${s}`, { keys, issuer: "dr-pargal-api", audience: "dr-pargal-app", now: baseClaims.now }),
    ).toThrow(TokenError);

    const badSig = Buffer.from("not-a-signature").toString("base64url");
    expect(() =>
      verifyAccessToken(`${h}.${token.split(".")[1]}.${badSig}`, {
        keys,
        issuer: "dr-pargal-api",
        audience: "dr-pargal-app",
        now: baseClaims.now,
      }),
    ).toThrow(/bad_signature|malformed/);
  });

  test("rejects alg=none and an unknown kid", () => {
    const noneHeader = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url");
    const payload = Buffer.from(JSON.stringify({ ...baseClaims, iat: baseClaims.now, exp: baseClaims.now + 900, jti: "x" })).toString("base64url");
    expect(() =>
      verifyAccessToken(`${noneHeader}.${payload}.`, { keys, issuer: "dr-pargal-api", audience: "dr-pargal-app", now: baseClaims.now }),
    ).toThrow(TokenError);

    const other = generateKeyPairSync("ed25519");
    const foreign = {
      kid: keyId(other.publicKey),
      privateKey: other.privateKey,
      publicKey: other.publicKey,
    };
    const foreignToken = signAccessToken(baseClaims, foreign);
    expect(() =>
      verifyAccessToken(foreignToken, { keys, issuer: "dr-pargal-api", audience: "dr-pargal-app", now: baseClaims.now }),
    ).toThrow(/unknown_kid/);
  });

  test("bounds clock skew at 60 seconds on exp and iat", () => {
    const token = signAccessToken(baseClaims, key);
    const exp = baseClaims.now + 900;
    // 60 seconds past expiry is still accepted; 61 is not.
    expect(() =>
      verifyAccessToken(token, { keys, issuer: "dr-pargal-api", audience: "dr-pargal-app", now: exp + 60 }),
    ).not.toThrow();
    expect(() =>
      verifyAccessToken(token, { keys, issuer: "dr-pargal-api", audience: "dr-pargal-app", now: exp + 61 }),
    ).toThrow(/expired/);

    // A token issued 61 seconds in the future is rejected; 60 is tolerated.
    expect(() =>
      verifyAccessToken(token, { keys, issuer: "dr-pargal-api", audience: "dr-pargal-app", now: baseClaims.now - 61 }),
    ).toThrow(/not_yet_valid/);
    expect(() =>
      verifyAccessToken(token, { keys, issuer: "dr-pargal-api", audience: "dr-pargal-app", now: baseClaims.now - 60 }),
    ).not.toThrow();
  });

  test("rejects the wrong audience and the wrong issuer", () => {
    const token = signAccessToken(baseClaims, key);
    expect(() =>
      verifyAccessToken(token, { keys, issuer: "dr-pargal-api", audience: "dr-pargal-admin", now: baseClaims.now }),
    ).toThrow(/wrong_audience/);
    expect(() =>
      verifyAccessToken(token, { keys, issuer: "someone-else", audience: "dr-pargal-app", now: baseClaims.now }),
    ).toThrow(/wrong_issuer/);
  });

  test("publishes both keys during a rotation overlap", () => {
    const previous = generateKeyPairSync("ed25519");
    const previousKey = { kid: keyId(previous.publicKey), privateKey: previous.privateKey, publicKey: previous.publicKey };
    const document = jwksDocument(key, previousKey);
    expect(document.keys).toHaveLength(2);
    expect(document.keys.map((k) => k.kid)).toContain(previousKey.kid);
    expect(document.keys.every((k) => k.alg === "EdDSA" && k.kty === "OKP")).toBe(true);
  });
});

describe("TOTP", () => {
  const secret = "JBSWY3DPEHPK3PXP";

  test("accepts the current step and one step of drift only", () => {
    const now = 1_800_000_000_000;
    const counter = Math.floor(now / 1000 / 30);
    expect(verifyTotp(secret, totpCode(secret, counter), { now })).toBe(true);
    expect(verifyTotp(secret, totpCode(secret, counter - 1), { now })).toBe(true);
    expect(verifyTotp(secret, totpCode(secret, counter + 1), { now })).toBe(true);
    expect(verifyTotp(secret, totpCode(secret, counter + 2), { now })).toBe(false);
    expect(verifyTotp(secret, "abc123", { now })).toBe(false);
  });

  test("safeEqual is false for differing lengths without throwing", () => {
    expect(safeEqual("123456", "123456")).toBe(true);
    expect(safeEqual("123456", "12345")).toBe(false);
    expect(safeEqual("", "123456")).toBe(false);
  });
});

describe("verification pool", () => {
  test("rejects fast when saturated instead of queueing without a bound", async () => {
    const pool = new VerificationPool(1, 20);
    let release!: () => void;
    const blocker = pool.run(() => new Promise<void>((resolve) => { release = resolve; }));
    await new Promise((resolve) => setTimeout(resolve, 5));
    await expect(pool.run(async () => 1)).rejects.toBeInstanceOf(PoolSaturatedError);
    release();
    await blocker;
    expect(pool.inFlight).toBe(0);
  });

  test("hasher produces a verifiable hash and a dummy verification with the same cost shape", async () => {
    const hasher = await createHasher({ poolSize: 2 });
    const hash = await hasher.hash("correct horse battery staple");
    expect(hash.startsWith("$argon2id$")).toBe(true);
    expect(await hasher.verify(hash, "correct horse battery staple")).toBe(true);
    expect(await hasher.verify(hash, "wrong")).toBe(false);
    expect(await hasher.verifyDummy("anything")).toBe(false);
  }, 20_000);
});

describe("breach check", () => {
  function fakeFetch(body: string | null, status = 200) {
    return async () => {
      if (body === null) throw new Error("network down");
      return { ok: status === 200, status, text: async () => body };
    };
  }

  test("matches a suffix locally and sends only the five-character prefix", async () => {
    const seen: string[] = [];
    const check = createBreachCheck({
      enabled: true,
      fetchImpl: async (url: string) => {
        seen.push(url);
        // Suffix of sha1("password") = 5BAA61E4C9B93F3F0682250B6CF8331B7EE68FD8
        return { ok: true, status: 200, text: async () => "1E4C9B93F3F0682250B6CF8331B7EE68FD8:3303004\r\n" };
      },
    });
    const result = await check.isBreached("password");
    expect(result.breached).toBe(true);
    expect(seen[0]).toContain("/5BAA6");
    expect(seen[0]!.split("/").pop()).toHaveLength(5);
  });

  test("fails open and opens the circuit after repeated failures", async () => {
    const check = createBreachCheck({ enabled: true, fetchImpl: fakeFetch(null), threshold: 2 });
    expect(await check.isBreached("x")).toEqual({ breached: false, unavailable: true });
    expect(await check.isBreached("x")).toEqual({ breached: false, unavailable: true });
    expect(check.circuitOpen()).toBe(true);
    expect(await check.isBreached("x")).toEqual({ breached: false, unavailable: true });
  });
});

describe("token bucket", () => {
  test("admits a burst then refills at the configured rate", () => {
    const bucket = new TokenBucket(3, 1, 0);
    expect(bucket.tryTake(1, 0)).toBe(true);
    expect(bucket.tryTake(1, 0)).toBe(true);
    expect(bucket.tryTake(1, 0)).toBe(true);
    expect(bucket.tryTake(1, 0)).toBe(false);
    expect(bucket.tryTake(1, 1_000)).toBe(true);
  });
});

describe("rate-limit policy", () => {
  test("every policy is internally consistent and recorded", () => {
    for (const [name, policy] of Object.entries(LIMITS)) {
      expect(policy.limit, name).toBeGreaterThan(0);
      expect(policy.windowSeconds, name).toBeGreaterThan(0);
      expect(policy.burst, name).toBeGreaterThan(0);
      expect(policy.burst, name).toBeLessThanOrEqual(policy.limit);
      expect(policy.scope.length, name).toBeGreaterThan(0);
    }
  });
});
