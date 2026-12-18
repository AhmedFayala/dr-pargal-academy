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
    // 2026-12-15: re-approved after fixing invariantVariables(), which emitted the
    // 75 theme-invariant names without the leading `--` (invalid custom properties).
    // 2026-12-18: additive role `layout-content-wide` 1600px (ADR-0028 §3), used only
    // at ≥1800 px; the ratified 1120px reading measure is unchanged.
    // Previous hash cb1932dba4ccfa11176760f48717ac40516168f31b318304aab87823a8fedddf.
    expect(hash).toBe("51ed8c10a87f22c2d519af86e317d8b6c8730cef3510466a501df97627d12938");
    expect(TOKENS_VERSION).toBe("0.4.0");
  });

  test("every emitted variable is a custom property", () => {
    const committed = readFileSync(CSS_PATH, "utf8");
    const declared = [...committed.matchAll(/^\s{2}([^:\s]+):/gm)].map((match) => match[1] ?? "");
    // Real CSS properties the generated file sets on purpose; everything else must be `--*`.
    const realProperties = new Set([
      "color-scheme",
      "font-family",
      "font-size",
      "letter-spacing",
      "line-height",
    ]);
    expect(declared.length).toBeGreaterThan(0);
    expect(declared.filter((name) => !name.startsWith("--") && !realProperties.has(name))).toEqual([]);
    expect(declared).toContain("--space-4");
    expect(declared).toContain("--motion-page");
  });
});
