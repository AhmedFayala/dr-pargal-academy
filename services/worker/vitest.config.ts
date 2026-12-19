import { defineConfig } from "vitest/config";

/**
 * Run source tests only. `tsc` also emits the test files into dist/ when the
 * package builds, and Vitest would otherwise execute those compiled copies as
 * a second, double-counted set of tests.
 */
export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
  },
});
