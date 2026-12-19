import { describe, expect, test } from "vitest";
import { readFileSync } from "node:fs";

describe("worker test runner scope", () => {
  test("includes only source tests, never the compiled copies", () => {
    const configUrl = new URL("../vitest.config.ts", import.meta.url);
    const source = readFileSync(configUrl, "utf8");
    expect(source).toContain('include: ["src/**/*.test.ts"]');
    expect(source).not.toMatch(/include:[^\]]*dist/);
  });
});
