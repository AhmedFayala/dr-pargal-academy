export const LOCALES = ["ar", "en"] as const;

export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "en";

const en = {
  "app.name": "Dr. Pargal Academy",
  greeting: "Welcome, {name}",
  "health.ok": "Service is healthy.",
  "error.NOT_FOUND": "The requested resource was not found.",
  "error.INTERNAL_ERROR": "Something went wrong. Please try again.",
} as const;

export type MessageKey = keyof typeof en;

const ar: Record<MessageKey, string> = {
  "app.name": "أكاديمية الدكتور بارجال",
  greeting: "مرحباً، {name}",
  "health.ok": "الخدمة تعمل بشكل سليم.",
  "error.NOT_FOUND": "المورد المطلوب غير موجود.",
  "error.INTERNAL_ERROR": "حدث خطأ ما. يرجى المحاولة مرة أخرى.",
};

export const messages: Record<Locale, Record<MessageKey, string>> = { ar, en };

/** Every user-facing string goes through this function; both catalogs are complete by type. */
export function t(
  locale: Locale,
  key: MessageKey,
  values?: Record<string, string | number>,
): string {
  let message = messages[locale][key];
  if (values) {
    for (const [name, value] of Object.entries(values)) {
      message = message.replaceAll(`{${name}}`, String(value));
    }
  }
  return message;
}
