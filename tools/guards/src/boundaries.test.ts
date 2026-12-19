import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, test } from "vitest";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));

function runDepcruise(...targets: string[]): {
  status: number;
  stdout: string;
} {
  try {
    const stdout = execFileSync(
      "pnpm",
      ["exec", "depcruise", "--config", ".dependency-cruiser.cjs", ...targets],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
    );
    return { status: 0, stdout };
  } catch (error) {
    const failure = error as { status?: number; stdout?: string };
    return { status: failure.status ?? 1, stdout: failure.stdout ?? "" };
  }
}

beforeAll(() => {
  if (!existsSync(join(ROOT, "packages/db/dist/index.js"))) {
    execFileSync("pnpm", ["--filter", "@dr-pargal/db", "build"], {
      cwd: ROOT,
      stdio: "inherit",
    });
  }
});

describe("documentation guard", () => {
  test("docs-check passes with installed dependencies present", () => {
    const stdout = execFileSync("bash", ["scripts/docs-check.sh"], {
      cwd: ROOT,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    expect(stdout).toContain("docs-check: PASS");
  });
});

describe("dependency boundaries", () => {
  // The mobile module graph pushed the workspace cruise past vitest's 5 s
  // default on CI runners; the assertion is unchanged, only the spawn budget.
  test("the workspace passes every boundary rule", () => {
    const result = runDepcruise("apps", "services", "packages");
    expect(result.status).toBe(0);
  }, 30_000);

  test("the canary importing db from contracts is rejected by contracts-purity", () => {
    const result = runDepcruise("tools/fixtures/boundary-violation/src");
    expect(result.status).not.toBe(0);
    expect(result.stdout).toContain("contracts-purity");
  }, 15_000);
});
