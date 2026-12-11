import { describe, expect, test } from "vitest";
import { openJson, parseKek, sealJson } from "./seal.js";

const KEY = Buffer.alloc(32, 7);
const AAD = "email_outbox:password_reset";

describe("sealed outbox parameters (KI-46)", () => {
  test("round-trips and leaves no plaintext in the envelope", () => {
    const secret = "reset-token-value-abcdefghijklmnopqrstuvwxyz0123456789";
    const sealed = sealJson(KEY, { token: secret, expiresInMinutes: 30 }, AAD);
    expect(JSON.stringify(sealed)).not.toContain(secret);
    expect(sealed.v).toBe(1);
    expect(openJson(KEY, sealed, AAD)).toEqual({ token: secret, expiresInMinutes: 30 });
  });

  test("rejects a tampered ciphertext", () => {
    const sealed = sealJson(KEY, { code: "123456" }, "email_outbox:verify_email");
    const bytes = Buffer.from(sealed.ct, "base64url");
    bytes[0] = bytes[0]! ^ 0xff;
    const tampered = { ...sealed, ct: bytes.toString("base64url") };
    expect(() => openJson(KEY, tampered, "email_outbox:verify_email")).toThrow();
  });

  test("rejects a wrong key or a different template", () => {
    const sealed = sealJson(KEY, { code: "123456" }, "email_outbox:verify_email");
    expect(() => openJson(Buffer.alloc(32, 9), sealed, "email_outbox:verify_email")).toThrow();
    expect(() => openJson(KEY, sealed, "email_outbox:password_reset")).toThrow();
    expect(() => openJson(KEY, { code: "123456" }, "email_outbox:verify_email")).toThrow(
      "not sealed",
    );
  });

  test("a missing or short key is a configuration error, never a fallback", () => {
    expect(() => parseKek(undefined)).toThrow(/required/);
    expect(() => parseKek("")).toThrow(/required/);
    expect(() => parseKek(Buffer.alloc(16, 1).toString("base64"))).toThrow(/32 bytes/);
    expect(parseKek(KEY.toString("base64")).length).toBe(32);
  });
});
