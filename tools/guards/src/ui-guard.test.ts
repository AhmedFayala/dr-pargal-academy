import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";

type UiGuardModule = typeof import("./ui-scan.js");

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));

async function loadGuard(): Promise<UiGuardModule | null> {
  try {
    return await import("./ui-scan.js");
  } catch {
    return null;
  }
}

describe("UI foundation guard", () => {
  test("the real app packages contain no hex colors or raw user-facing strings", async () => {
    const mod = await loadGuard();
    expect(mod).not.toBeNull();

    expect(mod!.scanUiTree(join(ROOT, "apps"))).toEqual([]);
  });

  test("the canary is rejected for both rules", async () => {
    const mod = await loadGuard();
    expect(mod).not.toBeNull();

    const violations = mod!.scanUiTree(join(ROOT, "tools/fixtures/ui-violation"));
    const rules = new Set(violations.map((v) => v.rule));
    expect(rules).toContain("NO_HEX_COLOR");
    expect(rules).toContain("NO_RAW_STRING");
  });
});
