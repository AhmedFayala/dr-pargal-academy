import { describe, expect, test } from "vitest";

type I18nModule = typeof import("./index.js");

async function loadI18n(): Promise<I18nModule | null> {
  try {
    return await import("./index.js");
  } catch {
    return null;
  }
}

describe("i18n catalogs", () => {
  test("Arabic and English define the same keys", async () => {
    const mod = await loadI18n();
    expect(mod).not.toBeNull();

    const en = Object.keys(mod!.messages.en).sort();
    const ar = Object.keys(mod!.messages.ar).sort();
    expect(ar).toEqual(en);
  });

  test("no catalog value is empty and Arabic values are Arabic", async () => {
    const mod = await loadI18n();
    expect(mod).not.toBeNull();

    for (const locale of mod!.LOCALES) {
      for (const [key, value] of Object.entries(mod!.messages[locale])) {
        expect(value.trim().length, `${locale}.${key}`).toBeGreaterThan(0);
      }
    }
    for (const [key, value] of Object.entries(mod!.messages.ar)) {
      expect(value, `ar.${key}`).toMatch(/[\u0600-\u06FF]/);
    }
  });

  test("number labels state their true definitions in both locales", async () => {
    const mod = await loadI18n();
    expect(mod).not.toBeNull();

    // Account-status count: users.role = 'student' and status = 'active' (8), not
    // "not disabled" (11, which would fold in 3 pending accounts).
    expect(mod!.messages.en["overview.kpi.activeStudents"]).toBe("Active accounts");
    expect(mod!.messages.ar["overview.kpi.activeStudents"]).toBe("الحسابات النشطة");
    expect(mod!.messages.en["reports.kpi.activeStudents"]).toBe("Active accounts");
    expect(mod!.messages.ar["reports.kpi.activeStudents"]).toBe("الحسابات النشطة");

    // Access count: distinct students with an active access row (10), independent of
    // account status; it must not share the account-status label.
    expect(mod!.messages.en["plans.access.students"]).toBe("Students with active access");
    expect(mod!.messages.ar["plans.access.students"]).toBe("الطلاب الذين لديهم وصول نشط");
  });

  test("paste-code copy exists in both locales", async () => {
    const mod = await loadI18n();
    expect(mod).not.toBeNull();

    expect(mod!.messages.en["auth.code.paste"]).toBe("Paste code");
    expect(mod!.messages.ar["auth.code.paste"]).toBe("لصق الرمز");
    expect(mod!.messages.en["auth.code.paste.pill"]).toBe("Paste");
    expect(mod!.messages.ar["auth.code.paste.pill"]).toBe("لصق");
    expect(mod!.messages.en["auth.code.paste.denied"]).toContain("Clipboard access is blocked");
    expect(mod!.messages.ar["auth.code.paste.denied"]).toContain("الحافظة");
    expect(mod!.messages.en["auth.code.paste.invalid"]).toContain("six-digit code");
    expect(mod!.messages.ar["auth.code.paste.invalid"]).toContain("ستة أرقام");
    expect(mod!.messages.en["auth.code.cell"]).toContain("{label}");
    expect(mod!.messages.ar["auth.code.cell"]).toContain("{label}");
  });

  test("device limit and device-management copy exists in both locales", async () => {
    const mod = await loadI18n();
    expect(mod).not.toBeNull();

    expect(mod!.messages.en["error.DEVICE_LIMIT_REACHED"]).toContain("3 active devices");
    expect(mod!.messages.ar["error.DEVICE_LIMIT_REACHED"]).toMatch(/[٣3]/);
    expect(mod!.messages.ar["error.DEVICE_LIMIT_REACHED"]).toContain("الأجهزة");
    // No device-management resend endpoint exists: the action returns to sign-in
    // and must not claim it sent a code.
    expect(mod!.messages.en["device.limit.resend"]).toBe("Sign in again for a new code");
    expect(mod!.messages.ar["device.limit.resend"]).toBe("سجّل الدخول مجددًا للحصول على رمز جديد");
  });

  test("profile and consent copy exists in both locales", async () => {
    const mod = await loadI18n();
    expect(mod).not.toBeNull();

    expect(mod!.messages.en["profile.name.label"]).toBe("Display name");
    expect(mod!.messages.ar["profile.name.label"]).toBe("الاسم المعروض");
    expect(mod!.messages.en["profile.name.invalid"]).toContain("1 and 80");
    expect(mod!.messages.ar["profile.name.invalid"]).toContain("٨٠");
    expect(mod!.messages.en["profile.locale.invalid"]).toContain("Arabic or English");
    expect(mod!.messages.ar["profile.locale.invalid"]).toContain("العربية");
    expect(mod!.messages.en["profile.updated"]).toContain("updated");
    expect(mod!.messages.ar["profile.updated"]).toContain("تم تحديث");

    expect(mod!.messages.en["consent.title"]).toBe("Consents");
    expect(mod!.messages.ar["consent.title"]).toBe("الموافقات");
    expect(mod!.messages.en["consent.empty"]).toContain("No consent");
    expect(mod!.messages.ar["consent.empty"]).toContain("لم تُسجَّل");
    expect(mod!.messages.en["consent.kind.terms"]).toBe("Terms of use");
    expect(mod!.messages.ar["consent.kind.terms"]).toBe("شروط الاستخدام");
    expect(mod!.messages.en["consent.kind.privacy"]).toBe("Privacy policy");
    expect(mod!.messages.ar["consent.kind.privacy"]).toBe("سياسة الخصوصية");

    expect(mod!.messages.en["catalog.empty"]).toBe("No course is published yet.");
    expect(mod!.messages.ar["catalog.empty"]).toBe("لا يوجد كورس منشور بعد.");
    expect(mod!.messages.en["catalog.access.available"]).toBe("Available");
    expect(mod!.messages.ar["catalog.access.available"]).toBe("متاح");
    expect(mod!.messages.en["catalog.access.locked"]).toBe("Locked");
    expect(mod!.messages.ar["catalog.access.locked"]).toBe("مغلق");
    expect(mod!.messages.en["catalog.duration.unknown"]).toBe("Duration not published yet");
    expect(mod!.messages.ar["catalog.duration.unknown"]).toBe("المدة غير متاحة بعد");
    expect(mod!.messages.en["catalog.lessons.empty"]).toBe("No lecture is published yet.");
    expect(mod!.messages.ar["catalog.lessons.empty"]).toBe("لا توجد محاضرات منشورة بعد.");
  });

  test("renders the device-management code template in both locales", async () => {
    const mod = await loadI18n();
    expect(mod).not.toBeNull();

    const en = mod!.renderEmail("device_management", { code: "654321", expiresInMinutes: 15 }, "en");
    expect(en.subject).toContain("Dr. Pargal Academy");
    expect(en.text).toContain("654321");
    expect(en.text).toContain("15 minutes");

    const ar = mod!.renderEmail("device_management", { code: "654321", expiresInMinutes: 15 }, "ar");
    expect(ar.text).toMatch(/[\u0600-\u06FF]/);
    expect(ar.text).toContain("654321");
    expect(ar.text).not.toBe(en.text);
    expect(() => mod!.renderEmail("device_management", {}, "en")).toThrow(/email_params_missing_code/);
  });

  test("t interpolates named values in both locales", async () => {
    const mod = await loadI18n();
    expect(mod).not.toBeNull();

    expect(mod!.t("en", "greeting", { name: "Ahmed" })).toContain("Ahmed");
    expect(mod!.t("ar", "greeting", { name: "Ahmed" })).toContain("Ahmed");
  });
});

describe("email templates", () => {
  test("renders the verification template in both locales", async () => {
    const mod = await loadI18n();
    expect(mod).not.toBeNull();

    const en = mod!.renderEmail("verify_email", { code: "123456", expiresInMinutes: 15 }, "en");
    expect(en.subject).toContain("Dr. Pargal Academy");
    expect(en.text).toContain("123456");
    expect(en.text).toContain("15 minutes");

    const ar = mod!.renderEmail("verify_email", { code: "123456", expiresInMinutes: 15 }, "ar");
    expect(ar.subject).toMatch(/[\u0600-\u06FF]/);
    expect(ar.text).toContain("123456");
    expect(ar.text).not.toBe(en.text);
  });

  test("renders the reset template with the token", async () => {
    const mod = await loadI18n();
    expect(mod).not.toBeNull();

    const email = mod!.renderEmail("password_reset", { token: "abc-123", expiresInMinutes: 30 });
    expect(email.subject.length).toBeGreaterThan(0);
    expect(email.text).toContain("abc-123");
  });

  test("refuses an unknown template or a missing parameter", async () => {
    const mod = await loadI18n();
    expect(mod).not.toBeNull();

    expect(() => mod!.renderEmail("marketing", {})).toThrow(/email_template_unknown/);
    expect(() => mod!.renderEmail("verify_email", {})).toThrow(/email_params_missing_code/);
    expect(() => mod!.renderEmail("password_reset", { expiresInMinutes: 30 })).toThrow(
      /email_params_missing_token/,
    );
  });
});

describe("locale-aware formatting", () => {
  test("numbers are formatted per locale", async () => {
    const mod = await loadI18n();
    expect(mod).not.toBeNull();

    expect(mod!.formatNumber("en", 1234.5)).toBe("1,234.5");

    // ICU formats bare "ar" numbers with Latin digits; the currency symbol proves
    // the helper delegates to the locale rather than to one hard-coded format.
    const currency = { style: "currency", currency: "EGP" } as const;
    const ar = mod!.formatNumber("ar", 1234.5, currency);
    const en = mod!.formatNumber("en", 1234.5, currency);
    expect(ar).toContain("ج.م.");
    expect(en).toContain("EGP");
    expect(ar).not.toBe(en);
  });

  test("dates are formatted per locale", async () => {
    const mod = await loadI18n();
    expect(mod).not.toBeNull();

    const date = new Date("2026-12-10T12:00:00Z");
    expect(mod!.formatDate("en", date)).not.toBe(mod!.formatDate("ar", date));
  });

  test("Arabic plural categories select the right form", async () => {
    const mod = await loadI18n();
    expect(mod).not.toBeNull();

    const forms = {
      zero: "zero",
      one: "one",
      two: "two",
      few: "few",
      many: "many",
      other: "other",
    };
    expect(mod!.plural("ar", 0, forms)).toBe("zero");
    expect(mod!.plural("ar", 1, forms)).toBe("one");
    expect(mod!.plural("ar", 2, forms)).toBe("two");
    expect(mod!.plural("ar", 3, forms)).toBe("few");
    expect(mod!.plural("ar", 11, forms)).toBe("many");
    expect(mod!.plural("ar", 100, forms)).toBe("other");
  });
});
