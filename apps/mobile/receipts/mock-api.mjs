#!/usr/bin/env node
// Deterministic local mock of the published v1 contracts for emulator receipts.
// Synthetic data only; never used by staging or production builds.
import http from "node:http";

const PORT = Number(process.env.MOCK_API_PORT ?? 18090);

const USER = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "student@demo.invalid",
  name: "Ahmed Student",
  locale: "ar",
  emailVerified: true,
  createdAt: "2026-12-19T10:00:00.000Z",
};

let state = {
  config: "normal", // normal | update | essential | maintenance
  consent: "granted", // granted | gate | closed
  consentFail: false, // true makes consent reads return 500 (non-offline error)
  login: "ok", // ok | device_limit
  devices: 3,
  requestCount: 0,
  configDelayMs: 0, // >0 holds /v1/app/config to capture the loading gate
  refreshFail: false, // true makes refresh return 401 -> session expired
};
let currentDeviceId = USER.id;
let rotate = 0;
let log = [];

function session() {
  rotate += 1;
  return {
    user: USER,
    tokens: {
      accessToken: `mock-access-token-${String(rotate).padStart(8, "0")}`,
      refreshToken: `mock-refresh-token-${String(rotate).padStart(30, "0")}`,
      tokenType: "Bearer",
      expiresIn: 900,
      refreshExpiresIn: 2592000,
    },
  };
}

function config() {
  const base = {
    platform: "android",
    serverTime: new Date().toISOString(),
    versionGate: {
      minVersionCode: 1,
      latestVersionCode: 1,
      latestVersionName: "1.0.0",
      essential: false,
      apkUrl: "https://get.ahmedsaleh.pro/app-1.apk",
      sha256: "a".repeat(64),
      releaseNotesUrl: null,
      updateRequired: false,
      updateAvailable: false,
    },
    maintenance: false,
    message: null,
    features: { minorsEnabled: false },
    consent: null,
  };
  if (state.config === "update") {
    base.versionGate = {
      ...base.versionGate,
      latestVersionCode: 2,
      latestVersionName: "1.1.0",
      updateAvailable: true,
      apkUrl: "https://get.ahmedsaleh.pro/app-2.apk",
      sha256: "c".repeat(64),
    };
  }
  if (state.config === "essential") {
    base.versionGate = {
      ...base.versionGate,
      minVersionCode: 2,
      latestVersionCode: 3,
      latestVersionName: "1.2.0",
      essential: true,
      updateRequired: true,
      apkUrl: "https://get.ahmedsaleh.pro/app-3.apk",
      sha256: "d".repeat(64),
    };
  }
  if (state.config === "maintenance") {
    base.maintenance = true;
    base.message = { ar: "صيانة مجدولة قصيرة، نعود بعد قليل.", en: "Short scheduled maintenance — we will be back soon." };
  }
  return base;
}

const COURSES = [
  {
    id: "22222222-2222-4222-8222-222222222222",
    slug: "psychiatry-foundations",
    title: { ar: "أساسيات الطب النفسي", en: "Psychiatry Foundations" },
    hasAccess: true,
    expiresAt: null,
  },
  {
    id: "22222222-2222-4222-8222-222222222223",
    slug: "neuroscience-foundations",
    title: { ar: "أساسيات علم الأعصاب", en: "Neuroscience Foundations" },
    hasAccess: true,
    expiresAt: "2027-01-01T00:00:00.000Z",
  },
  {
    id: "22222222-2222-4222-8222-222222222224",
    slug: "behavioral-science-foundations",
    title: { ar: "أساسيات العلوم السلوكية", en: "Behavioral Science Foundations" },
    hasAccess: false,
    expiresAt: null,
  },
];

const PLANS = {
  monthly: { id: "33333333-3333-4333-8333-333333333331", slug: "monthly", name: { ar: "شهري", en: "Monthly" }, durationDays: 30 },
  yearly: { id: "33333333-3333-4333-8333-333333333332", slug: "yearly", name: { ar: "سنوي", en: "Yearly" }, durationDays: 365 },
};

function courseDetail(course) {
  const titles = {
    "22222222-2222-4222-8222-222222222222": {
      ar: ["مقدمة في التقييم النفسي", "اضطرابات المزاج", "اضطرابات القلق"],
      en: ["Introduction to psychiatric assessment", "Mood disorders", "Anxiety disorders"],
    },
    "22222222-2222-4222-8222-222222222223": {
      ar: ["مراجعة التشريح العصبي", "النقل العصبي", "الفحص العصبي"],
      en: ["Neuroanatomy review", "Neurotransmission", "Neurological examination"],
    },
    "22222222-2222-4222-8222-222222222224": {
      ar: ["نماذج السلوك الصحي", "التواصل بين الطبيب والمريض", "تغيير السلوك"],
      en: ["Health behavior models", "Doctor-patient communication", "Behavior change"],
    },
  };
  const names = titles[course.id] ?? {
    ar: ["الدرس الأول", "الدرس الثاني", "الدرس الثالث"],
    en: ["Lesson one", "Lesson two", "Lesson three"],
  };
  const durations = [600, 0, 425];
  return {
    ...course,
    lessons: names.en.map((_, index) => ({
      id: `44444444-4444-4444-8444-44444444444${index}`,
      position: index + 1,
      title: { ar: names.ar[index], en: names.en[index] },
      durationSeconds: durations[index],
      publishedAt: `2026-12-1${index}T08:00:00.000Z`,
      state: index === 2 && !course.hasAccess ? "locked" : "available",
    })),
  };
}

const ENTITLEMENTS = [
  {
    courseId: COURSES[0].id,
    courseSlug: COURSES[0].slug,
    plan: PLANS.monthly,
    grantedAt: "2026-11-20T00:00:00.000Z",
    expiresAt: null,
    daysRemaining: null,
  },
  {
    courseId: COURSES[1].id,
    courseSlug: COURSES[1].slug,
    plan: PLANS.yearly,
    grantedAt: "2026-12-01T00:00:00.000Z",
    expiresAt: "2027-01-01T00:00:00.000Z",
    daysRemaining: 12,
  },
];

const HISTORY = [
  {
    kind: "renewal",
    occurredAt: "2026-12-01T10:30:00.000Z",
    courseId: COURSES[1].id,
    courseSlug: COURSES[1].slug,
    planBefore: { id: PLANS.yearly.id, slug: "yearly", name: PLANS.yearly.name },
    planAfter: { id: PLANS.yearly.id, slug: "yearly", name: PLANS.yearly.name },
    durationDays: 365,
    amountPaidPiastres: 149900,
    deductedPiastres: null,
    remainingDays: 12,
    newExpiry: "2027-01-01T00:00:00.000Z",
  },
  {
    kind: "grant",
    occurredAt: "2026-11-20T09:00:00.000Z",
    courseId: COURSES[0].id,
    courseSlug: COURSES[0].slug,
    planBefore: null,
    planAfter: { id: PLANS.monthly.id, slug: "monthly", name: PLANS.monthly.name },
    durationDays: 30,
    amountPaidPiastres: 49900,
    deductedPiastres: null,
    remainingDays: 30,
    newExpiry: "2026-12-20T09:00:00.000Z",
  },
];

function devices() {
  const list = [
    {
      deviceId: currentDeviceId,
      platform: "android",
      firstSeenAt: "2026-12-10T08:00:00.000Z",
      lastSeenAt: "2026-12-19T11:45:00.000Z",
    },
  ];
  if (state.devices >= 2) {
    list.push({
      deviceId: "55555555-5555-4555-8555-555555555551",
      platform: "android",
      firstSeenAt: "2026-11-02T08:00:00.000Z",
      lastSeenAt: "2026-12-17T20:10:00.000Z",
    });
  }
  if (state.devices >= 3) {
    list.push({
      deviceId: "55555555-5555-4555-8555-555555555552",
      platform: "android",
      firstSeenAt: "2026-10-15T08:00:00.000Z",
      lastSeenAt: "2026-12-12T17:00:00.000Z",
    });
  }
  return { devices: list.slice(0, state.devices), maxDevices: 3, notices: [] };
}

function requirement() {
  return {
    type: "terms_privacy",
    textVersion: "2026-12-19-v1",
    textSha256: "b".repeat(64),
    effectiveAt: "2026-12-19T00:00:00.000Z",
  };
}

function records() {
  if (state.consent !== "granted") return [];
  return [
    { policyKind: "terms", textVersion: "2026-12-19-v1", textSha256: "b".repeat(64), acceptedAt: "2026-12-19T10:05:00.000Z" },
    { policyKind: "privacy", textVersion: "2026-12-19-v1", textSha256: "b".repeat(64), acceptedAt: "2026-12-19T10:05:00.000Z" },
  ];
}

function send(res, status, body) {
  const text = body === null ? "" : JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(text),
  });
  res.end(text);
}

function error(res, status, code, details) {
  send(res, status, {
    error: code,
    messageKey: `error.${code}`,
    ...(details !== undefined ? { details } : {}),
    requestId: `mock-${state.requestCount}`,
  });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url ?? "/", `http://127.0.0.1:${PORT}`);
  let raw = "";
  req.on("data", (chunk) => {
    raw += chunk;
  });
  req.on("end", () => {
    let body = null;
    try {
      body = raw.length > 0 ? JSON.parse(raw) : null;
    } catch {
      body = null;
    }
    if (url.pathname === "/__control") {
      if (body && typeof body === "object") {
        state = { ...state, ...body };
      }
      send(res, 200, state);
      return;
    }
    if (url.pathname === "/__reset") {
      log = [];
      state = { config: "normal", consent: "granted", consentFail: false, login: "ok", devices: 3, requestCount: 0, configDelayMs: 0, refreshFail: false };
      send(res, 200, state);
      return;
    }
    if (url.pathname === "/__log") {
      send(res, 200, { log });
      return;
    }
    state.requestCount += 1;
    log.push({ method: req.method, path: url.pathname, search: url.search });
    const path = url.pathname;
    const deviceHeader = req.headers["x-device-id"];
    if (typeof deviceHeader === "string" && deviceHeader.length > 0) {
      if (path === "/v1/auth/login" && body?.device?.deviceId) {
        currentDeviceId = body.device.deviceId;
      } else if (path === "/v1/auth/refresh" || path === "/v1/auth/email/verify") {
        currentDeviceId = deviceHeader;
      }
    }

    if (req.method === "GET" && path === "/v1/app/config") {
      if (state.configDelayMs > 0) {
        setTimeout(() => send(res, 200, config()), state.configDelayMs);
        return;
      }
      send(res, 200, config());
      return;
    }
    if (req.method === "GET" && path === "/v1/consent/requirements") {
      if (state.consentFail) {
        error(res, 500, "INTERNAL_ERROR");
        return;
      }
      send(res, 200, { items: state.consent === "closed" ? [] : [requirement()] });
      return;
    }
    if (req.method === "GET" && path === "/v1/consent/records") {
      if (state.consentFail) {
        error(res, 500, "INTERNAL_ERROR");
        return;
      }
      send(res, 200, { items: records() });
      return;
    }
    if (req.method === "POST" && path === "/v1/consent/accept") {
      state.consent = "granted";
      send(res, 200, {
        recorded: [
          { type: "terms_privacy", textVersion: "2026-12-19-v1", textSha256: "b".repeat(64), acceptedAt: new Date().toISOString() },
        ],
      });
      return;
    }
    if (req.method === "POST" && path === "/v1/auth/register") {
      send(res, 202, { status: "accepted" });
      return;
    }
    if (req.method === "POST" && path === "/v1/auth/email/resend") {
      send(res, 202, { status: "accepted" });
      return;
    }
    if (req.method === "POST" && path === "/v1/auth/email/verify") {
      if (body?.code === "123456") {
        send(res, 200, session());
      } else {
        error(res, 401, "INVALID_VERIFICATION_CODE");
      }
      return;
    }
    if (req.method === "POST" && path === "/v1/auth/login") {
      if (state.login === "device_limit") {
        error(res, 403, "DEVICE_LIMIT_REACHED");
        return;
      }
      if (body?.password === "wrong-password-123") {
        error(res, 401, "INVALID_CREDENTIALS");
        return;
      }
      send(res, 200, session());
      return;
    }
    if (req.method === "POST" && path === "/v1/auth/refresh") {
      if (state.refreshFail) {
        error(res, 401, "INVALID_REFRESH_TOKEN");
        return;
      }
      send(res, 200, session());
      return;
    }
    if (req.method === "POST" && path === "/v1/auth/logout") {
      send(res, 204, null);
      return;
    }
    if (req.method === "GET" && path === "/v1/auth/me") {
      send(res, 200, { user: USER });
      return;
    }
    if (req.method === "PATCH" && path === "/v1/auth/me") {
      if (typeof body?.name === "string") USER.name = body.name;
      if (body?.name === null) USER.name = null;
      if (body?.locale === "ar" || body?.locale === "en") USER.locale = body.locale;
      send(res, 200, { user: USER });
      return;
    }
    if (req.method === "POST" && path === "/v1/auth/password-reset/request") {
      send(res, 202, { status: "accepted" });
      return;
    }
    if (req.method === "POST" && path === "/v1/auth/password-reset/confirm") {
      if (typeof body?.token === "string" && body.token.length >= 43) {
        send(res, 204, null);
      } else {
        error(res, 422, "INVALID_RESET_TOKEN");
      }
      return;
    }
    if (req.method === "POST" && path === "/v1/auth/device-management/verify") {
      if (body?.code === "123456") {
        send(res, 200, {
          accessToken: "mock-scoped-token-000000000000001",
          tokenType: "Bearer",
          expiresIn: 300,
          scope: "device_management",
        });
      } else {
        error(res, 401, "INVALID_VERIFICATION_CODE");
      }
      return;
    }
    if (req.method === "GET" && path === "/v1/devices") {
      send(res, 200, devices());
      return;
    }
    if (req.method === "DELETE" && path.startsWith("/v1/devices/")) {
      send(res, 204, null);
      return;
    }
    if (req.method === "GET" && path === "/v1/courses") {
      const limitRaw = Number(url.searchParams.get("limit") ?? "20");
      const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(Math.floor(limitRaw), 100) : 20;
      const cursor = url.searchParams.get("cursor");
      const start = cursor !== null && cursor.startsWith("page") ? Number.parseInt(cursor.slice(4), 10) : 0;
      const offset = Number.isFinite(start) && start >= 0 ? start : 0;
      const slice = COURSES.slice(offset, offset + limit);
      const end = offset + slice.length;
      const nextCursor = end < COURSES.length ? `page${end}` : null;
      send(res, 200, { items: slice, nextCursor });
      return;
    }
    if (req.method === "GET" && path.startsWith("/v1/courses/")) {
      const id = decodeURIComponent(path.slice("/v1/courses/".length));
      const course = COURSES.find((item) => item.id === id);
      if (!course) {
        error(res, 404, "NOT_FOUND");
      } else {
        send(res, 200, courseDetail(course));
      }
      return;
    }
    if (req.method === "GET" && path === "/v1/entitlements") {
      send(res, 200, { items: ENTITLEMENTS, nextCursor: null });
      return;
    }
    if (req.method === "GET" && path === "/v1/entitlements/history") {
      const cursor = url.searchParams.get("cursor");
      send(res, 200, { items: cursor === "page2" ? [] : HISTORY, nextCursor: null });
      return;
    }
    if (req.method === "GET" && path.endsWith("/subscription-quote")) {
      const courseId = decodeURIComponent(path.split("/")[3] ?? "");
      const plan = courseId === COURSES[1].id ? PLANS.yearly : PLANS.monthly;
      const full = plan.id === PLANS.yearly.id ? 149900 : 49900;
      send(res, 200, {
        action: "renewal",
        planBeforeId: plan.id,
        planAfterId: plan.id,
        planBefore: { id: plan.id, slug: plan.slug, name: plan.name },
        planAfter: { id: plan.id, slug: plan.slug, name: plan.name },
        durationDays: plan.durationDays,
        remainingDays: 12,
        fullPricePiastres: full,
        deductedPiastres: plan.id === PLANS.yearly.id ? 24500 : 0,
        amountDuePiastres: plan.id === PLANS.yearly.id ? 125400 : 49900,
        newExpiry: "2027-01-30T00:00:00.000Z",
      });
      return;
    }
    if (req.method === "GET" && path.startsWith("/v1/entitlements/")) {
      const courseId = decodeURIComponent(path.slice("/v1/entitlements/".length));
      const item = ENTITLEMENTS.find((entry) => entry.courseId === courseId);
      if (!item) {
        error(res, 404, "NOT_FOUND");
      } else {
        send(res, 200, {
          courseId: item.courseId,
          active: true,
          plan: item.plan,
          grantedAt: item.grantedAt,
          expiresAt: item.expiresAt,
          daysRemaining: item.daysRemaining,
        });
      }
      return;
    }
    error(res, 404, "NOT_FOUND");
  });
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`mock-api listening on 127.0.0.1:${PORT}`);
});
