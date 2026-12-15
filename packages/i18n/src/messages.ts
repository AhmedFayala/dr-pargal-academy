export const LOCALES = ["ar", "en"] as const;

export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "en";

const en = {
  "app.name": "Dr. Pargal Academy",
  greeting: "Welcome, {name}",
  "health.ok": "Service is healthy.",
  "error.VALIDATION_ERROR": "Some fields are not valid.",
  "error.UNAUTHORIZED": "Please sign in to continue.",
  "error.INVALID_CREDENTIALS": "The email or password is incorrect.",
  "error.INVALID_REFRESH_TOKEN": "The session has expired. Please sign in again.",
  "error.EMAIL_NOT_VERIFIED": "Please verify your email address first.",
  "error.FORBIDDEN": "You do not have permission to perform this action.",
  "error.NOT_FOUND": "The requested resource was not found.",
  "error.INVALID_VERIFICATION_CODE": "The verification code is invalid or has expired.",
  "error.INVALID_RESET_TOKEN": "The reset link is invalid or has expired.",
  "error.IDEMPOTENCY_CONFLICT": "This request conflicts with an earlier retry.",
  "error.RATE_LIMITED": "Too many attempts. Please try again shortly.",
  "error.PASSWORD_BREACHED":
    "This password appears in a public breach and cannot be used. Please choose a different one.",
  "error.GATE_REQUIRED": "This console is available only through the owner gate.",
  "error.INVALID_MFA_CODE": "The confirmation code is invalid or has expired.",
  "error.SESSION_EXPIRED": "The session has ended. Please sign in again.",
  "error.STEP_UP_REQUIRED": "Confirm this action on your phone to continue.",
  "error.INTERNAL_ERROR": "Something went wrong. Please try again.",
  "validation.invalid_type": "Unexpected value type.",
  "validation.invalid_value": "Value not allowed.",
  "validation.too_small": "Value is shorter than the minimum.",
  "validation.too_big": "Value exceeds the maximum.",
  "validation.invalid_format": "Invalid format.",
  "validation.unrecognized_keys": "Unknown fields.",
  "validation.unknown": "Invalid value.",
  "update.required.title": "Update required",
  "update.required.body": "This version requires an update to continue.",
  "update.available.title": "Update available",
  "update.available.body": "A newer version of the app is available.",
  "update.action.update": "Update",
  "update.action.later": "Later",
  "email.verify.subject": "Verify your email — {app}",
  "email.verify.body":
    "Your verification code is {code}. It expires in {minutes} minutes.\n\nIf you did not create an account, you can ignore this message.",
  "email.reset.subject": "Reset your password — {app}",
  "email.reset.body":
    "Open the app and enter this reset token: {token}\n\nIt expires in {minutes} minutes. If you did not request a reset, ignore this message; your password stays unchanged.",
} as const;

export type MessageKey = keyof typeof en;

const ar: Record<MessageKey, string> = {
  "app.name": "أكاديمية الدكتور برجل",
  greeting: "مرحباً، {name}",
  "health.ok": "الخدمة تعمل بشكل سليم.",
  "error.VALIDATION_ERROR": "بعض الحقول غير صالحة.",
  "error.UNAUTHORIZED": "يرجى تسجيل الدخول للمتابعة.",
  "error.INVALID_CREDENTIALS": "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
  "error.INVALID_REFRESH_TOKEN": "انتهت الجلسة. يرجى تسجيل الدخول مرة أخرى.",
  "error.EMAIL_NOT_VERIFIED": "يرجى تأكيد بريدك الإلكتروني أولاً.",
  "error.FORBIDDEN": "ليس لديك إذن لتنفيذ هذا الإجراء.",
  "error.NOT_FOUND": "المورد المطلوب غير موجود.",
  "error.INVALID_VERIFICATION_CODE": "رمز التحقق غير صالح أو منتهي الصلاحية.",
  "error.INVALID_RESET_TOKEN": "رابط إعادة التعيين غير صالح أو منتهي الصلاحية.",
  "error.IDEMPOTENCY_CONFLICT": "يتعارض هذا الطلب مع محاولة سابقة.",
  "error.RATE_LIMITED": "تمت محاولات كثيرة. يرجى المحاولة بعد قليل.",
  "error.PASSWORD_BREACHED":
    "كلمة المرور هذه ظهرت في تسريب عام ولا يمكن استخدامها. يرجى اختيار كلمة مرور أخرى.",
  "error.GATE_REQUIRED": "هذه اللوحة متاحة فقط عبر بوابة المالكين.",
  "error.INVALID_MFA_CODE": "رمز التأكيد غير صالح أو منتهي الصلاحية.",
  "error.SESSION_EXPIRED": "انتهت الجلسة. يرجى تسجيل الدخول مرة أخرى.",
  "error.STEP_UP_REQUIRED": "أكّد هذا الإجراء من هاتفك للمتابعة.",
  "error.INTERNAL_ERROR": "حدث خطأ ما. يرجى المحاولة مرة أخرى.",
  "validation.invalid_type": "قيمة من نوع غير متوقع.",
  "validation.invalid_value": "قيمة غير مسموح بها.",
  "validation.too_small": "القيمة أقصر من الحد الأدنى.",
  "validation.too_big": "القيمة تتجاوز الحد الأقصى.",
  "validation.invalid_format": "تنسيق غير صالح.",
  "validation.unrecognized_keys": "حقول غير معروفة.",
  "validation.unknown": "قيمة غير صالحة.",
  "update.required.title": "تحديث مطلوب",
  "update.required.body": "يتطلب هذا الإصدار تحديثاً للمتابعة.",
  "update.available.title": "تحديث متاح",
  "update.available.body": "يتوفر إصدار أحدث من التطبيق.",
  "update.action.update": "تحديث",
  "update.action.later": "لاحقاً",
  "email.verify.subject": "أكّد بريدك الإلكتروني — {app}",
  "email.verify.body":
    "رمز التحقق الخاص بك هو {code}. تنتهي صلاحيته خلال {minutes} دقيقة.\n\nإذا لم تنشئ حساباً، يمكنك تجاهل هذه الرسالة.",
  "email.reset.subject": "إعادة تعيين كلمة المرور — {app}",
  "email.reset.body":
    "افتح التطبيق وأدخل رمز إعادة التعيين هذا: {token}\n\nتنتهي صلاحيته خلال {minutes} دقيقة. إذا لم تطلب إعادة التعيين، تجاهل هذه الرسالة وستبقى كلمة المرور كما هي.",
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
