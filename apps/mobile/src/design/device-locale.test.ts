import { describe, expect, test } from "vitest";
import { localeFromTag, resolveDeviceLocale } from "./device-locale";

describe("device language detection", () => {
  test("Arabic phone tags open Arabic", () => {
    expect(localeFromTag("ar_EG")).toBe("ar");
    expect(localeFromTag("ar-SA")).toBe("ar");
    expect(localeFromTag("AR")).toBe("ar");
    expect(resolveDeviceLocale("ar_EG")).toBe("ar");
  });

  test("English phone tags open English", () => {
    expect(localeFromTag("en_US")).toBe("en");
    expect(localeFromTag("en-GB")).toBe("en");
    expect(localeFromTag("en")).toBe("en");
    expect(resolveDeviceLocale("en_US")).toBe("en");
  });

  test("unsupported or missing tags fall back to the Arabic-first default", () => {
    expect(localeFromTag("fr_FR")).toBeNull();
    expect(localeFromTag("")).toBeNull();
    expect(localeFromTag(null)).toBeNull();
    expect(localeFromTag(undefined)).toBeNull();
    expect(resolveDeviceLocale("de-DE")).toBe("ar");
    expect(resolveDeviceLocale(null)).toBe("ar");
  });
});
