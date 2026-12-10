import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { keyMaterial } from "./runtime.js";

describe("keyMaterial", () => {
  test("reads inline material when no file is configured", () => {
    expect(keyMaterial({ DPA_ACCESS_TOKEN_PRIVATE_KEY: "inline" }, "DPA_ACCESS_TOKEN_PRIVATE_KEY")).toBe(
      "inline",
    );
  });

  test("prefers a mounted file over an inline value", () => {
    const dir = mkdtempSync(join(tmpdir(), "dpa-key-"));
    const file = join(dir, "private.pem");
    writeFileSync(file, "from-file", { mode: 0o600 });
    expect(
      keyMaterial(
        { DPA_ACCESS_TOKEN_PRIVATE_KEY: "inline", DPA_ACCESS_TOKEN_PRIVATE_KEY_FILE: file },
        "DPA_ACCESS_TOKEN_PRIVATE_KEY",
      ),
    ).toBe("from-file");
  });

  test("fails closed when the configured file is missing", () => {
    expect(() =>
      keyMaterial(
        { DPA_ACCESS_TOKEN_PRIVATE_KEY_FILE: "/nonexistent/dpa-private.pem" },
        "DPA_ACCESS_TOKEN_PRIVATE_KEY",
      ),
    ).toThrowError(/ENOENT/);
  });

  test("returns undefined when neither form is present", () => {
    expect(keyMaterial({}, "DPA_ACCESS_TOKEN_PRIVATE_KEY")).toBeUndefined();
  });
});
