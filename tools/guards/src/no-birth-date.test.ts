import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, expect, test } from "vitest";

const ROOT = resolve(import.meta.dirname, "../../..");
const SCAN_DIRS = ["packages", "services", "apps", "tools", "scripts", "infra"];
const SKIP_DIRS = new Set([
  "node_modules",
  "dist",
  ".turbo",
  "graphify-out",
  ".archify",
  "coverage",
  // Generated Android build tree from `expo prebuild`/Gradle; gitignored, never source.
  "android",
]);
const TEST_FILE = /\.(test|spec)\.(ts|tsx|js|mjs|cjs)$/;
const BIRTH_DATE = /(birthDate|birth_date|dateOfBirth|date_of_birth)/i;

function walk(dir: string, files: string[]): void {
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return;
  }
  for (const entry of entries) {
    if (SKIP_DIRS.has(entry)) {
      continue;
    }
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      walk(full, files);
    } else if (stat.isFile() && !TEST_FILE.test(entry)) {
      files.push(full);
    }
  }
}

describe("no birth date field in code or contract artifacts", () => {
  test("a grep over every non-test source and artifact returns no match", () => {
    const files: string[] = [];
    for (const dir of SCAN_DIRS) {
      walk(join(ROOT, dir), files);
    }
    expect(files.length).toBeGreaterThan(50);

    const offenders: string[] = [];
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      const match = BIRTH_DATE.exec(text);
      if (match) {
        offenders.push(`${relative(ROOT, file)}: ${match[1]}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  test("the committed OpenAPI document carries no birth date field", () => {
    const text = readFileSync(
      join(ROOT, "packages/contracts/openapi.v1.json"),
      "utf8",
    );
    expect(text).not.toMatch(BIRTH_DATE);
  });
});
