/**
 * Deterministic synthetic fixtures for the Increment 6 verification receipts.
 *
 * SYNTHETIC ONLY. Every record here is generated from fixed constants: no student
 * data, no real e-mail address (the `.invalid` TLD is reserved by RFC 2606), no
 * secret. Every response also carries `x-receipts: synthetic` so a captured
 * network trace cannot be mistaken for production.
 *
 * Shapes are validated against `packages/contracts` by `verify-fixtures.mjs`.
 */

const U = (group, n) => `${group}-0000-4000-8000-${String(n).padStart(12, "0")}`;

const USER = Array.from({ length: 25 }, (_, i) => U("10000000", i + 1));
const ORDER = Array.from({ length: 25 }, (_, i) => U("20000000", i + 1));
const COURSE = Array.from({ length: 6 }, (_, i) => U("30000000", i + 1));
const LESSON = Array.from({ length: 30 }, (_, i) => U("40000000", i + 1));
const PLAN = Array.from({ length: 4 }, (_, i) => U("50000000", i + 1));
const OWNER = [U("60000000", 1), U("60000000", 2)];
const SESSION = Array.from({ length: 3 }, (_, i) => U("70000000", i + 1));

const at = (day, hour = 9, minute = 15) =>
  `2026-12-${String(day).padStart(2, "0")}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00.000Z`;

const email = (n) =>
  n === 1
    ? "student.01.with.a.long.address.for.layout@synth.invalid"
    : `student.${String(n).padStart(2, "0")}@synth.invalid`;
const name = (n) => `SYNTH Student ${String(n).padStart(2, "0")}`;

export const COURSE_SLUGS = [
  "synth-foundations",
  "synth-advanced-1",
  "synth-advanced-2",
  "synth-revision",
  "synth-practice",
  "synth-archive",
];

export const STUDENT_STATUS = ["active", "active", "pending", "active", "disabled", "active"];

export const students = USER.map((id, i) => ({
  id,
  email: email(i + 1),
  name: name(i + 1),
  status: STUDENT_STATUS[i % STUDENT_STATUS.length],
  createdAt: at(1 + (i % 12)),
  activeEntitlements: i % 4,
  lastOrderAt: i % 5 === 4 ? null : at(2 + (i % 10), 12, 5),
}));

export const payments = ORDER.map((orderId, i) => ({
  orderId,
  userId: USER[i % USER.length],
  studentEmail: email((i % USER.length) + 1),
  studentName: name((i % USER.length) + 1),
  courseId: COURSE[i % COURSE.length],
  courseSlug: COURSE_SLUGS[i % COURSE_SLUGS.length],
  amountPiastres: [45000, 120000, 75000, 250000, 60000][i % 5],
  currency: "EGP",
  status: ["paid", "pending", "paid", "failed", "refunded", "paid", "pending", "paid"][i % 8],
  provider: i % 3 === 0 ? "manual" : "paymob",
  ...(i % 3 === 0 ? {} : { providerOrderId: `SYNTH-PO-${String(i + 1).padStart(4, "0")}` }),
  createdAt: at(3 + (i % 11), 10, i % 60),
  updatedAt: at(3 + (i % 11), 11, i % 60),
}));

export const courses = COURSE.map((id, i) => ({
  id,
  slug: COURSE_SLUGS[i],
  title: `SYNTH Course ${i + 1}`,
  status: i === 5 ? "archived" : i === 4 ? "draft" : "published",
  lessonCount: 5,
  publishedLessonCount: i === 4 || i === 5 ? 2 : 5,
  createdAt: at(1, 8, 0),
  updatedAt: at(10, 8, 0),
}));

export const lessons = COURSE.flatMap((courseId, c) =>
  Array.from({ length: 5 }, (_, l) => ({
    id: LESSON[c * 5 + l],
    courseId,
    titleAr: `درس تجريبي ${c + 1}-${l + 1}`,
    titleEn: `SYNTH Lecture ${c + 1}.${l + 1}`,
    position: l + 1,
    durationSeconds: 2100 + l * 60,
    status: l < (c >= 4 ? 2 : 5) ? "published" : "draft",
    createdAt: at(2, 8, l),
    updatedAt: at(9, 8, l),
  })),
);

export const plans = PLAN.map((id, i) => ({
  id,
  slug: `synth-plan-${i + 1}`,
  nameAr: `خطة تجريبية ${i + 1}`,
  nameEn: `SYNTH Plan ${i + 1}`,
  pricePiastres: [45000, 120000, 250000, 60000][i],
  durationDays: i === 3 ? null : [30, 90, 365, 30][i],
  courseId: COURSE[i],
  courseSlug: COURSE_SLUGS[i],
  courseTitle: `SYNTH Course ${i + 1}`,
  status: i === 3 ? "archived" : "active",
  accessCount: [12, 7, 3, 0][i],
  createdAt: at(1, 7, 0),
  updatedAt: at(8, 7, 0),
}));

export const audit = Array.from({ length: 25 }, (_, i) => ({
  id: String(9000 + i),
  actorType: i % 7 === 6 ? "system" : "admin",
  actorId: i % 7 === 6 ? null : OWNER[0],
  actorEmail: i % 7 === 6 ? null : "owner.one@synth.invalid",
  action: [
    "payment.verify",
    "student.update",
    "entitlement.grant",
    "report.export",
    "plan.change",
    "owner.session.revoke",
    "settings.security.update",
  ][i % 7],
  outcome: i % 9 === 8 ? "denied" : i % 11 === 10 ? "failure" : "success",
  targetType: ["payment", "student", "entitlement", "report", "plan", "owner", "settings"][i % 7],
  targetId: i % 7 === 6 ? null : U("20000000", (i % 25) + 1),
  requestId: `req_synth_${String(i + 1).padStart(4, "0")}`,
  createdAt: at(5 + (i % 9), 14, i % 60),
}));

export const weekStarts = Array.from({ length: 12 }, (_, i) => {
  const d = 21 + i * 0; // fixed base; weeks counted backwards from 2026-12-14
  const start = new Date(Date.UTC(2026, 8, 21) + i * 7 * 86400000);
  void d;
  return `${start.toISOString().slice(0, 10)}T00:00:00.000Z`;
});

export const overview = {
  kpis: {
    activeStudents: 18,
    activeEntitlements: 31,
    pendingPayments: payments.filter((payment) => payment.status === "pending").length,
    revenuePiastres: 2_415_000,
    refundsPiastres: 120_000,
  },
  revenue: weekStarts.map((weekStart, i) => ({
    weekStart,
    currentPiastres: 120_000 + i * 18_500,
    previousPiastres: 95_000 + i * 12_000,
  })),
  latestPayments: payments.slice(0, 8),
  generatedAt: at(15, 9, 30),
};

export const studentsList = { items: students, nextCursor: "synth-cursor-2" };

export const studentDetail = (id) => {
  const student = students.find((s) => s.id === id) ?? students[0];
  return {
    student,
    entitlements: COURSE.slice(0, student.activeEntitlements).map((courseId, i) => ({
      courseId,
      courseSlug: COURSE_SLUGS[i],
      grantedAt: at(4 + i),
      expiresAt: i % 2 === 0 ? null : "2027-03-01T00:00:00.000Z",
    })),
    payments: payments.filter((p) => p.userId === student.id).slice(0, 10),
  };
};

export const paymentsList = { items: payments, nextCursor: "synth-cursor-2" };

export const paymentDetail = (id) => {
  const payment = payments.find((p) => p.orderId === id) ?? payments[0];
  const student = students.find((s) => s.id === payment.userId) ?? students[0];
  return {
    payment,
    student,
    entitlements: [
      {
        courseId: payment.courseId,
        courseSlug: payment.courseSlug,
        grantedAt: payment.createdAt,
        expiresAt: null,
      },
    ],
  };
};

export const coursesList = {
  items: courses,
  nextCursor: "synth-cursor-2",
  upcoming: lessons
    .filter((lesson) => lesson.status === "draft")
    .slice(0, 6)
    .map((lesson) => ({
      courseId: lesson.courseId,
      courseSlug: COURSE_SLUGS[COURSE.indexOf(lesson.courseId)],
      lessonId: lesson.id,
      titleAr: lesson.titleAr,
      titleEn: lesson.titleEn,
      position: lesson.position,
      durationSeconds: lesson.durationSeconds,
    })),
};

export const courseDetail = (id) => {
  const course = courses.find((c) => c.id === id) ?? courses[0];
  return { course, lessons: lessons.filter((l) => l.courseId === course.id) };
};

export const plansList = {
  items: plans,
  nextCursor: null,
  access: { activeEntitlements: 31, activeStudents: 18 },
};

export const reports = (from, to) => {
  const start = from ?? "2026-11-16";
  const end = to ?? "2026-12-15";
  const days = Math.min(
    92,
    Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86400000) + 1,
  );
  const buckets = Array.from({ length: Math.max(1, days) }, (_, i) => {
    const d = new Date(Date.parse(`${start}T00:00:00Z`) + i * 86400000).toISOString().slice(0, 10);
    return {
      day: d,
      revenuePiastres: (i % 5) * 45_000,
      refundsPiastres: i % 9 === 8 ? 45_000 : 0,
      enrolments: i % 4,
    };
  });
  return {
    range: { from: start, to: end },
    revenuePiastres: buckets.reduce((sum, b) => sum + b.revenuePiastres, 0),
    refundsPiastres: buckets.reduce((sum, b) => sum + b.refundsPiastres, 0),
    enrolments: buckets.reduce((sum, b) => sum + b.enrolments, 0),
    activeStudents: 18,
    buckets,
  };
};

export const settings = {
  owners: OWNER.map((id, i) => ({
    id,
    email:
      i === 0
        ? "owner.one@synth.invalid"
        : "owner.two.with.a.long.address.for.layout@synth.invalid",
    name: `SYNTH Owner ${i + 1}`,
    status: "active",
    totpEnrolled: true,
    activeSessions: i === 0 ? 2 : 1,
    lastSessionAt: at(15, 8, 5 + i),
  })),
  sessions: SESSION.map((id, i) => ({
    id,
    createdAt: at(14 - i, 21, 0),
    lastUsedAt: at(15, 7 + i, 30),
    absoluteExpiresAt: at(15, 21, 0),
    revokedAt: null,
    current: i === 0,
  })),
  security: {
    idleMinutes: 15,
    absoluteHours: 8,
    accessTokenMinutes: 15,
    stepUpMinutes: 5,
    csrfHeader: "x-csrf-token",
  },
};

export const auditList = { items: audit, nextCursor: "synth-cursor-2", total: 60 };

export const session = {
  admin: { id: OWNER[0], email: "owner.one@synth.invalid", name: "SYNTH Owner 1" },
  accessToken: "synth.access.token.for.receipts.only",
  csrfToken: "synth-csrf-token-for-receipts-only-0001",
  expiresIn: 900,
};

export const me = {
  admin: session.admin,
  csrfToken: session.csrfToken,
};

export const login = { challenge: "synth-challenge-for-receipts-only-00000001", expiresIn: 600 };
export const stepUp = {
  stepUpToken: "synth-step-up-token-for-receipts-only-0001",
  expiresIn: 300,
  action: "payment.verify",
};

export const csv = [
  "day,revenue_piastres,refunds_piastres,enrolments",
  "2026-12-14,45000,0,1",
  "2026-12-15,90000,0,2",
].join("\n");
