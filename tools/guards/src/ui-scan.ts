import { readdirSync, readFileSync } from "node:fs";
import { extname, join } from "node:path";

export type UiRule = "NO_HEX_COLOR" | "NO_RAW_STRING";

export type UiViolation = {
  file: string;
  rule: UiRule;
  detail: string;
};

const HEX_COLOR = /#[0-9a-fA-F]{3,8}\b/g;
const JSX_TEXT = />([^<>{} \n]*[A-Za-z\u0600-\u06FF][^<>{} \n]*)</g;
const RAW_ATTRIBUTE =
  /\b(title|aria-label|placeholder|alt)\s*=\s*["']([^"']*[A-Za-z\u0600-\u06FF][^"']*)["']/g;

/** A UI file may only use tokens and the i18n layer for color and user-facing text. */
export function scanUiSource(file: string, source: string): UiViolation[] {
  const violations: UiViolation[] = [];

  for (const match of source.matchAll(HEX_COLOR)) {
    violations.push({ file, rule: "NO_HEX_COLOR", detail: match[0] });
  }

  for (const match of source.matchAll(JSX_TEXT)) {
    const text = (match[1] ?? "").trim();
    if (text.length > 0) {
      violations.push({
        file,
        rule: "NO_RAW_STRING",
        detail: text.slice(0, 80),
      });
    }
  }

  for (const match of source.matchAll(RAW_ATTRIBUTE)) {
    violations.push({
      file,
      rule: "NO_RAW_STRING",
      detail: `${match[1] ?? "attr"}="${(match[2] ?? "").slice(0, 80)}"`,
    });
  }

  return violations;
}

export function scanUiTree(root: string): UiViolation[] {
  const violations: UiViolation[] = [];

  const walk = (directory: string): void => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) {
        walk(path);
      } else if ([".tsx", ".jsx"].includes(extname(entry.name))) {
        violations.push(...scanUiSource(path, readFileSync(path, "utf8")));
      }
    }
  };

  walk(root);
  return violations;
}
