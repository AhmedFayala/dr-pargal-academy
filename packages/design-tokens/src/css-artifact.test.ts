import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { renderTokensCss, TOKENS_VERSION } from "./tokens.js";

const CSS_PATH = new URL("../../../apps/admin/src/styles/tokens.css", import.meta.url);

describe("generated token CSS", () => {
  test("the committed app CSS is the package output", () => {
    const committed = readFileSync(CSS_PATH, "utf8");
    expect(committed).toBe(renderTokensCss());
  });

  test("the committed CSS carries the approved content hash", () => {
    const committed = readFileSync(CSS_PATH);
    const hash = createHash("sha256").update(committed).digest("hex");
    expect(hash).toBe("0ab5532910a86bc87bde3ec828494b756ec096f2126b0db18e1e22d172e67361");
    expect(TOKENS_VERSION).toBe("0.2.0");
  });
});
