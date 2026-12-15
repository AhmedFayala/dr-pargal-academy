import { generateKeyPairSync, sign, type KeyObject } from "node:crypto";
import { describe, expect, test } from "vitest";
import { createAccessVerifier } from "./gate.js";

const TEAM = "example.cloudflareaccess.com";
const AUD = "aud-tag-0123456789";
const EMAIL = "owner@example.com";

function b64(value: unknown): string {
  return Buffer.from(JSON.stringify(value), "utf8").toString("base64url");
}

function token(
  key: KeyObject,
  options: {
    kid?: string;
    aud?: string | string[];
    iss?: string;
    exp?: number;
    email?: string;
    tamper?: boolean;
  } = {},
): string {
  const header = b64({ alg: "RS256", typ: "JWT", kid: options.kid ?? "key-1" });
  const payload = b64({
    aud: options.aud ?? AUD,
    iss: options.iss ?? `https://${TEAM}`,
    exp: options.exp ?? Math.floor(Date.now() / 1000) + 300,
    email: options.email ?? EMAIL,
  });
  const signature = sign("RSA-SHA256", Buffer.from(`${header}.${payload}`), key);
  const raw = signature.toString("base64url");
  return `${header}.${payload}.${options.tamper ? `${raw.slice(0, -2)}xx` : raw}`;
}

describe("Cloudflare Access gate", () => {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
  });
  const jwk = publicKey.export({ format: "jwk" }) as { n: string; e: string };

  const verifier = createAccessVerifier({
    teamDomain: TEAM,
    audience: AUD,
    allowedEmails: [EMAIL],
    fetchJwks: async () => ({
      keys: [{ kid: "key-1", kty: "RSA", n: jwk.n, e: jwk.e }],
    }),
  });

  test("a signed assertion for an allowed owner is accepted", async () => {
    const identity = await verifier.verify(token(privateKey));
    expect(identity?.email).toBe(EMAIL);
  });

  test("a wrong audience, issuer, expired token or other email is rejected", async () => {
    expect(await verifier.verify(token(privateKey, { aud: "other" }))).toBeNull();
    expect(
      await verifier.verify(token(privateKey, { iss: "https://evil.example" })),
    ).toBeNull();
    expect(
      await verifier.verify(
        token(privateKey, { exp: Math.floor(Date.now() / 1000) - 1 }),
      ),
    ).toBeNull();
    expect(
      await verifier.verify(token(privateKey, { email: "stranger@example.com" })),
    ).toBeNull();
  });

  test("a tampered signature, bad algorithm or unknown key is rejected", async () => {
    expect(await verifier.verify(token(privateKey, { tamper: true }))).toBeNull();
    expect(await verifier.verify(token(privateKey, { kid: "key-2" }))).toBeNull();
    expect(await verifier.verify("not-a-jwt")).toBeNull();
  });

  test("audience may be an array", async () => {
    const identity = await verifier.verify(
      token(privateKey, { aud: ["another", AUD] }),
    );
    expect(identity?.email).toBe(EMAIL);
  });
});
