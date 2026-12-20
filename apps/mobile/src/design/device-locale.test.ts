import { describe, expect, test } from "vitest";
import { deviceLocaleFrom, localeFromTag, resolveDeviceLocale } from "./device-locale";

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
    expect(localeFromTag("und")).toBeNull();
    expect(localeFromTag("und-EG")).toBeNull();
    expect(localeFromTag(null)).toBeNull();
    expect(localeFromTag(undefined)).toBeNull();
    expect(resolveDeviceLocale("de-DE")).toBe("ar");
    expect(resolveDeviceLocale(null)).toBe("ar");
  });

  test("empty or und primary tags fall through to the Intl source instead of forcing Arabic", () => {
    expect(deviceLocaleFrom("und", "en-US")).toBe("en");
    expect(deviceLocaleFrom("und-EG", "en_US")).toBe("en");
    expect(deviceLocaleFrom("", "en-US")).toBe("en");
    expect(deviceLocaleFrom("   ", "en-GB")).toBe("en");
    expect(deviceLocaleFrom(undefined, "en-US")).toBe("en");
    expect(deviceLocaleFrom("und", "ar-EG")).toBe("ar");
    expect(deviceLocaleFrom("und", null)).toBe("ar");
  });

  test("an unsupported real platform language keeps the Arabic-first default and never consults Intl", () => {
    expect(deviceLocaleFrom("fr-FR", "en-US")).toBe("ar");
    expect(deviceLocaleFrom("fr", "en")).toBe("ar");
    expect(deviceLocaleFrom("de-DE", "en_US")).toBe("ar");
    expect(deviceLocaleFrom("tr-TR", "en-US")).toBe("ar");
  });

  test("an unsupported Intl language also keeps the Arabic-first default", () => {
    expect(deviceLocaleFrom("und", "fr-FR")).toBe("ar");
    expect(deviceLocaleFrom("", "de-DE")).toBe("ar");
  });

  test("a supported primary tag wins and unsupported pair keeps the Arabic-first default", () => {
    expect(deviceLocaleFrom("en-GB", "ar-EG")).toBe("en");
    expect(deviceLocaleFrom("ar-SA", "en-US")).toBe("ar");
    expect(deviceLocaleFrom("fr-FR", "de-DE")).toBe("ar");
  });
});
