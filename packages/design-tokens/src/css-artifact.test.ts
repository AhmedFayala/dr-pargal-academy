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
    // 2026-12-18: additive role `muted-soft` (light #ECECE5, dark #212D2A) for the
    // muted status pill; the 31 previously ratified roles are unchanged (dashboard.test).
    // Previous hash 05991ce18b1e390489bacffb9d692dc73afaa3e01f5d88a0c28a6e4c13311a35.
    expect(hash).toBe("cb1932dba4ccfa11176760f48717ac40516168f31b318304aab87823a8fedddf");
    expect(TOKENS_VERSION).toBe("0.3.0");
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
