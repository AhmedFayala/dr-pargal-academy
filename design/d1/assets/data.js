/* D1 review — shared synthetic data and formatting helpers.
   All people, amounts and dates below are FICTIONAL demo data for design review.
   No real student data, no course content, no secrets. */
(function () {
  "use strict";

  var D1 = (window.D1 = window.D1 || {});

  D1.brand = {
    ar: "د. برجل اكاديمي",
    en: "Dr. Pargal Academy",
    legalAr: "أكاديمية الدكتور برجل",
    legalEn: "Dr. Pargal Academy Ltd.",
  };

  D1.sections = [
    { id: "overview", ar: "نظرة عامة", en: "Overview", icon: "grid" },
    { id: "students", ar: "الطلاب", en: "Students", icon: "users" },
    { id: "payments", ar: "المدفوعات", en: "Payments", icon: "wallet" },
    { id: "courses", ar: "الكورسات والمحاضرات", en: "Courses & lectures", icon: "play" },
    { id: "plans", ar: "الاشتراكات والخطط", en: "Subscriptions & plans", icon: "layers" },
    { id: "reports", ar: "التقارير", en: "Reports", icon: "chart" },
    { id: "settings", ar: "الإعدادات", en: "Settings", icon: "sliders" },
  ];

  D1.owners = [
    { ar: "أحمد", en: "Ahmed", initial: "أ", roleAr: "مالك", roleEn: "Owner" },
    { ar: "محمد", en: "Mohamed", initial: "م", roleAr: "مالك", roleEn: "Owner" },
  ];

  D1.kpis = [
    { key: "active", ar: "طالب نشط", en: "Active students", value: 382, delta: 12.4, dir: "up" },
    { key: "revenue", ar: "إيراد الشهر", en: "Revenue this month", value: 84500, money: true, delta: 8.1, dir: "up" },
    { key: "renew", ar: "تجديد خلال ١٤ يوم", en: "Renewals in 14 days", value: 27, delta: -3, dir: "down-warn" },
    { key: "hours", ar: "ساعات مشاهدة", en: "Watch hours", value: 1284, delta: 5.2, dir: "up" },
  ];

  D1.months = [
    { ar: "مايو", en: "May", revenue: 41000, students: 244 },
    { ar: "يونيو", en: "Jun", revenue: 46500, students: 268 },
    { ar: "يوليو", en: "Jul", revenue: 52000, students: 291 },
    { ar: "أغسطس", en: "Aug", revenue: 49800, students: 305 },
    { ar: "سبتمبر", en: "Sep", revenue: 61000, students: 322 },
    { ar: "أكتوبر", en: "Oct", revenue: 66500, students: 344 },
    { ar: "نوفمبر", en: "Nov", revenue: 74000, students: 366 },
    { ar: "ديسمبر", en: "Dec", revenue: 84500, students: 382 },
  ];

  D1.plans = [
    { id: "monthly", ar: "شهري", en: "Monthly", price: 450, months: 1 },
    { id: "quarterly", ar: "ربع سنوي", en: "Quarterly", price: 1200, months: 3 },
    { id: "term", ar: "خطة الترم", en: "Term plan", price: 3200, months: 6 },
  ];

  D1.status = {
    active: { ar: "نشط", en: "Active", tone: "ok" },
    expiring: { ar: "قرب الانتهاء", en: "Expiring", tone: "warn" },
    paused: { ar: "موقوف", en: "Paused", tone: "muted" },
    expired: { ar: "منتهي", en: "Expired", tone: "bad" },
    paid: { ar: "مدفوع", en: "Paid", tone: "ok" },
    pending: { ar: "قيد التحقق", en: "Pending", tone: "warn" },
    failed: { ar: "مرفوض", en: "Failed", tone: "bad" },
  };

  D1.students = [
    { id: "DPA-2026-0142", ar: "سلمى عبد الرحمن", en: "Salma Abdelrahman", phone: "+20 100 214 7742", plan: "term", status: "active", progress: 72, last: "2026-12-10", paid: 9600, balance: 0 },
    { id: "DPA-2026-0138", ar: "يوسف الشريف", en: "Youssef El-Sherif", phone: "+20 101 883 9021", plan: "quarterly", status: "active", progress: 45, last: "2026-12-11", paid: 4800, balance: 0 },
    { id: "DPA-2026-0151", ar: "مريم حسن", en: "Mariam Hassan", phone: "+20 106 442 1180", plan: "monthly", status: "expiring", progress: 88, last: "2026-12-11", paid: 1800, balance: 0 },
    { id: "DPA-2026-0127", ar: "عمر خالد", en: "Omar Khaled", phone: "+20 100 771 3405", plan: "term", status: "paused", progress: 31, last: "2026-11-28", paid: 6400, balance: 0 },
    { id: "DPA-2026-0109", ar: "نور الدين مصطفى", en: "Nour El-Din Mostafa", phone: "+20 109 220 7741", plan: "monthly", status: "expired", progress: 12, last: "2026-11-02", paid: 450, balance: 450 },
    { id: "DPA-2026-0146", ar: "هدى سمير", en: "Hoda Samir", phone: "+20 102 664 0093", plan: "term", status: "active", progress: 64, last: "2026-12-09", paid: 9600, balance: 0 },
    { id: "DPA-2026-0133", ar: "كريم فؤاد", en: "Karim Fouad", phone: "+20 100 315 8827", plan: "quarterly", status: "active", progress: 39, last: "2026-12-10", paid: 4800, balance: 0 },
    { id: "DPA-2026-0154", ar: "أمنية عادل", en: "Omnia Adel", phone: "+20 107 908 4412", plan: "monthly", status: "expiring", progress: 95, last: "2026-12-11", paid: 2700, balance: 0 },
    { id: "DPA-2026-0131", ar: "طارق منصور", en: "Tarek Mansour", phone: "+20 100 448 2036", plan: "term", status: "active", progress: 57, last: "2026-12-08", paid: 6400, balance: 0 },
    { id: "DPA-2026-0118", ar: "فاطمة الزهراء", en: "Fatma El-Zahraa", phone: "+20 105 772 6619", plan: "quarterly", status: "paused", progress: 22, last: "2026-11-20", paid: 1200, balance: 0 },
    { id: "DPA-2026-0157", ar: "ليلى مراد", en: "Layla Murad", phone: "+20 100 662 9044", plan: "quarterly", status: "active", progress: 68, last: "2026-12-07", paid: 3600, balance: 0 },
    { id: "DPA-2026-0159", ar: "حسام الدين عمر", en: "Hossam El-Din Omar", phone: "+20 106 331 8870", plan: "monthly", status: "expiring", progress: 81, last: "2026-12-11", paid: 2700, balance: 0 },
  ];

  D1.student = {
    id: "DPA-2026-0142",
    ar: "سلمى عبد الرحمن",
    en: "Salma Abdelrahman",
    phone: "+20 100 214 7742",
    email: "salma.a@example.com",
    joinedAr: "١٤ مارس ٢٠٢٦",
    joinedEn: "14 Mar 2026",
    plan: "term",
    status: "active",
    nextRenewalAr: "١٥ يناير ٢٠٢٧",
    nextRenewalEn: "15 Jan 2027",
    remainingAr: "٣٤ يومًا",
    remainingEn: "34 days",
    totalPaid: 9600,
    balance: 0,
    progress: 72,
    lastEn: "10 Dec 2026, 21:14",
    lastAr: "١٠ ديسمبر ٢٠٢٦، ٩:١٤ م",
    courses: [
      { ar: "التأسيس الشامل", en: "Complete foundation", done: 18, total: 24, lastAr: "الدرس ١٨ — القواعد الأساسية", lastEn: "Lesson 18 — Core rules" },
      { ar: "المراجعة المتقدمة", en: "Advanced review", done: 9, total: 18, lastAr: "الدرس ٩ — التطبيقات", lastEn: "Lesson 9 — Applications" },
      { ar: "حل الامتحانات", en: "Exam practice", done: 6, total: 12, lastAr: "الدرس ٦ — نموذج ٢٠٢٥", lastEn: "Lesson 6 — 2025 paper" },
      { ar: "الملخص النهائي", en: "Final revision", done: 0, total: 8, lastAr: "لم يبدأ", lastEn: "Not started" },
    ],
    payments: [
      { date: "2026-12-10", dateAr: "١٠ ديسمبر ٢٠٢٦", dateEn: "10 Dec 2026", amount: 3200, kindAr: "تجديد خطة الترم", kindEn: "Term plan renewal", methodAr: "إنستاباي", methodEn: "InstaPay", status: "paid" },
      { date: "2026-09-02", dateAr: "٢ سبتمبر ٢٠٢٦", dateEn: "2 Sep 2026", amount: 3200, kindAr: "تجديد خطة الترم", kindEn: "Term plan renewal", methodAr: "إنستاباي", methodEn: "InstaPay", status: "paid" },
      { date: "2026-06-01", dateAr: "١ يونيو ٢٠٢٦", dateEn: "1 Jun 2026", amount: 3200, kindAr: "بداية الخطة", kindEn: "Plan start", methodAr: "تحويل بنكي", methodEn: "Bank transfer", status: "paid" },
    ],
    activity: [
      { ar: "أكملت الدرس ١٨ في التأسيس الشامل", en: "Completed lesson 18 in Complete foundation", whenAr: "أمس، ٩:١٤ م", whenEn: "Yesterday, 21:14" },
      { ar: "دفعت تجديد خطة الترم — ٣٬٢٠٠ ج.م", en: "Paid term plan renewal — EGP 3,200", whenAr: "أمس، ٨:٥٢ م", whenEn: "Yesterday, 20:52" },
      { ar: "سجّلت الدخول من جهاز Android", en: "Signed in from an Android device", whenAr: "أمس، ٨:٤٠ م", whenEn: "Yesterday, 20:40" },
    ],
  };

  D1.payments = [
    { ar: "سلمى عبد الرحمن", en: "Salma Abdelrahman", amount: 3200, kindAr: "تجديد خطة الترم", kindEn: "Term renewal", methodAr: "إنستاباي", methodEn: "InstaPay", dateAr: "١٠ ديسمبر", dateEn: "10 Dec", status: "paid" },
    { ar: "مريم حسن", en: "Mariam Hassan", amount: 450, kindAr: "اشتراك شهري", kindEn: "Monthly plan", methodAr: "فودافون كاش", methodEn: "Vodafone Cash", dateAr: "٩ ديسمبر", dateEn: "9 Dec", status: "paid" },
    { ar: "كريم فؤاد", en: "Karim Fouad", amount: 1200, kindAr: "اشتراك ربع سنوي", kindEn: "Quarterly plan", methodAr: "تحويل بنكي", methodEn: "Bank transfer", dateAr: "٨ ديسمبر", dateEn: "8 Dec", status: "pending" },
    { ar: "أمنية عادل", en: "Omnia Adel", amount: 450, kindAr: "اشتراك شهري", kindEn: "Monthly plan", methodAr: "إنستاباي", methodEn: "InstaPay", dateAr: "٨ ديسمبر", dateEn: "8 Dec", status: "paid" },
    { ar: "هدى سمير", en: "Hoda Samir", amount: 3200, kindAr: "تجديد خطة الترم", kindEn: "Term renewal", methodAr: "إنستاباي", methodEn: "InstaPay", dateAr: "٤ ديسمبر", dateEn: "4 Dec", status: "paid" },
    { ar: "نور الدين مصطفى", en: "Nour El-Din Mostafa", amount: 450, kindAr: "اشتراك شهري", kindEn: "Monthly plan", methodAr: "بطاقة — Paymob", methodEn: "Card — Paymob", dateAr: "٢ ديسمبر", dateEn: "2 Dec", status: "failed" },
  ];

  D1.expiring = [
    { ar: "مريم حسن", en: "Mariam Hassan", planAr: "شهري", planEn: "Monthly", days: 5, amount: 450 },
    { ar: "أمنية عادل", en: "Omnia Adel", planAr: "شهري", planEn: "Monthly", days: 9, amount: 450 },
    { ar: "سارة إبراهيم", en: "Sara Ibrahim", planAr: "ربع سنوي", planEn: "Quarterly", days: 12, amount: 1200 },
    { ar: "محمود عاطف", en: "Mahmoud Atef", planAr: "شهري", planEn: "Monthly", days: 13, amount: 450 },
    { ar: "لينا وليد", en: "Lina Waleed", planAr: "ربع سنوي", planEn: "Quarterly", days: 14, amount: 1200 },
  ];

  D1.courses = [
    { ar: "التأسيس الشامل", en: "Complete foundation", lectures: 24, students: 214, avg: 61, statusAr: "منشور", statusEn: "Published" },
    { ar: "المراجعة المتقدمة", en: "Advanced review", lectures: 18, students: 156, avg: 48, statusAr: "منشور", statusEn: "Published" },
    { ar: "حل الامتحانات", en: "Exam practice", lectures: 12, students: 98, avg: 72, statusAr: "منشور", statusEn: "Published" },
    { ar: "الملخص النهائي", en: "Final revision", lectures: 8, students: 41, avg: 26, statusAr: "مسودة", statusEn: "Draft" },
  ];

  D1.numerals = { current: "arab" };

  var AR_DIGITS = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];

  D1.toArabicDigits = function (s) {
    return String(s).replace(/[0-9]/g, function (d) {
      return AR_DIGITS[+d];
    });
  };

  D1.num = function (n, lang, opts) {
    opts = opts || {};
    var useArab = lang === "ar" && D1.numerals.current === "arab";
    var locale = lang === "ar" ? (useArab ? "ar-EG-u-nu-arab" : "ar-EG-u-nu-latn") : "en-EG";
    var f = new Intl.NumberFormat(locale, {
      maximumFractionDigits: opts.decimals == null ? 0 : opts.decimals,
      minimumFractionDigits: opts.decimals == null ? 0 : opts.decimals,
    });
    return f.format(n);
  };

  D1.money = function (n, lang) {
    return D1.num(n, lang) + (lang === "ar" ? " ج.م" : " EGP");
  };

  D1.pct = function (n, lang) {
    return D1.num(n, lang) + (lang === "ar" ? "٪" : "%");
  };

  D1.date = function (iso, lang) {
    var d = new Date(iso + "T12:00:00Z");
    return new Intl.DateTimeFormat(lang === "ar" ? "ar-EG" : "en-GB", {
      day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
    }).format(d);
  };

  D1.plan = function (id) {
    for (var i = 0; i < D1.plans.length; i++) if (D1.plans[i].id === id) return D1.plans[i];
    return D1.plans[0];
  };

  D1.L = function (obj, lang) {
    return lang === "ar" ? obj.ar : obj.en;
  };

  D1.clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };

  /* ---------- icons: 24x24 stroke geometry, no emoji ---------- */
  var P = {
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.4"/><rect x="14" y="3" width="7" height="7" rx="1.4"/><rect x="3" y="14" width="7" height="7" rx="1.4"/><rect x="14" y="14" width="7" height="7" rx="1.4"/>',
    users: '<path d="M16 20v-1.6a3.4 3.4 0 0 0-3.4-3.4H6.4A3.4 3.4 0 0 0 3 18.4V20"/><circle cx="9.5" cy="8" r="3.4"/><path d="M17 4.4a3.4 3.4 0 0 1 0 6.6M21 20v-1.5a3.4 3.4 0 0 0-2.6-3.3"/>',
    wallet: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 9.4h18M16.5 14.5h1.6"/><path d="M6.5 6V4.6A1.6 1.6 0 0 1 8.4 3l9.4 2.2"/>',
    play: '<rect x="3" y="4" width="18" height="16" rx="2.4"/><path d="M10 9.2l4.6 2.8-4.6 2.8z"/>',
    layers: '<path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3.6 12.4L12 17l8.4-4.6M3.6 16.4L12 21l8.4-4.6"/>',
    chart: '<path d="M4 20V4"/><path d="M4 20h16"/><path d="M8 16.5v-5M12.6 16.5V8M17.2 16.5v-3"/>',
    sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.1"/><circle cx="9" cy="17" r="2.1"/>',
    search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.4 15.4L20 20"/>',
    bell: '<path d="M18 9a6 6 0 1 0-12 0c0 5-2 6-2 6h16s-2-1-2-6z"/><path d="M10 19a2.2 2.2 0 0 0 4 0"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    chevron: '<path d="M8 10l4 4 4-4"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    check: '<path d="M5 12.5l4.2 4.2L19 6.8"/>',
    lock: '<rect x="4.5" y="10" width="15" height="10.5" rx="2"/><path d="M8 10V7.6a4 4 0 0 1 8 0V10"/><path d="M12 14v2.6"/>',
    shield: '<path d="M12 3l7.5 2.8v5.5c0 4.4-3.1 7.6-7.5 9.2-4.4-1.6-7.5-4.8-7.5-9.2V5.8L12 3z"/><path d="M8.8 12.2l2.2 2.2 4.2-4.4"/>',
    phone: '<path d="M6.4 3.5h3l1.4 3.6-1.9 1.4a12 12 0 0 0 5.6 5.6l1.4-1.9 3.6 1.4v3a2 2 0 0 1-2.2 2A16.6 16.6 0 0 1 4.4 5.7a2 2 0 0 1 2-2.2z"/>',
    mail: '<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="M4 7.5l8 5.4 8-5.4"/>',
    sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2v2.2M12 19.8V22M2 12h2.2M19.8 12H22M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M19.1 4.9l-1.6 1.6M6.5 17.5l-1.6 1.6"/>',
    moon: '<path d="M20 14.4A8.4 8.4 0 1 1 9.6 4a6.8 6.8 0 0 0 10.4 10.4z"/>',
    globe: '<circle cx="12" cy="12" r="8.6"/><path d="M3.4 12h17.2M12 3.4c2.4 2.4 3.6 5.4 3.6 8.6S14.4 18.2 12 20.6C9.6 18.2 8.4 15.2 8.4 12S9.6 5.8 12 3.4z"/>',
    more: '<circle cx="5.5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18.5" cy="12" r="1.3"/>',
    download: '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M4 19.5h16"/>',
    clock: '<circle cx="12" cy="12" r="8.6"/><path d="M12 7.4V12l3.2 2"/>',
    user: '<circle cx="12" cy="8" r="3.8"/><path d="M4.8 20.4a7.2 7.2 0 0 1 14.4 0"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 9.6h17M8 3v4M16 3v4"/>',
    card: '<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h3"/>',
    logout: '<path d="M9.5 4.5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h3.5"/><path d="M14.5 8l4 4-4 4M8 12h10.5"/>',
    filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    alert: '<path d="M12 4.2l8.4 14.4H3.6L12 4.2z"/><path d="M12 10v3.4M12 16.4v.2"/>',
    arrowUp: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    arrowDown: '<path d="M12 5v14M6 13l6 6 6-6"/>',
    eye: '<path d="M2.6 12S6 6.4 12 6.4 21.4 12 21.4 12 18 17.6 12 17.6 2.6 12 2.6 12z"/><circle cx="12" cy="12" r="2.6"/>',
    edit: '<path d="M4 20h4.2L20 8.2 15.8 4 4 15.8V20z"/><path d="M13.8 6l4.2 4.2"/>',
    refresh: '<path d="M20 11.4A8 8 0 0 0 6.2 6.2L4 8.4M4 12.6A8 8 0 0 0 17.8 17.8L20 15.6"/><path d="M4 4v4.4h4.4M20 20v-4.4h-4.4"/>',
  };

  D1.icon = function (name, size, extra) {
    var d = P[name] || P.grid;
    return (
      '<svg class="ic ' + (extra || "") + '" width="' + (size || 18) + '" height="' + (size || 18) +
      '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
      d + "</svg>"
    );
  };

  /* Arch mark: derived from the live landing favicon (arch + threshold line). */
  D1.arch = function (opts) {
    opts = opts || {};
    var stroke = opts.stroke || "currentColor";
    var line = opts.line || "currentColor";
    var sw = opts.width || 3.2;
    return (
      '<svg class="arch" viewBox="0 0 64 64" fill="none" aria-hidden="true" focusable="false">' +
      '<path d="M20 48V28a12 12 0 0 1 24 0v20" stroke="' + stroke + '" stroke-width="' + sw + '" stroke-linecap="square"/>' +
      '<path d="M15.5 48h33" stroke="' + line + '" stroke-width="' + sw + '" stroke-linecap="square"/>' +
      "</svg>"
    );
  };

  /* avatar initials from the localized name */
  D1.initials = function (name) {
    var parts = String(name).trim().split(/\s+/);
    return (parts[0] ? parts[0][0] : "") + (parts[1] ? parts[1][0] : "");
  };
})();
