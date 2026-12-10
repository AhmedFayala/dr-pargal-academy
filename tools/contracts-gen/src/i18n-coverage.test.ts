import { describe, expect, test } from "vitest";
import {
  ERROR_CODES,
  VALIDATION_ISSUE_CODES,
  errorMessageKey,
} from "@dr-pargal/contracts";
import {
  LOCALES,
  messages,
  t,
  type MessageKey,
} from "@dr-pargal/i18n";

type Catalog = Record<string, string>;

function catalog(locale: (typeof LOCALES)[number]): Catalog {
  return messages[locale] as unknown as Catalog;
}

describe("error and validation catalogs", () => {
  test("every error code resolves in Arabic and English", () => {
    for (const locale of LOCALES) {
      for (const code of ERROR_CODES) {
        const key = errorMessageKey(code);
        const value = catalog(locale)[key];
        expect(value, `${locale}.${key}`).toBeTypeOf("string");
        expect(value?.trim().length, `${locale}.${key}`).toBeGreaterThan(0);
        expect(t(locale, key as MessageKey)).toBe(value);
      }
    }
  });

  test("every validation issue code resolves in Arabic and English", () => {
    for (const locale of LOCALES) {
      for (const code of VALIDATION_ISSUE_CODES) {
        const key = `validation.${code}`;
        const value = catalog(locale)[key];
        expect(value, `${locale}.${key}`).toBeTypeOf("string");
        expect(value?.trim().length, `${locale}.${key}`).toBeGreaterThan(0);
      }
    }
  });

  test("no stale error or validation key exists in the catalogs", () => {
    const knownErrorKeys = new Set<string>(
      ERROR_CODES.map((code) => errorMessageKey(code)),
    );
    const knownValidationKeys = new Set<string>(
      VALIDATION_ISSUE_CODES.map((code) => `validation.${code}`),
    );
    for (const locale of LOCALES) {
      for (const key of Object.keys(catalog(locale))) {
        if (key.startsWith("error.")) {
          expect(knownErrorKeys.has(key), `${locale}.${key}`).toBe(true);
        }
        if (key.startsWith("validation.")) {
          expect(knownValidationKeys.has(key), `${locale}.${key}`).toBe(true);
        }
      }
    }
  });
});
