import { createCipheriv, createDecipheriv, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Sealing for data that must be delivered but never stored in the clear (KI-46).
 *
 * The outbox carries a live reset token or verification code so the worker can put
 * it in an email. Encrypting the whole parameter object at rest means the table,
 * its indexes, and every backup hold only ciphertext. AES-256-GCM with a random
 * 96-bit IV per message and the template name as additional authenticated data, so
 * a payload cannot be replayed under a different template.
 */

export type SealedParams = {
  v: 1;
  iv: string;
  tag: string;
  ct: string;
};

export const KEK_BYTES = 32;

/** Parses a base64 or base64url 32-byte key; a wrong length is a configuration error. */
export function parseKek(value: string | undefined, variable = "DPA_KEY_KEK"): Buffer {
  if (value === undefined || value.trim() === "") {
    throw new Error(`${variable} is required (32 bytes, base64)`);
  }
  const key = Buffer.from(value.trim(), "base64");
  if (key.length !== KEK_BYTES) {
    throw new Error(`${variable} must decode to ${KEK_BYTES} bytes, got ${key.length}`);
  }
  return key;
}

export function sealJson(key: Buffer, value: unknown, aad: string): SealedParams {
  if (key.length !== KEK_BYTES) throw new Error("sealJson: key must be 32 bytes");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(aad, "utf8"));
  const ct = Buffer.concat([cipher.update(Buffer.from(JSON.stringify(value), "utf8")), cipher.final()]);
  return {
    v: 1,
    iv: iv.toString("base64url"),
    tag: cipher.getAuthTag().toString("base64url"),
    ct: ct.toString("base64url"),
  };
}

export function isSealed(value: unknown): value is SealedParams {
  if (value === null || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    candidate.v === 1 &&
    typeof candidate.iv === "string" &&
    typeof candidate.tag === "string" &&
    typeof candidate.ct === "string"
  );
}

/**
 * Opens a sealed payload. Throws on an unknown shape, a wrong key, or a tampered
 * ciphertext: a caller that cannot prove authenticity must not send the message.
 */
export function openJson(key: Buffer, sealed: unknown, aad: string): Record<string, unknown> {
  if (key.length !== KEK_BYTES) throw new Error("openJson: key must be 32 bytes");
  if (!isSealed(sealed)) throw new Error("openJson: payload is not sealed");
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(sealed.iv, "base64url"));
  decipher.setAAD(Buffer.from(aad, "utf8"));
  decipher.setAuthTag(Buffer.from(sealed.tag, "base64url"));
  const plain = Buffer.concat([
    decipher.update(Buffer.from(sealed.ct, "base64url")),
    decipher.final(),
  ]);
  return JSON.parse(plain.toString("utf8")) as Record<string, unknown>;
}

/** Constant-time key comparison, used when a key arrives from two sources. */
export function sameKey(a: Buffer, b: Buffer): boolean {
  return a.length === b.length && timingSafeEqual(a, b);
}
