/**
 * Receipt 7: integrated confirmation-code component, narrow layout, accessibility,
 * parser, race and surface evidence.
 *
 * Renders the BUILT admin against the synthetic stub at 127.0.0.1:<port> and records:
 *   - confirmation layout matrix (3 surfaces × 2 locales × 2 themes × 5 widths):
 *     zero overflow, shared centered width, fluid 6-track cells, compact paste pill
 *     with a 48 px hit area, reserved status line, light/dark parity;
 *   - explicit state matrix (idle, reading, filled, verifying, success, invalid code,
 *     clipboard denied, clipboard invalid, rate limited, network/internal failure);
 *   - parser matrix (plain, grouped, Arabic-Indic/Eastern Arabic, partial keyboard
 *     paste, unrelated six digits, extra digits, empty, denied clipboard, autofill);
 *   - race matrix (double click, repeated paste, Enter during verification, slow
 *     response, cancel during step-up verification, action failure after a valid
 *     step-up code);
 *   - surface behaviour (sign-in challenge/session expiry, enrolment incomplete
 *     passwords and unrelated failures, step-up cancel and error truth);
 *   - accessibility (labels, described-by, live roles, focus order/ring, keyboard
 *     operations in RTL/LTR), 200% zoom, forced-colors, reduced motion, motion.
 *
 * Usage: node tools/receipts/usability.mjs [--server-port 4187] [--out <json>] [--shots <dir>]
 */
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

import { launchChromium, sleep } from "./lib/cdp.mjs";

const HERE = fileURLToPath(new URL(".", import.meta.url));
const ROOT = normalize(join(HERE, "..", ".."));
const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const index = args.indexOf(name);
  return index === -1 ? fallback : (args[index + 1] ?? fallback);
};
const PORT = Number(flag("--server-port", "4187"));
const BASE = flag("--base", `http://127.0.0.1:${PORT}`);
const OUT = normalize(flag("--out", join(ROOT, "apps", "admin", "receipts", "usability.json")));
const SHOTS = normalize(flag("--shots", join(ROOT, "apps", "admin", "receipts", "usability")));

const CELLS = [
  { theme: "light", locale: "ar" },
  { theme: "light", locale: "en" },
  { theme: "dark", locale: "ar" },
  { theme: "dark", locale: "en" },
];
const WIDTHS = [320, 360, 390, 768, 1440];
const SHOT_WIDTHS = [320, 390, 1440];
const ENROL_TOKEN = "synthetic-enrolment-token-for-receipts-only-000001";

const COPY = {
  en: {
    pill: "Paste",
    pasteAria: "Paste code",
    helper: "The code changes every 30 seconds.",
    reading: "Reading clipboard…",
    verifying: "Verifying…",
    success: "Verified.",
    invalid: "The confirmation code is invalid or has expired.",
    denied: "Clipboard access is blocked — enter the code manually.",
    clipInvalid: "Clipboard text is not a six-digit code.",
    rate: "Too many attempts. Wait a moment before trying again.",
    network: "Could not verify right now. Your code is kept; try again.",
    enrolNeed: "Enter both passwords first. Your code is kept.",
    challengeExpired: "Your confirmation window expired. Sign in again.",
    enrolHelper: "Six digits from your authenticator app.",
    export: "Export CSV",
    planError: "This plan change is not allowed while the current subscription is active.",
    passwordBreached: "This password appears in a public breach and cannot be used. Please choose a different one.",
  },
  ar: {
    pill: "لصق",
    pasteAria: "لصق الرمز",
    helper: "الرمز يتغيّر كل ثلاثين ثانية.",
    reading: "جارٍ قراءة الحافظة…",
    verifying: "جارٍ التحقق…",
    success: "تم التحقق.",
    invalid: "رمز التأكيد غير صالح أو منتهي الصلاحية.",
    denied: "الوصول إلى الحافظة محظور — أدخل الرمز يدوياً.",
    clipInvalid: "نص الحافظة ليس رمزاً من ستة أرقام.",
    rate: "محاولات كثيرة. انتظر قليلاً قبل المحاولة مرة أخرى.",
    network: "تعذّر التحقق الآن. تم الاحتفاظ برمزك؛ حاول مرة أخرى.",
    enrolNeed: "أدخل كلمتي المرور أولاً. تم الاحتفاظ بالرمز.",
    challengeExpired: "انتهت مهلة التأكيد. سجّل الدخول مرة أخرى.",
    enrolHelper: "ستة أرقام من تطبيق المصادقة.",
    export: "تصدير CSV",
    planError: "لا يمكن تغيير الخطة أثناء وجود اشتراك نشط بهذه الصورة.",
    passwordBreached: "كلمة المرور هذه ظهرت في اختراق عام ولا يمكن استخدامها. يرجى اختيار كلمة مرور أخرى.",
  },
};

const NET_PATCH = `(() => {
  if (window.__netInstalled) return true;
  window.__netInstalled = true;
  window.__net = [];
  window.__delays = [];
  window.__shakeSeen = false;
  const original = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const url = typeof input === "string" ? input : input.url;
    const method = (init && init.method) || "GET";
    const headers = {};
    if (init && init.headers) {
      if (init.headers instanceof Headers) {
        for (const [k, v] of init.headers.entries()) headers[k.toLowerCase()] = v;
      } else if (Array.isArray(init.headers)) {
        for (const pair of init.headers) headers[String(pair[0]).toLowerCase()] = pair[1];
      } else {
        for (const k of Object.keys(init.headers)) headers[k.toLowerCase()] = init.headers[k];
      }
    }
    window.__net.push({ url, method, body: init && init.body ? String(init.body) : null, headers, at: Date.now() });
    for (const d of window.__delays) {
      if (url.includes(d.match) && (d.method === undefined || method === d.method)) {
        await new Promise((resolve) => setTimeout(resolve, d.ms));
        break;
      }
    }
    return original(input, init);
  };
  return true;
})()`;

const OBSERVE_SHAKE = `(() => {
  const group = document.querySelector(".otp");
  if (!group) return false;
  window.__shakeSeen = false;
  if (window.__shakeObserver) window.__shakeObserver.disconnect();
  window.__shakeObserver = new MutationObserver(() => {
    if (group.classList.contains("otp--shake")) window.__shakeSeen = true;
  });
  window.__shakeObserver.observe(group, { attributes: true, attributeFilter: ["class"] });
  return true;
})()`;

const STATE_PROBE = `(() => {
  const round = (n) => Math.round(n * 10) / 10;
  const field = document.querySelector(".otp-field");
  if (!field) return { missing: true, url: location.pathname };
  const st = field.querySelector(".otp-field__status");
  const pill = field.querySelector(".otp-paste");
  const face = field.querySelector(".otp-paste__face");
  const pillLabel = field.querySelector(".otp-paste__label");
  const path = face ? face.querySelector("svg path") : null;
  const spinner = face ? face.querySelector(".otp-paste__spinner") : null;
  const cells = [...field.querySelectorAll(".otp__cell")];
  const primary =
    document.querySelector(".modal__footer button[type=submit]") ||
    document.querySelector("form button[type=submit]");
  const active = document.activeElement;
  return {
    phase: field.dataset.phase,
    status: st ? st.innerText.trim() : null,
    statusRole: st && st.querySelector("[role]") ? st.querySelector("[role]").getAttribute("role") : null,
    statusAriaLive: st && st.querySelector("[role]") ? st.querySelector("[role]").getAttribute("aria-live") : null,
    statusColor: st ? getComputedStyle(st.querySelector("p") || st).color : null,
    statusH: st ? round(st.getBoundingClientRect().height) : null,
    statusScrollH: st ? st.scrollHeight : null,
    cells: cells.map((c) => c.value).join(""),
    cellDisabled: cells.length > 0 && cells.every((c) => c.disabled),
    cellAriaInvalid: cells[0] ? cells[0].getAttribute("aria-invalid") : null,
    cellBorder: cells[0] ? getComputedStyle(cells[0]).borderColor : null,
    pillDisabled: pill ? pill.disabled : null,
    pillBusy: pill ? pill.getAttribute("aria-busy") : null,
    pillLabel: pillLabel ? pillLabel.innerText.trim() : null,
    pillText: pill ? pill.innerText.trim() : null,
    pillAriaLabel: pill ? pill.getAttribute("aria-label") : null,
    pillColor: face ? getComputedStyle(face).color : null,
    pillBorder: face ? getComputedStyle(face).borderColor : null,
    pillIcon: spinner ? "spinner" : (path ? path.getAttribute("d") : null),
    otpClasses: field.querySelector(".otp") ? field.querySelector(".otp").className : "",
    fieldPhase: field.dataset.phase,
    hasShake: field.querySelector(".otp") ? field.querySelector(".otp").classList.contains("otp--shake") : false,
    shakeSeen: Boolean(window.__shakeSeen),
    primaryDisabled: primary ? primary.disabled : null,
    primaryLoading: primary ? primary.classList.contains("btn--loading") : null,
    primaryAriaBusy: primary ? primary.getAttribute("aria-busy") : null,
    activeTag: active ? active.tagName.toLowerCase() : null,
    activeClass: active && typeof active.className === "string" ? active.className : "",
    activeIsFirstCell: active === cells[0],
    activeName: active && active.getAttribute ? active.getAttribute("name") : null,
    alertCount: field.querySelectorAll("[role=alert]").length,
    liveCount: field.querySelectorAll("[role=status]").length,
    netCount: window.__net ? window.__net.length : 0,
    confirmCount: window.__net ? window.__net.filter((n) => n.url.includes("/admin/auth/confirm")).length : 0,
    stepUpCount: window.__net ? window.__net.filter((n) => n.url.includes("/admin/auth/step-up")).length : 0,
    completeCount: window.__net ? window.__net.filter((n) => n.url.includes("/admin/enrolment/complete")).length : 0,
    url: location.pathname,
  };
})()`;

const LAYOUT_PROBE = `(() => {
  const round = (n) => Math.round(n * 10) / 10;
  const doc = document.documentElement;
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.display !== "none" && s.visibility !== "hidden" && Number(s.opacity) > 0;
  };
  const field = document.querySelector(".otp-field");
  if (!field) return { missing: true };
  const head = field.querySelector(".otp-field__head");
  const label = field.querySelector(".otp-field__label");
  const pill = field.querySelector(".otp-paste");
  const face = field.querySelector(".otp-paste__face");
  const pillLabel = field.querySelector(".otp-paste__label");
  const otp = field.querySelector(".otp");
  const status = field.querySelector(".otp-field__status");
  const cells = [...field.querySelectorAll(".otp__cell")];
  const card = field.closest(".signin-card, .modal");
  const cardBody = field.closest(".modal__body, .signin__form");
  const primary =
    document.querySelector(".modal__footer button[type=submit]") ||
    document.querySelector("form button[type=submit]");
  const range = document.createRange();
  if (pillLabel) range.selectNodeContents(pillLabel);
  const pillLabelRects = pillLabel ? [...range.getClientRects()].map((r) => ({ x: round(r.x), y: round(r.y), w: round(r.width), h: round(r.height) })) : [];
  const rowRect = (el) => { const r = el.getBoundingClientRect(); return { x: round(r.x), y: round(r.y), w: round(r.width), h: round(r.height), right: round(r.right) }; };
  const f = rowRect(field);
  const h = rowRect(head);
  const o = rowRect(otp);
  const s = rowRect(status);
  const p = rowRect(pill);
  const fa = rowRect(face);
  const l = rowRect(label);
  const cr = card ? card.getBoundingClientRect() : null;
  const br = cardBody ? cardBody.getBoundingClientRect() : null;
  const style = getComputedStyle(field);
  const headStyle = getComputedStyle(head);
  const faceStyle = getComputedStyle(face);
  const tokenProbe = document.createElement("span");
  tokenProbe.style.cssText = "position:absolute;visibility:hidden;color:var(--c-border-control)";
  document.body.appendChild(tokenProbe);
  const borderControl = getComputedStyle(tokenProbe).color;
  tokenProbe.style.color = "var(--c-primary)";
  const primaryColor = getComputedStyle(tokenProbe).color;
  tokenProbe.style.color = "var(--c-surface-raised)";
  const surfaceRaised = getComputedStyle(tokenProbe).color;
  tokenProbe.remove();
  const firstCellStyle = cells[0] ? getComputedStyle(cells[0]) : null;
  const docDir = doc.dir;
  const offenders = [];
  for (const el of document.querySelectorAll("body *")) {
    if (el.closest(".skip-link")) continue;
    if (!visible(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.right > doc.clientWidth + 1 || r.left < -1) {
      offenders.push({ tag: el.tagName.toLowerCase(), cls: (typeof el.className === "string" ? el.className : "").split(/\\s+/).filter(Boolean).slice(0, 2).join("."), x: round(r.x), right: round(r.right) });
    }
  }
  const targetSelector = 'a[href], button, input, select, textarea, [role="button"], [role="tab"], [tabindex]:not([tabindex="-1"])';
  const smallTargets = [];
  const cellWidths = [];
  for (const el of document.querySelectorAll(targetSelector)) {
    if (!visible(el)) continue;
    if (el.closest(".otp-field")) continue;
    const r = el.getBoundingClientRect();
    const cls = (typeof el.className === "string" ? el.className : "").split(/\\s+/).filter(Boolean).slice(0, 2).join(".");
    if (r.width < 44 || r.height < 44) {
      const shell = el.closest(".search, .field, label");
      const shellRect = shell ? shell.getBoundingClientRect() : null;
      const effective = shellRect && shellRect.width >= 44 && shellRect.height >= 44;
      if (!effective) smallTargets.push({ tag: el.tagName.toLowerCase(), cls, w: round(r.width), h: round(r.height), text: (el.innerText || el.getAttribute("aria-label") || "").trim().slice(0, 24) });
    }
  }
  for (const cell of cells) {
    const r = cell.getBoundingClientRect();
    cellWidths.push({ x: round(r.x), y: round(r.y), w: round(r.width), h: round(r.height), right: round(r.right) });
  }
  const firstEmpty = cells.find((c) => c.value === "");
  return {
    dir: docDir,
    overflow: Math.max(doc.scrollWidth, document.body.scrollWidth) - doc.clientWidth,
    cw: doc.clientWidth,
    offenders: offenders.slice(0, 6),
    offenderCount: offenders.length,
    field: f, head: h, otp: o, status: s, pill: p, face: fa, label: l,
    card: cr ? { x: round(cr.x), w: round(cr.width), h: round(cr.height) } : null,
    bodyCenter: br ? round(br.x + br.width / 2) : null,
    fieldCenter: round(f.x + f.w / 2),
    fieldMax: style.maxInlineSize,
    headerGrid: { columns: headStyle.gridTemplateColumns, gap: headStyle.columnGap },
    cells: cellWidths,
    pillFace: {
      bg: faceStyle.backgroundColor,
      boxShadow: faceStyle.boxShadow,
      radius: faceStyle.borderRadius,
      weight: faceStyle.fontWeight,
      whiteSpace: faceStyle.whiteSpace,
      color: faceStyle.color,
      border: faceStyle.borderColor,
      fontSize: faceStyle.fontSize,
    },
    expectedTokens: { borderControl, primaryColor, surfaceRaised },
    cellStyle: firstCellStyle
      ? {
          bg: firstCellStyle.backgroundColor,
          radius: firstCellStyle.borderRadius,
          border: firstCellStyle.borderColor,
          direction: firstCellStyle.direction,
          textAlign: firstCellStyle.textAlign,
          fontVariant: firstCellStyle.fontVariantNumeric,
        }
      : null,
    pillLabelRects,
    pillLabelLines: [...new Set(pillLabelRects.map((r) => r.y))].length,
    pillText: pillLabel ? pillLabel.innerText.trim() : null,
    pillAriaLabel: pill ? pill.getAttribute("aria-label") : null,
    labelDirPlacement: docDir === "rtl" ? (l.x >= p.x + p.w - 0.5) : (l.x + l.w <= p.x + 0.5),
    primary: primary ? rowRect(primary) : null,
    smallTargets,
    smallTargetCount: smallTargets.length,
    cellsBelow44Width: cellWidths.filter((c) => c.w < 43.5).length,
    statusH: s.h,
    statusScrollH: status.scrollHeight,
    focused: document.activeElement ? document.activeElement.className : null,
  };
})()`;

const browser = await launchChromium({ port: 9482 });

async function setInput(page, selector, value) {
  return page.evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return false;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    setter.call(el, ${JSON.stringify(value)});
    el.dispatchEvent(new Event("input", { bubbles: true }));
    return true;
  })()`);
}

async function realClick(page, selector, index = 0) {
  const box = await page.evaluate(`(() => {
    const el = document.querySelectorAll(${JSON.stringify(selector)})[${index}];
    if (!el) return null;
    el.scrollIntoView({ block: "center", inline: "center" });
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  })()`);
  if (box === null) return false;
  await page.send("Input.dispatchMouseEvent", { type: "mousePressed", x: box.x, y: box.y, button: "left", clickCount: 1 });
  await page.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: box.x, y: box.y, button: "left", clickCount: 1 });
  return true;
}

async function clickByText(page, needle) {
  return page.evaluate(`(() => {
    const button = [...document.querySelectorAll("button")].find((b) => (b.innerText || b.textContent || "").trim().includes(${JSON.stringify(needle)}));
    if (!button) return false;
    button.click();
    return true;
  })()`);
}

async function setClipboard(page, text) {
  return page.evaluate(`(async () => {
    try { await navigator.clipboard.writeText(${JSON.stringify(text)}); return true; } catch { return false; }
  })()`);
}

async function denyClipboard(page) {
  return page.evaluate(`(() => {
    const clipboard = navigator.clipboard;
    if (!clipboard) return false;
    window.__origReadText = clipboard.readText.bind(clipboard);
    Object.defineProperty(clipboard, "readText", {
      configurable: true,
      value: () => Promise.reject(new DOMException("Clipboard access denied", "NotAllowedError")),
    });
    return true;
  })()`);
}

async function slowClipboard(page, text, ms) {
  return page.evaluate(`(() => {
    const clipboard = navigator.clipboard;
    if (!clipboard) return false;
    Object.defineProperty(clipboard, "readText", {
      configurable: true,
      value: () => new Promise((resolve) => setTimeout(() => resolve(${JSON.stringify(text)}), ${ms})),
    });
    return true;
  })()`);
}

async function restoreClipboard(page) {
  return page.evaluate(`(() => {
    try { delete navigator.clipboard.readText; } catch { return false; }
    return true;
  })()`);
}

async function installNet(page) {
  await page.evaluate(NET_PATCH);
}

async function waitFor(page, expr, timeoutMs = 8000, intervalMs = 80) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await page.evaluate(`(() => { try { return Boolean(${expr}); } catch { return false; } })()`)) return true;
    await sleep(intervalMs);
  }
  return false;
}

async function waitPhase(page, phase, timeoutMs = 6000) {
  return waitFor(page, `document.querySelector('.otp-field')?.dataset.phase === ${JSON.stringify(phase)}`, timeoutMs, 10);
}

async function waitIncludes(page, selector, expected, timeoutMs = 6000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const text = await page.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); return el ? (el.textContent || "").replace(/\\s+/g, " ").trim() : ""; })()`);
    if (text.includes(expected)) return true;
    await sleep(60);
  }
  return false;
}

async function pressKey(page, key) {
  const vk = { Tab: 9, Enter: 13, Backspace: 8, Delete: 46, ArrowLeft: 37, ArrowRight: 39, Home: 36, End: 35 }[key] ?? (key.length === 1 ? key.toUpperCase().charCodeAt(0) : 0);
  await page.send("Input.dispatchKeyEvent", { type: "keyDown", key, code: key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, ...(key.length === 1 ? { text: key } : {}) });
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", key, code: key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
  await sleep(25);
}

async function typeCellDigits(page, digits, startIndex = 0) {
  await page.evaluate(`document.querySelectorAll(".otp__cell")[${startIndex}].focus()`);
  for (const digit of digits) {
    await pressKey(page, digit);
  }
}

async function pasteEvent(page, selector, text) {
  return page.evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return false;
    const data = new DataTransfer();
    data.setData("text/plain", ${JSON.stringify(text)});
    el.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: data }));
    return true;
  })()`);
}

async function inputEvent(page, selector, text) {
  return page.evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return false;
    el.focus();
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    setter.call(el, ${JSON.stringify(text)});
    el.dispatchEvent(new Event("input", { bubbles: true }));
    return true;
  })()`);
}

let nonce = 0;
async function loadSignIn(page, locale, theme, width = 1440, height = 900, email = "owner.one@synth.invalid") {
  nonce += 1;
  await page.setViewport(width, height, { mobile: width < 768 && width !== 720 });
  await page.setMedia([{ name: "prefers-color-scheme", value: theme }]);
  await page.load(`${BASE}/signin?r=${nonce}`, { theme, locale });
  await page.waitFor('document.querySelector(\'input[name="email"]\') !== null');
  await installNet(page);
  await setInput(page, 'input[name="email"]', email);
  await setInput(page, 'input[name="password"]', "synthetic-password-123");
  await realClick(page, 'form button[type="submit"]');
  const ready = await waitFor(page, 'document.querySelectorAll(".otp__cell").length === 6', 8000);
  await sleep(120);
  return ready;
}

async function loadStepUp(page, locale, theme, width = 1440, height = 900) {
  nonce += 1;
  await page.setViewport(width, height, { mobile: width < 768 && width !== 720 });
  await page.setMedia([{ name: "prefers-color-scheme", value: theme }]);
  await page.load(`${BASE}/reports?r=${nonce}`, { theme, locale });
  await page.waitFor('document.querySelector(".page__header") !== null');
  await sleep(220);
  await installNet(page);
  await clickByText(page, COPY[locale].export);
  const ready = await waitFor(page, 'document.querySelector(".modal .otp__cell") !== null', 8000);
  await sleep(150);
  return ready;
}

async function loadEnrol(page, locale, theme, width = 1440, height = 900) {
  nonce += 1;
  await page.setViewport(width, height, { mobile: width < 768 && width !== 720 });
  await page.setMedia([{ name: "prefers-color-scheme", value: theme }]);
  await page.load(`${BASE}/enrol?r=${nonce}#${ENROL_TOKEN}`, { theme, locale });
  const ready = await waitFor(page, 'document.querySelectorAll(".otp__cell").length === 6', 10000);
  await sleep(150);
  await installNet(page);
  return ready;
}

async function measureLayout(page) {
  return page.evaluate(LAYOUT_PROBE);
}

function layoutProblems(where, record, copy) {
  const problems = [];
  if (record.missing) return [`${where}: OTP field missing`];
  if (record.overflow > 0) problems.push(`${where}: horizontal overflow ${record.overflow}px`);
  if (record.offenderCount > 0) problems.push(`${where}: ${record.offenderCount} element(s) cross viewport ${JSON.stringify(record.offenders.slice(0, 2))}`);
  const widths = [record.field.w, record.head.w, record.otp.w, record.status.w];
  if (Math.max(...widths) - Math.min(...widths) > 0.6) problems.push(`${where}: field/header/otp/status widths differ ${JSON.stringify(widths)}`);
  if (record.field.w > 328.5) problems.push(`${where}: OTP unit ${record.field.w}px > 328px`);
  if (record.bodyCenter !== null && Math.abs(record.fieldCenter - record.bodyCenter) > 0.75) {
    problems.push(`${where}: OTP unit center ${record.fieldCenter} vs container center ${record.bodyCenter}`);
  }
  if (record.cells.length !== 6) problems.push(`${where}: ${record.cells.length} cells`);
  const widthsC = record.cells.map((c) => c.w);
  if (Math.max(...widthsC) - Math.min(...widthsC) > 0.15) problems.push(`${where}: cell widths not equal ${JSON.stringify(widthsC)}`);
  if (Math.max(...widthsC) > 48.05) problems.push(`${where}: cell width ${Math.max(...widthsC)} > 48`);
  if (record.cells.some((c) => c.h < 43.5)) problems.push(`${where}: cell height below 44`);
  if (record.cells[5].right > record.field.right + 0.6) problems.push(`${where}: cells cross field right`);
  if (record.pill.h < 44) problems.push(`${where}: pill touch height ${record.pill.h} < 44`);
  if (record.pill.w < 44) problems.push(`${where}: pill touch width ${record.pill.w} < 44`);
  if (record.face.h >= 44) problems.push(`${where}: visual pill face height ${record.face.h} is not compact`);
  if (record.pillFace.bg !== record.expectedTokens.surfaceRaised) problems.push(`${where}: pill face bg ${record.pillFace.bg} expected ${record.expectedTokens.surfaceRaised}`);
  if (record.pillFace.border !== record.expectedTokens.borderControl) problems.push(`${where}: pill face border ${record.pillFace.border} expected ${record.expectedTokens.borderControl}`);
  if (record.pillFace.color !== record.expectedTokens.primaryColor) problems.push(`${where}: pill face color ${record.pillFace.color} expected ${record.expectedTokens.primaryColor}`);
  if (record.pillFace.boxShadow !== "none") problems.push(`${where}: pill face has shadow ${record.pillFace.boxShadow}`);
  if (Number(record.pillFace.weight) < 600) problems.push(`${where}: pill weight ${record.pillFace.weight}`);
  if (record.pillFace.whiteSpace !== "nowrap") problems.push(`${where}: pill face white-space ${record.pillFace.whiteSpace}`);
  if (Number.parseFloat(record.pillFace.radius) < 999) problems.push(`${where}: pill radius ${record.pillFace.radius}`);
  if (record.pillLabelLines !== 1) problems.push(`${where}: pill label lines ${record.pillLabelLines}`);
  if (record.pillText !== copy.pill) problems.push(`${where}: pill text ${JSON.stringify(record.pillText)} expected ${JSON.stringify(copy.pill)}`);
  if (record.pillAriaLabel !== copy.pasteAria) problems.push(`${where}: pill aria-label ${JSON.stringify(record.pillAriaLabel)} expected ${JSON.stringify(copy.pasteAria)}`);
  if (!record.labelDirPlacement) problems.push(`${where}: label/pill are not mirrored start/end`);
  if (record.headerGrid.columns.trim().split(/\s+/).length !== 2) problems.push(`${where}: header grid columns ${record.headerGrid.columns}`);
  if (record.headerGrid.gap !== "8px") problems.push(`${where}: header gap ${record.headerGrid.gap} expected 8px`);
  if (record.cellStyle === null) problems.push(`${where}: cell style missing`);
  else {
    if (record.cellStyle.bg !== record.expectedTokens.surfaceRaised) problems.push(`${where}: cell bg ${record.cellStyle.bg}`);
    if (record.cellStyle.radius !== "10px") problems.push(`${where}: cell radius ${record.cellStyle.radius}`);
    if (record.cellStyle.border !== record.expectedTokens.borderControl) problems.push(`${where}: cell border ${record.cellStyle.border}`);
    if (record.cellStyle.direction !== "ltr") problems.push(`${where}: cell direction ${record.cellStyle.direction}`);
    if (record.cellStyle.textAlign !== "center") problems.push(`${where}: cell text-align ${record.cellStyle.textAlign}`);
    if (!record.cellStyle.fontVariant.includes("tabular-nums")) problems.push(`${where}: cell font-variant ${record.cellStyle.fontVariant}`);
  }
  if (record.statusH < record.statusScrollH - 1) problems.push(`${where}: status content ${record.statusScrollH} exceeds reserved ${record.statusH}`);
  if (record.statusH < 40) problems.push(`${where}: status line not reserved (${record.statusH})`);
  if (record.primary === null) problems.push(`${where}: primary action missing`);
  else if (record.primary.h < 44) problems.push(`${where}: primary action height ${record.primary.h} < 44`);
  return problems;
}

const problems = [];
const notes = [];
const shots = [];
let layout = [];
let parity = [];
let stateResults = [];
let reserve = [];
let parserCases = [];
let parserKb = [];
let races = [];
let surfaceResults = [];
let a11y = [];
let focusRings = [];
let keyboard = [];
let zoom = [];
let forcedColors = [];
let motion = [];
let privacy = [];
let buttonSweep = [];
let topbar = [];

try {
  const page = await browser.newPage();
  try {
    await page.send("Emulation.setFocusEmulationEnabled", { enabled: true });
  } catch {
    /* best effort */
  }
  try {
    await page.send("Browser.grantPermissions", {
      origin: BASE,
      permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"],
    });
  } catch {
    notes.push("clipboard permission grant failed; clipboard flows may be refused");
  }

  // ------------------------------------------------------- 1. Layout matrix
  layout = [];
  const parityInputs = new Map();
  const surfaces = [
    { name: "/signin", load: (cell, width) => loadSignIn(page, cell.locale, cell.theme, width, width < 768 ? 844 : 900) },
    { name: "/step-up", load: (cell, width) => loadStepUp(page, cell.locale, cell.theme, width, width < 768 ? 844 : 900) },
    { name: "/enrol", load: (cell, width) => loadEnrol(page, cell.locale, cell.theme, width, width < 768 ? 844 : 900).then((ok) => ok && fillEnrolValid(page)) },
  ];
  for (const cell of CELLS) {
    const copy = COPY[cell.locale];
    for (const width of WIDTHS) {
      for (const surface of surfaces) {
        const ok = await surface.load(cell, width);
        if (!ok) {
          problems.push(`${surface.name} ${cell.locale}/${cell.theme}@${width}: surface did not render`);
          continue;
        }
        const layoutRecord = await measureLayout(page);
        const where = `${surface.name} ${cell.locale}/${cell.theme}@${width}`;
        layout.push({ surface: surface.name, locale: cell.locale, theme: cell.theme, width, ...layoutRecord });
        for (const p of layoutProblems(where, layoutRecord, copy)) problems.push(p);
        if (layoutRecord.smallTargetCount > 0) {
          const nonCells = layoutRecord.smallTargets.filter((t) => !t.cls.includes("otp__cell"));
          if (nonCells.length > 0) problems.push(`${where}: ${nonCells.length} non-cell target(s) below 44px ${JSON.stringify(nonCells.slice(0, 3))}`);
          else notes.push(`${where}: ${layoutRecord.cellsBelow44Width} OTP cell box(es) below 44px wide inside the ${layoutRecord.otp.w}x${layoutRecord.otp.h} group shell (height 48px, WCAG 2.5.8 min 24px; fluid six-track layout)`.replace("${layoutRecord.otp.w}", String(layoutRecord.otp.w)).replace("${layoutRecord.otp.h}", String(layoutRecord.otp.h)));
        }
        const wantLayoutShot =
          width === 390 &&
          ((cell.theme === "light" && cell.locale === "en") ||
            (cell.theme === "light" && cell.locale === "ar" && surface.name === "/signin") ||
            (cell.theme === "dark" && cell.locale === "en" && surface.name === "/signin"));
        if (wantLayoutShot) {
          const file = `layout-${surface.name.slice(1)}-${cell.locale}-${cell.theme}-${width}.png`;
          await writeFile(join(SHOTS, file), await page.screenshot());
          shots.push(`usability/${file}`);
        }
        const key = `${surface.name}|${cell.locale}|${width}`;
        const entry = parityInputs.get(key) ?? {};
        entry[cell.theme] = {
          field: layoutRecord.field,
          cells: layoutRecord.cells,
          pill: layoutRecord.pill,
          face: layoutRecord.face,
          statusH: layoutRecord.statusH,
          text: [layoutRecord.pillText, layoutRecord.pillAriaLabel, layoutRecord.pillLabelLines],
        };
        parityInputs.set(key, entry);
      }
    }
  }

  parity = [];
  for (const [key, pair] of parityInputs.entries()) {
    if (!pair.light || !pair.dark) continue;
    const [surface, locale, width] = key.split("|");
    const deltas = [];
    const box = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.w - b.w), Math.abs(a.y - b.y), Math.abs(a.h - b.h));
    deltas.push(box(pair.light.field, pair.dark.field));
    deltas.push(box(pair.light.pill, pair.dark.pill));
    deltas.push(box(pair.light.face, pair.dark.face));
    for (let i = 0; i < 6; i += 1) deltas.push(box(pair.light.cells[i], pair.dark.cells[i]));
    const maxDelta = Math.round(Math.max(...deltas) * 100) / 100;
    const textEqual = JSON.stringify(pair.light.text) === JSON.stringify(pair.dark.text);
    parity.push({ surface, locale, width: Number(width), maxDeltaPx: maxDelta, textEqual });
    if (maxDelta > 0.5) problems.push(`parity ${key}: ${maxDelta}px`);
    if (!textEqual) problems.push(`parity ${key}: text differs`);
  }

  // -------------------------------------- 1b. General button nowrap and topbar breakpoint
  const BUTTON_PROBE = `(() => {
    const round = (n) => Math.round(n * 10) / 10;
    const doc = document.documentElement;
    const cw = doc.clientWidth;
    const visible = (el) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      if (r.width <= 0 || r.height <= 0 || s.display === "none" || s.visibility === "hidden" || Number(s.opacity) <= 0) return false;
      return typeof el.checkVisibility === "function" ? el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) : true;
    };
    const buttons = [...document.querySelectorAll("button.btn")].filter(visible);
    const measured = buttons.map((btn) => {
      const label = btn.querySelector(".btn__label");
      const br = btn.getBoundingClientRect();
      let lines = 0;
      let rects = [];
      if (label) {
        const range = document.createRange();
        range.selectNodeContents(label);
        rects = [...range.getClientRects()].map((r) => ({ x: round(r.x), y: round(r.y), w: round(r.width), h: round(r.height) }));
        lines = [...new Set(rects.map((r) => r.y))].length;
      }
      const parent = btn.parentElement;
      const pr = parent ? parent.getBoundingClientRect() : null;
      return {
        text: (btn.innerText || "").trim().slice(0, 40),
        lines,
        w: round(br.width),
        h: round(br.height),
        left: round(br.left),
        right: round(br.right),
        whiteSpace: getComputedStyle(btn).whiteSpace,
        labelOverflow: rects.some((r) => r.x < br.left - 0.5 || r.x + r.w > br.right + 0.5),
        parentOverflow: pr ? (br.right > pr.right + 0.5 || br.left < pr.left - 0.5) : false,
        inViewport: br.left >= -0.5 && br.right <= cw + 0.5,
      };
    });
    const offenders = [];
    for (const el of document.querySelectorAll("body *")) {
      if (el.closest(".skip-link")) continue;
      if (!visible(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.right > cw + 1 || r.left < -1) offenders.push(el.tagName.toLowerCase() + "." + String(el.className || "").split(/\\s+/).slice(0, 2).join("."));
    }
    return {
      path: location.pathname,
      overflow: Math.max(doc.scrollWidth, document.body.scrollWidth) - cw,
      offenderCount: offenders.length,
      offenders: offenders.slice(0, 4),
      buttonCount: measured.length,
      bad: measured.filter((b) => b.lines !== 1 || b.labelOverflow || b.parentOverflow || !b.inViewport || b.h < 44 || b.whiteSpace !== "nowrap"),
    };
  })()`;
  buttonSweep = [];
  for (const cell of CELLS) {
    for (const width of [320, 360, 390]) {
      for (const route of ["/", "/students", "/payments", "/courses", "/plans", "/reports", "/settings"]) {
        nonce += 1;
        await page.setViewport(width, width < 768 ? 844 : 900);
        await page.setMedia([{ name: "prefers-color-scheme", value: cell.theme }]);
        await page.load(`${BASE}${route}?r=${nonce}`, { theme: cell.theme, locale: cell.locale });
        await page.waitFor('document.querySelector(".shell") !== null');
        await sleep(220);
        const measured = await page.evaluate(BUTTON_PROBE);
        const record = { route, locale: cell.locale, theme: cell.theme, width, ...measured };
        buttonSweep.push(record);
        const where = `buttons ${route} ${cell.locale}/${cell.theme}@${width}`;
        if (record.overflow > 0) problems.push(`${where}: overflow ${record.overflow}px`);
        if (record.offenderCount > 0) problems.push(`${where}: ${record.offenderCount} offender(s) ${JSON.stringify(record.offenders)}`);
        if (record.bad.length > 0) problems.push(`${where}: ${record.bad.length} button(s) failed ${JSON.stringify(record.bad.slice(0, 2))}`);
      }
    }
  }
  const TOPBAR_PROBE = `(() => {
    const round = (n) => Math.round(n * 10) / 10;
    const doc = document.documentElement;
    const bar = document.querySelector(".topbar");
    const brand = document.querySelector(".topbar__brand");
    const br = bar ? bar.getBoundingClientRect() : null;
    const aside = document.querySelector(".shell__aside");
    const asideVisible = aside ? visibleCheck(aside) : false;
    function visibleCheck(el) {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(el).display !== "none";
    }
    return {
      path: location.pathname,
      overflow: Math.max(doc.scrollWidth, document.body.scrollWidth) - doc.clientWidth,
      barW: br ? round(br.width) : null,
      barScrollW: bar ? bar.scrollWidth : null,
      brandDisplay: brand ? getComputedStyle(brand).display : null,
      sidebarVisible: asideVisible,
    };
  })()`;
  topbar = [];
  for (const locale of ["ar", "en"]) {
    for (const width of [320, 360, 383, 384, 390, 768, 1024, 1440]) {
      nonce += 1;
      await page.setViewport(width, width < 768 ? 844 : 900);
      await page.setMedia([{ name: "prefers-color-scheme", value: "light" }]);
      await page.load(`${BASE}/reports?r=${nonce}`, { theme: "light", locale });
      await page.waitFor('document.querySelector(".shell") !== null');
      await sleep(200);
      const measured = await page.evaluate(TOPBAR_PROBE);
      const record = { locale, width, ...measured };
      topbar.push(record);
      const where = `topbar ${locale}@${width}`;
      const brandVisible = measured.brandDisplay !== "none";
      if (width <= 383) {
        if (brandVisible) problems.push(`${where}: wordmark shown at ${width}px`);
      } else if (width <= 1023) {
        if (!brandVisible) problems.push(`${where}: wordmark hidden at ${width}px`);
      } else {
        if (brandVisible) problems.push(`${where}: topbar wordmark shown at desktop ${width}px (sidebar carries the brand)`);
        if (!measured.sidebarVisible) problems.push(`${where}: sidebar brand missing at desktop ${width}px`);
      }
      if (measured.overflow > 0) problems.push(`${where}: overflow ${measured.overflow}px`);
      if (measured.barScrollW > measured.barW + 1) problems.push(`${where}: topbar scrollWidth ${measured.barScrollW} > ${measured.barW}`);
    }
  }

  // ------------------------------------------------ 2. State matrix (all cells)
  stateResults = [];
  const stateDefs = [
    { name: "idle", prepare: async () => {}, trigger: async () => {} },
    {
      name: "filled",
      prepare: async () => {},
      trigger: async (locale) => {
        await typeCellDigits(page, locale === "ar" ? "١٢٣٤٥٦" : "123456", 0);
      },
    },
    {
      name: "reading",
      prepare: async () => { await slowClipboard(page, "135790", 500); },
      trigger: async () => { await realClick(page, ".otp-paste"); await waitPhase(page, "reading", 1500); },
    },
    {
      name: "verifying",
      prepare: async () => {
        await page.evaluate(`window.__delays.push({ match: "/admin/auth/confirm", method: "POST", ms: 700 })`);
      },
      trigger: async () => {
        await setClipboard(page, "135790");
        await realClick(page, ".otp-paste");
        await waitPhase(page, "verifying", 2000);
      },
    },
    {
      name: "success",
      prepare: async () => {},
      trigger: async () => {
        await setClipboard(page, "135790");
        await realClick(page, ".otp-paste");
        await waitPhase(page, "success", 3000);
      },
    },
    {
      name: "invalid_code",
      prepare: async () => { await page.evaluate(OBSERVE_SHAKE); },
      trigger: async () => {
        await setClipboard(page, "000000");
        await realClick(page, ".otp-paste");
        await waitPhase(page, "invalid_code", 3000);
      },
    },
    {
      name: "clipboard_denied",
      prepare: async () => {
        await typeCellDigits(page, "12", 0);
        await denyClipboard(page);
      },
      trigger: async () => { await realClick(page, ".otp-paste"); await waitPhase(page, "clipboard_denied", 2000); },
    },
    {
      name: "clipboard_invalid",
      prepare: async () => {
        await typeCellDigits(page, "12", 0);
        await setClipboard(page, "abc 135790");
      },
      trigger: async () => { await realClick(page, ".otp-paste"); await waitPhase(page, "clipboard_invalid", 2000); },
    },
    {
      name: "rate_limited",
      prepare: async () => {},
      trigger: async () => {
        await setClipboard(page, "111111");
        await realClick(page, ".otp-paste");
        await waitPhase(page, "rate_limited", 3000);
      },
    },
    {
      name: "network",
      prepare: async () => { await page.evaluate(OBSERVE_SHAKE); },
      trigger: async () => {
        await setClipboard(page, "222222");
        await realClick(page, ".otp-paste");
        await waitPhase(page, "network", 3000);
      },
    },
  ];
  const expectedStatus = {
    idle: (c) => c.helper,
    filled: (c) => c.helper,
    reading: (c) => c.reading,
    verifying: (c) => c.verifying,
    success: (c) => c.success,
    invalid_code: (c) => c.invalid,
    clipboard_denied: (c) => c.denied,
    clipboard_invalid: (c) => c.clipInvalid,
    rate_limited: (c) => c.rate,
    network: (c) => c.network,
  };
  const TONE_COLORS = {
    light: { danger: "rgb(153, 43, 43)", warning: "rgb(122, 82, 0)", success: "rgb(27, 107, 69)", muted: "rgb(91, 97, 87)" },
    dark: { danger: "rgb(242, 124, 124)", warning: "rgb(233, 194, 94)", success: "rgb(95, 208, 142)", muted: "rgb(152, 165, 160)" },
  };
  const STATE_TONE = {
    idle: "muted", filled: "muted", reading: "muted", verifying: "muted", success: "success",
    invalid_code: "danger", clipboard_denied: "warning", clipboard_invalid: "warning", rate_limited: "warning", network: "warning",
  };
  const ALERT_ICON = "M12 9v5";
  const CHECK_ICON = "M4 12l5 5L20 6";
  const CLIPBOARD_ICON = "M9 4h6";
  for (const cell of CELLS) {
    const copy = COPY[cell.locale];
    for (const def of stateDefs) {
      const ready = await loadSignIn(page, cell.locale, cell.theme, 1440, 900);
      if (!ready) {
        problems.push(`state ${def.name} ${cell.locale}/${cell.theme}: sign-in step 2 did not render`);
        continue;
      }
      await def.prepare(copy);
      const beforeCount = await page.evaluate(`window.__net.filter((n) => n.url.includes("/admin/auth/confirm")).length`);
      await def.trigger(cell.locale);
      await sleep(def.name === "success" ? 20 : 120);
      if (def.name === "rate_limited") await sleep(450);
      if (def.name === "invalid_code" || def.name === "success") await sleep(30);
      const probe = await page.evaluate(STATE_PROBE);
      const wantStateShot = cell.theme === "light" && cell.locale === "en";
      if (wantStateShot) {
        const screenshot = `state-${def.name}-${cell.locale}-${cell.theme}.png`;
        await writeFile(join(SHOTS, screenshot), await page.screenshot());
        shots.push(`usability/${screenshot}`);
      }
      const record = { state: def.name, locale: cell.locale, theme: cell.theme, ...probe, beforeCount };
      stateResults.push(record);
      const where = `state ${def.name} ${cell.locale}/${cell.theme}`;
      if (probe.missing) { problems.push(`${where}: OTP field disappeared`); continue; }
      if (probe.phase !== def.name) problems.push(`${where}: phase ${probe.phase} expected ${def.name}`);
      const expected = expectedStatus[def.name](copy);
      if (probe.status !== expected) problems.push(`${where}: status ${JSON.stringify(probe.status)} expected ${JSON.stringify(expected)}`);
      const expectedTone = TONE_COLORS[cell.theme][STATE_TONE[def.name]];
      if (probe.statusColor !== expectedTone) problems.push(`${where}: status color ${probe.statusColor} expected ${expectedTone}`);
      if (probe.statusScrollH > probe.statusH + 1) problems.push(`${where}: status overflows reserved line (${probe.statusScrollH} > ${probe.statusH})`);
      if (probe.pillLabel !== copy.pill) problems.push(`${where}: pill text ${probe.pillLabel}`);
      if (probe.pillAriaLabel !== copy.pasteAria) problems.push(`${where}: pill aria ${probe.pillAriaLabel}`);
      const expectIcon = def.name === "reading" || def.name === "verifying"
        ? "spinner"
        : def.name === "success"
          ? CHECK_ICON
          : ["invalid_code", "clipboard_denied", "clipboard_invalid", "rate_limited", "network"].includes(def.name)
            ? ALERT_ICON
            : CLIPBOARD_ICON;
      if (expectIcon === "spinner") {
        if (probe.pillIcon !== "spinner") problems.push(`${where}: pill icon ${probe.pillIcon} expected spinner`);
      } else if (probe.pillIcon === null || !probe.pillIcon.startsWith(expectIcon)) {
        problems.push(`${where}: pill icon ${probe.pillIcon} expected ${expectIcon}`);
      }
      const assertive = ["invalid_code", "clipboard_denied", "clipboard_invalid"].includes(def.name);
      if (probe.statusRole !== (assertive ? "alert" : "status")) problems.push(`${where}: status role ${probe.statusRole}`);
      if (!assertive && probe.statusAriaLive !== "polite") problems.push(`${where}: status aria-live ${probe.statusAriaLive}`);
      if (probe.alertCount > (assertive ? 1 : 0)) problems.push(`${where}: duplicate alert count ${probe.alertCount}`);
      if (def.name === "idle") {
        if (probe.cells !== "") problems.push(`${where}: idle cells ${probe.cells}`);
        if (probe.pillIcon === null || probe.pillIcon === "spinner") problems.push(`${where}: idle pill icon not clipboard`);
      }
      if (def.name === "filled") {
        if (probe.cells !== "123456") problems.push(`${where}: filled cells ${probe.cells}`);
        if (probe.confirmCount !== 0) problems.push(`${where}: manual typing auto-submitted (${probe.confirmCount})`);
        if (probe.primaryLoading) problems.push(`${where}: primary loading in filled state`);
      }
      if (def.name === "reading") {
        if (probe.pillIcon !== "spinner") problems.push(`${where}: reading pill icon ${probe.pillIcon}`);
        if (probe.pillBusy !== "true") problems.push(`${where}: reading aria-busy ${probe.pillBusy}`);
      }
      if (def.name === "verifying") {
        if (!probe.cellDisabled) problems.push(`${where}: cells not locked`);
        if (!probe.pillDisabled) problems.push(`${where}: pill not locked`);
        if (!probe.primaryLoading || !probe.primaryDisabled) problems.push(`${where}: primary not loading`);
        if (probe.pillIcon !== "spinner") problems.push(`${where}: verifying pill icon ${probe.pillIcon}`);
        if (probe.confirmCount !== 1) problems.push(`${where}: verifying confirm requests ${probe.confirmCount}`);
      }
      if (def.name === "success") {
        if (probe.pillIcon !== "M4 12l5 5L20 6") problems.push(`${where}: success pill icon ${probe.pillIcon}`);
        if (!probe.otpClasses.includes("otp--success")) problems.push(`${where}: success border class missing (${probe.otpClasses})`);
        if (probe.statusColor !== "rgb(27, 107, 69)" && probe.statusColor !== "rgb(95, 208, 142)") problems.push(`${where}: success color ${probe.statusColor}`);
      }
      if (def.name === "invalid_code") {
        if (probe.cells !== "") problems.push(`${where}: invalid cells not cleared (${probe.cells})`);
        if (!probe.activeIsFirstCell) problems.push(`${where}: focus not first cell (${probe.activeClass})`);
        if (!probe.shakeSeen && !probe.hasShake) problems.push(`${where}: shake not observed`);
        if (!probe.otpClasses.includes("otp--invalid")) problems.push(`${where}: invalid border class missing`);
        if (probe.cellAriaInvalid !== "true") problems.push(`${where}: aria-invalid ${probe.cellAriaInvalid}`);
        if (probe.confirmCount !== 1) problems.push(`${where}: invalid confirm requests ${probe.confirmCount}`);
      }
      if (def.name === "clipboard_denied" || def.name === "clipboard_invalid") {
        if (probe.cells !== "12") problems.push(`${where}: clipboard failure consumed typed digits (${probe.cells})`);
        if (probe.activeClass !== "otp-paste") problems.push(`${where}: focus not returned to pill (${probe.activeClass})`);
        if (probe.confirmCount !== 0) problems.push(`${where}: clipboard failure sent request`);
        if (probe.pillIcon === null || probe.pillIcon === "M4 12l5 5L20 6") problems.push(`${where}: pill alert icon missing`);
      }
      if (def.name === "rate_limited") {
        if (probe.cells !== "") problems.push(`${where}: rate limited did not clear (${probe.cells})`);
        if (probe.confirmCount !== 1) problems.push(`${where}: rate limited auto-retried (${probe.confirmCount})`);
        if (!probe.activeIsFirstCell) problems.push(`${where}: rate-limited focus not first cell`);
      }
      if (def.name === "network") {
        if (probe.cells !== "222222") problems.push(`${where}: network failure did not retain code (${probe.cells})`);
        if (probe.shakeSeen || probe.hasShake) problems.push(`${where}: network failure shook`);
        if (!probe.otpClasses.includes("otp--warning")) problems.push(`${where}: network warning border class missing`);
        if (probe.cellAriaInvalid === "true") problems.push(`${where}: network failure marked code invalid`);
        if (probe.primaryDisabled) problems.push(`${where}: network failure left primary disabled`);
        if (probe.confirmCount !== 1) problems.push(`${where}: network confirm requests ${probe.confirmCount}`);
      }
    }
  }

  // Reserved status line at 320 px across states (both locales, light)
  reserve = [];
  for (const locale of ["ar", "en"]) {
    const ready = await loadSignIn(page, locale, "light", 320, 844);
    if (!ready) continue;
    const copy = COPY[locale];
    const ys = [];
    const snap = async (label) => {
      const y = await page.evaluate(`document.querySelector('form button[type="submit"]').getBoundingClientRect().y + window.scrollY`);
      ys.push({ state: label, y: Math.round(y * 10) / 10, statusH: await page.evaluate(`document.querySelector(".otp-field__status").getBoundingClientRect().height`) });
    };
    await snap("idle");
    await setClipboard(page, "abc 135790");
    await realClick(page, ".otp-paste");
    await waitPhase(page, "clipboard_invalid", 2000);
    await snap("clipboard_invalid");
    await denyClipboard(page);
    await realClick(page, ".otp-paste");
    await waitPhase(page, "clipboard_denied", 2000);
    await snap("clipboard_denied");
    await restoreClipboard(page);
    await setClipboard(page, "111111");
    await realClick(page, ".otp-paste");
    await waitPhase(page, "rate_limited", 3000);
    await snap("rate_limited");
    await setClipboard(page, "222222");
    await realClick(page, ".otp-paste");
    await waitPhase(page, "network", 3000);
    await snap("network");
    await setClipboard(page, "000000");
    await realClick(page, ".otp-paste");
    await waitPhase(page, "invalid_code", 3000);
    await snap("invalid_code");
    const minY = Math.min(...ys.map((v) => v.y));
    const maxY = Math.max(...ys.map((v) => v.y));
    const delta = Math.round((maxY - minY) * 10) / 10;
    reserve.push({ locale, measurements: ys, statusReservedH: await page.evaluate(`document.querySelector(".otp-field__status").getBoundingClientRect().height`), primaryYDelta: delta });
    if (delta > 0.5) problems.push(`reserve ${locale}: primary action shifted ${delta}px across states (${JSON.stringify(ys)})`);
    void copy;
  }
  // Step-up modal footer must not shift across states at 320 px.
  for (const locale of ["ar", "en"]) {
    const ready = await loadStepUp(page, locale, "light", 320, 844);
    if (!ready) continue;
    const ys = [];
    const snap = async (label) => {
      const y = await page.evaluate(`document.querySelector(".modal__footer button[type=submit]").getBoundingClientRect().y + window.scrollY`);
      ys.push({ state: label, y: Math.round(y * 10) / 10 });
    };
    await snap("idle");
    await setClipboard(page, "abc 135790");
    await realClick(page, ".modal .otp-paste");
    await waitPhase(page, "clipboard_invalid", 2000);
    await snap("clipboard_invalid");
    await setClipboard(page, "111111");
    await realClick(page, ".modal .otp-paste");
    await waitPhase(page, "rate_limited", 3000);
    await snap("rate_limited");
    await setClipboard(page, "222222");
    await realClick(page, ".modal .otp-paste");
    await waitPhase(page, "network", 3000);
    await snap("network");
    await setClipboard(page, "000000");
    await realClick(page, ".modal .otp-paste");
    await waitPhase(page, "invalid_code", 3000);
    await snap("invalid_code");
    const minY = Math.min(...ys.map((v) => v.y));
    const maxY = Math.max(...ys.map((v) => v.y));
    const delta = Math.round((maxY - minY) * 10) / 10;
    reserve.push({ surface: "/step-up", locale, measurements: ys, footerYDelta: delta });
    if (delta > 0.5) problems.push(`reserve step-up ${locale}: modal footer shifted ${delta}px across states (${JSON.stringify(ys)})`);
  }

  // Enrolment primary action must not shift across states at 320 px.
  for (const locale of ["ar", "en"]) {
    const ready = await loadEnrol(page, locale, "light", 320, 844);
    if (!ready) continue;
    const ys = [];
    const snap = async (label) => {
      const y = await page.evaluate(`document.querySelector("form button[type=submit]").getBoundingClientRect().y + window.scrollY`);
      ys.push({ state: label, y: Math.round(y * 10) / 10 });
    };
    await snap("idle");
    await setClipboard(page, "135790");
    await realClick(page, ".otp-paste");
    await waitPhase(page, "filled", 2000);
    await snap("blocked-incomplete-passwords");
    await setInput(page, 'input[name="new-password"]', "Synthetic-password-1");
    await setInput(page, 'input[name="confirm-password"]', "Synthetic-password-1");
    await setClipboard(page, "abc 135790");
    await realClick(page, ".otp-paste");
    await waitPhase(page, "clipboard_invalid", 2000);
    await snap("clipboard_invalid");
    await setClipboard(page, "222222");
    await realClick(page, ".otp-paste");
    await waitPhase(page, "network", 3000);
    await snap("network");
    const minY = Math.min(...ys.map((v) => v.y));
    const maxY = Math.max(...ys.map((v) => v.y));
    const delta = Math.round((maxY - minY) * 10) / 10;
    reserve.push({ surface: "/enrol", locale, measurements: ys, primaryYDelta: delta });
    if (delta > 0.5) problems.push(`reserve enrol ${locale}: primary action shifted ${delta}px across states (${JSON.stringify(ys)})`);
  }

  // -------------------------------------------------------- 3. Parser matrix
  parserCases = [];
  const runParserPill = async (name, locale, text, { prepend = "", expect, denied = false } = {}) => {
    const ready = await loadSignIn(page, locale, "light", 1440, 900);
    if (!ready) { problems.push(`parser ${name}: step 2 missing`); return; }
    if (prepend !== "") await typeCellDigits(page, prepend, 0);
    if (denied) await denyClipboard(page);
    else await setClipboard(page, text);
    await realClick(page, ".otp-paste");
    await sleep(650);
    const probe = await page.evaluate(STATE_PROBE);
    const sent = await page.evaluate(`window.__net.filter((n) => n.url.includes("/admin/auth/confirm")).map((n) => { try { return JSON.parse(n.body).code; } catch { return null; } })`);
    const record = { name, method: "pill", locale, input: text, prepend, denied, ...probe, sent };
    parserCases.push(record);
    const where = `parser ${name}/${locale}`;
    if (expect === "success") {
      if (sent.length !== 1) problems.push(`${where}: expected 1 confirm, got ${sent.length}`);
      else if (sent[0] !== "135790") problems.push(`${where}: sent code ${sent[0]}`);
    } else if (expect === "clipboard_invalid") {
      if (probe.phase !== "clipboard_invalid") problems.push(`${where}: phase ${probe.phase}`);
      if (sent.length !== 0) problems.push(`${where}: invalid clipboard sent request`);
      if (prepend !== "" && probe.cells !== prepend) problems.push(`${where}: cells changed to ${probe.cells}`);
    } else if (expect === "clipboard_denied") {
      if (probe.phase !== "clipboard_denied") problems.push(`${where}: phase ${probe.phase}`);
      if (sent.length !== 0) problems.push(`${where}: denied clipboard sent request`);
      if (prepend !== "" && probe.cells !== prepend) problems.push(`${where}: cells changed to ${probe.cells}`);
    }
    await restoreClipboard(page);
  };
  await runParserPill("plain", "en", "135790", { expect: "success" });
  await runParserPill("grouped-space", "en", "135 790", { expect: "success" });
  await runParserPill("grouped-hyphen", "en", "135-790", { expect: "success" });
  await runParserPill("arabic-indic", "ar", "١٣٥٧٩٠", { expect: "success" });
  await runParserPill("eastern-arabic", "ar", "۱۳۵۷۹۰", { expect: "success" });
  await runParserPill("unrelated-six-digits", "en", "abc 135790", { prepend: "12", expect: "clipboard_invalid" });
  await runParserPill("extra-digits", "en", "1357901", { prepend: "12", expect: "clipboard_invalid" });
  await runParserPill("empty", "en", "", { prepend: "12", expect: "clipboard_invalid" });
  await runParserPill("partial-pill", "en", "123", { prepend: "12", expect: "clipboard_invalid" });
  await runParserPill("denied", "en", "", { prepend: "12", expect: "clipboard_denied", denied: true });

  // Keyboard paste and full-code input event
  parserKb = [];
  {
    const ready = await loadSignIn(page, "en", "light", 1440, 900);
    if (ready) {
      await pasteEvent(page, ".otp__cell:nth-child(3)", "135790");
      await sleep(700);
      const sent = await page.evaluate(`window.__net.filter((n) => n.url.includes("/admin/auth/confirm")).map((n) => JSON.parse(n.body).code)`);
      const url = await page.evaluate(`location.pathname`);
      parserKb.push({ name: "keyboard-paste-full", cells: "n/a", sent, url });
      if (sent.length !== 1 || sent[0] !== "135790") problems.push(`parser keyboard-paste-full: sent ${JSON.stringify(sent)}`);
    }
  }
  {
    const ready = await loadSignIn(page, "en", "light", 1440, 900);
    if (ready) {
      await pasteEvent(page, ".otp__cell:nth-child(2)", "123");
      await sleep(400);
      const probe = await page.evaluate(STATE_PROBE);
      parserKb.push({ name: "keyboard-paste-partial", method: "keyboard-paste", input: "123", ...probe });
      if (probe.cells !== "0123" && probe.cells !== "012300" && !probe.cells.includes("123")) problems.push(`parser keyboard-paste-partial: cells ${probe.cells}`);
      if (probe.confirmCount !== 0) problems.push(`parser keyboard-paste-partial: auto-submitted ${probe.confirmCount}`);
    }
  }
  {
    const ready = await loadSignIn(page, "en", "light", 1440, 900);
    if (ready) {
      await typeCellDigits(page, "12", 0);
      await pasteEvent(page, ".otp__cell:nth-child(3)", "abc 135790");
      await sleep(300);
      const probe = await page.evaluate(STATE_PROBE);
      parserKb.push({ name: "keyboard-paste-unrelated", ...probe });
      if (probe.phase !== "clipboard_invalid") problems.push(`parser keyboard-paste-unrelated: phase ${probe.phase}`);
      if (probe.cells !== "12") problems.push(`parser keyboard-paste-unrelated: cells ${probe.cells}`);
      if (probe.confirmCount !== 0) problems.push(`parser keyboard-paste-unrelated: sent request`);
    }
  }
  {
    const ready = await loadSignIn(page, "en", "light", 1440, 900);
    if (ready) {
      await inputEvent(page, ".otp__cell:nth-child(4)", "135790");
      await sleep(700);
      const sent = await page.evaluate(`window.__net.filter((n) => n.url.includes("/admin/auth/confirm")).map((n) => JSON.parse(n.body).code)`);
      const url = await page.evaluate(`location.pathname`);
      parserKb.push({ name: "autofill-input-from-any-cell", sent, url });
      if (sent.length !== 1 || sent[0] !== "135790") problems.push(`parser autofill-input: sent ${JSON.stringify(sent)}`);
    }
  }
  {
    const ready = await loadSignIn(page, "en", "light", 1440, 900);
    if (ready) {
      await inputEvent(page, ".otp__cell:nth-child(1)", "135790");
      await sleep(700);
      const sent = await page.evaluate(`window.__net.filter((n) => n.url.includes("/admin/auth/confirm")).map((n) => JSON.parse(n.body).code)`);
      const url = await page.evaluate(`location.pathname`);
      parserKb.push({ name: "autofill-input-first-cell", sent, url });
      if (sent.length !== 1 || sent[0] !== "135790") problems.push(`parser autofill-input-first-cell: sent ${JSON.stringify(sent)}`);
    }
  }
  {
    const ready = await loadSignIn(page, "ar", "light", 1440, 900);
    if (ready) {
      await inputEvent(page, ".otp__cell:nth-child(1)", "٥");
      await sleep(200);
      const cells = await page.evaluate(`[...document.querySelectorAll(".otp__cell")].map((c) => c.value).join("")`);
      parserKb.push({ name: "arabic-digit-input-normalised", cells });
      if (cells !== "5") problems.push(`parser arabic-digit-input: cells ${cells}`);
    }
  }

  // ---------------------------------------------------------- 4. Race matrix
  races = [];
  {
    const ready = await loadSignIn(page, "en", "light", 1440, 900);
    if (ready) {
      await page.evaluate(`window.__delays.push({ match: "/admin/auth/confirm", method: "POST", ms: 450 })`);
      await setClipboard(page, "135790");
      await page.evaluate(`(() => { const b = document.querySelector(".otp-paste"); b.click(); b.click(); })()`);
      await sleep(900);
      const count = await page.evaluate(`window.__net.filter((n) => n.url.includes("/admin/auth/confirm")).length`);
      races.push({ name: "double-click-pill", confirmCount: count });
      if (count !== 1) problems.push(`race double-click-pill: ${count} requests`);
    }
  }
  {
    const ready = await loadSignIn(page, "en", "light", 1440, 900);
    if (ready) {
      await page.evaluate(`window.__delays.push({ match: "/admin/auth/confirm", method: "POST", ms: 500 })`);
      await setClipboard(page, "135790");
      await realClick(page, ".otp-paste");
      await sleep(80);
      await realClick(page, ".otp-paste");
      await pressKey(page, "Enter");
      await page.evaluate(`document.getElementById("root") && document.querySelector("form button[type=submit]") && document.querySelector("form button[type=submit]").click()`);
      await page.evaluate(`(() => {
        const data = new DataTransfer(); data.setData("text/plain", "135790");
        const cell = document.querySelector(".otp__cell");
        cell.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: data }));
        document.querySelector(".otp").dispatchEvent(new Event("animationend", { bubbles: true }));
        document.querySelectorAll(".otp__cell").forEach((c) => c.dispatchEvent(new Event("animationend", { bubbles: true })));
      })()`);
      await sleep(950);
      const count = await page.evaluate(`window.__net.filter((n) => n.url.includes("/admin/auth/confirm")).length`);
      races.push({ name: "repeated-paste-enter-during-verification", confirmCount: count, completionEventsDispatched: 7 });
      if (count !== 1) problems.push(`race repeated-paste-enter: ${count} requests`);
    }
  }
  {
    // Step-up slow response: cancellation locked, single request, success closes modal once.
    const ready = await loadStepUp(page, "en", "light", 1440, 900);
    if (ready) {
      await page.evaluate(`window.__delays.push({ match: "/admin/auth/step-up", method: "POST", ms: 650 })`);
      await setClipboard(page, "135790");
      await realClick(page, ".modal .otp-paste");
      await waitPhase(page, "verifying", 2000);
      const during = await page.evaluate(`(() => {
        const cancel = document.querySelector(".modal__footer button");
        const close = document.querySelector(".modal__header .icon-btn");
        const confirm = document.querySelector(".modal__footer button[type=submit]");
        return { cancelDisabled: cancel ? cancel.disabled : null, closeDisabled: close ? close.disabled : null, confirmLoading: confirm ? confirm.classList.contains("btn--loading") : null };
      })()`);
      await page.evaluate(`(() => { document.querySelector(".modal__footer button").click(); document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); })()`);
      await sleep(300);
      const stillOpen = await page.evaluate(`document.querySelector(".modal .otp-field") !== null`);
      await sleep(900);
      const probe = await page.evaluate(STATE_PROBE);
      const stepUpCount = await page.evaluate(`window.__net.filter((n) => n.url.includes("/admin/auth/step-up")).length`);
      const exportRequests = await page.evaluate(`window.__net.filter((n) => n.url.includes("/admin/reports/export.csv")).map((n) => ({ hasStepUp: Boolean(n.headers["x-step-up-token"]) }))`);
      const modalOtpGone = await page.evaluate(`document.querySelector(".modal .otp-field") === null`);
      races.push({ name: "cancel-during-verification", during, stillOpen, modalOtpGone, stepUpCount, exportRequests });
      if (!during.cancelDisabled || !during.closeDisabled || !during.confirmLoading) problems.push(`race cancel-during-verification: controls not locked ${JSON.stringify(during)}`);
      if (!stillOpen) problems.push("race cancel-during-verification: modal dismissed during verification");
      if (stepUpCount !== 1) problems.push(`race cancel-during-verification: ${stepUpCount} step-up requests`);
      if (!modalOtpGone) problems.push("race cancel-during-verification: modal did not close on success");
      if (exportRequests.length !== 2 || !exportRequests[1].hasStepUp) problems.push(`race cancel-during-verification: export replay ${JSON.stringify(exportRequests)}`);
      void probe;
    }
  }
  {
    // Action failure after a valid step-up code: close confirmation as success, report action error separately.
    nonce += 1;
    await page.setViewport(1440, 900, { mobile: false });
    await page.setMedia([{ name: "prefers-color-scheme", value: "light" }]);
    await page.load(`${BASE}/plans?r=${nonce}`, { theme: "light", locale: "en" });
    await page.waitFor('document.querySelector(".shell") !== null');
    await sleep(300);
    await installNet(page);
    await page.evaluate(`document.querySelector(".table__cell--actions button").click()`);
    await page.waitFor('document.querySelector(".modal form") !== null');
    await sleep(150);
    await page.evaluate(`document.querySelector(".modal__footer button[type=submit]").click()`);
    const opened = await waitFor(page, 'document.querySelector(".modal .otp__cell") !== null', 6000);
    if (opened) {
      await sleep(120);
      await setClipboard(page, "135790");
      await realClick(page, ".modal .otp-paste");
      await sleep(900);
      const after = await page.evaluate(`(() => {
        const banners = [...document.querySelectorAll(".banner")].map((b) => b.innerText.trim());
        return {
          modalCount: document.querySelectorAll(".modal").length,
          dialogTitle: document.querySelector(".modal__title") ? document.querySelector(".modal__title").innerText.trim() : null,
          otpInsideModal: document.querySelector(".modal .otp-field") !== null,
          banners,
          bodyHasInvalidCode: document.body.innerText.includes("The confirmation code is invalid"),
        };
      })()`);
      const counts = await page.evaluate(`(() => {
        const net = window.__net;
        const patches = net.filter((n) => n.url.includes("/admin/plans/") && n.method === "PATCH");
        return {
          stepUp: net.filter((n) => n.url.includes("/admin/auth/step-up")).length,
          patches: patches.map((n) => ({ hasStepUp: Boolean(n.headers["x-step-up-token"]), hasIdempotency: Boolean(n.headers["idempotency-key"]) })),
        };
      })()`);
      races.push({ name: "action-failure-after-valid-stepup", ...after, ...counts });
      if (after.otpInsideModal) problems.push("race action-failure-after-stepup: confirmation still open");
      if (!after.dialogTitle || after.dialogTitle !== "Edit plan") problems.push(`race action-failure-after-stepup: action dialog title ${after.dialogTitle}`);
      if (!after.banners.some((b) => b.includes(COPY.en.planError))) problems.push(`race action-failure-after-stepup: action error banner missing ${JSON.stringify(after.banners)}`);
      if (after.bodyHasInvalidCode) problems.push("race action-failure-after-stepup: mislabelled as invalid code");
      if (counts.stepUp !== 1) problems.push(`race action-failure-after-stepup: step-up posts ${counts.stepUp}`);
      if (counts.patches.length !== 2) problems.push(`race action-failure-after-stepup: PATCH count ${counts.patches.length}`);
      else if (!counts.patches[1].hasStepUp || counts.patches[1].hasIdempotency !== counts.patches[0].hasIdempotency) {
        problems.push(`race action-failure-after-stepup: replay headers ${JSON.stringify(counts.patches)}`);
      }
    } else {
      problems.push("race action-failure-after-stepup: step-up modal did not open");
    }
  }

  {
    // Slow response: verifying state persists with controls locked, one request, success settles.
    const ready = await loadSignIn(page, "en", "light", 1440, 900);
    if (ready) {
      await page.evaluate(`window.__delays.push({ match: "/admin/auth/confirm", method: "POST", ms: 650 })`);
      await setClipboard(page, "135790");
      const startedAt = Date.now();
      await realClick(page, ".otp-paste");
      await waitPhase(page, "verifying", 2000);
      const during = await page.evaluate(`(() => {
        const field = document.querySelector(".otp-field");
        const cells = [...field.querySelectorAll(".otp__cell")];
        const pill = field.querySelector(".otp-paste");
        const primary = document.querySelector('form button[type="submit"]');
        return {
          phase: field.dataset.phase,
          cellsDisabled: cells.every((c) => c.disabled),
          pillDisabled: pill.disabled,
          primaryLoading: primary.classList.contains("btn--loading"),
          primaryDisabled: primary.disabled,
        };
      })()`);
      await waitPhase(page, "success", 3000);
      const elapsedMs = Date.now() - startedAt;
      const confirmCount = await page.evaluate(`window.__net.filter((n) => n.url.includes("/admin/auth/confirm")).length`);
      races.push({ name: "slow-response", during, elapsedMs, confirmCount });
      if (during.phase !== "verifying" || !during.cellsDisabled || !during.pillDisabled || !during.primaryLoading || !during.primaryDisabled) {
        problems.push(`race slow-response: not locked ${JSON.stringify(during)}`);
      }
      if (elapsedMs < 600) problems.push(`race slow-response: response was not slow (${elapsedMs}ms)`);
      if (confirmCount !== 1) problems.push(`race slow-response: ${confirmCount} requests`);
    }
  }

  // ------------------------------------------------------ 5. Surface specifics
  surfaceResults = [];
  {
    // sign-in session expiry via server error
    const ready = await loadSignIn(page, "en", "light", 1440, 900);
    if (ready) {
      await setClipboard(page, "333333");
      await realClick(page, ".otp-paste");
      await sleep(600);
      const res = await page.evaluate(`({ step1: document.querySelector('input[name="email"]') !== null, otpPresent: document.querySelector(".otp-field") !== null, notice: document.querySelector(".banner") ? document.querySelector(".banner").innerText.trim() : null, invalidText: document.body.innerText.includes("The confirmation code is invalid") })`);
      surfaceResults.push({ name: "signin-session-expired", ...res });
      if (!res.step1) problems.push("surface signin-session-expired: did not return to credentials");
      if (res.notice !== COPY.en.challengeExpired) problems.push(`surface signin-session-expired: notice ${res.notice}`);
      if (res.invalidText) problems.push("surface signin-session-expired: showed invalid code");
    }
  }
  {
    // sign-in challenge timer expiry
    const ready = await loadSignIn(page, "es" in COPY ? "es" : "en", "light", 1440, 900, "expired.one@synth.invalid");
    if (ready) {
      await sleep(1300);
      const res = await page.evaluate(`({ step1: document.querySelector('input[name="email"]') !== null, notice: document.querySelector(".banner") ? document.querySelector(".banner").innerText.trim() : null })`);
      surfaceResults.push({ name: "signin-challenge-timer-expiry", ...res });
      if (!res.step1) problems.push("surface signin-challenge-timer-expiry: did not return to credentials");
      if (res.notice !== COPY.en.challengeExpired) problems.push(`surface signin-challenge-timer-expiry: notice ${res.notice}`);
    }
  }
  {
    // step-up cancel before verification
    const ready = await loadStepUp(page, "en", "light", 1440, 900);
    if (ready) {
      await page.evaluate(`document.querySelector(".modal__footer button").click()`);
      await sleep(350);
      const res = await page.evaluate(`({ modal: document.querySelector(".modal") !== null, otp: document.querySelector(".modal .otp-field") !== null, stepUp: window.__net.filter((n) => n.url.includes("/admin/auth/step-up")).length })`);
      surfaceResults.push({ name: "stepup-cancel-before-verification", ...res });
      if (res.modal || res.otp) problems.push("surface stepup-cancel: modal did not close");
      if (res.stepUp !== 0) problems.push("surface stepup-cancel: step-up request sent");
    }
  }
  // step-up error truth (invalid, rate, network, session expired)
  for (const [name, code, expectedPhase, expectedText, expectCell] of [
    ["stepup-invalid", "000000", "invalid_code", COPY.en.invalid, ""],
    ["stepup-rate", "111111", "rate_limited", COPY.en.rate, ""],
    ["stepup-network", "222222", "network", COPY.en.network, "222222"],
  ]) {
    const ready = await loadStepUp(page, "en", "light", 1440, 900);
    if (!ready) continue;
    await setClipboard(page, code);
    await realClick(page, ".modal .otp-paste");
    await waitPhase(page, expectedPhase, 3000);
    await sleep(100);
    const probe = await page.evaluate(STATE_PROBE);
    surfaceResults.push({ name, state: expectedPhase, ...probe });
    if (probe.status !== expectedText) problems.push(`surface ${name}: status ${probe.status}`);
    if (probe.cells !== expectCell) problems.push(`surface ${name}: cells ${probe.cells}`);
    if (!probe.actionClaim) {
      const body = await page.evaluate(`document.body.innerText`);
      if (probe.phase !== "invalid_code" && body.includes("confirmation code is invalid")) problems.push(`surface ${name}: mislabelled invalid code`);
    }
  }
  {
    // step-up session expired closes modal and returns to sign-in without invalid-code claim
    const ready = await loadStepUp(page, "en", "light", 1440, 900);
    if (ready) {
      await setClipboard(page, "333333");
      await realClick(page, ".modal .otp-paste");
      await sleep(900);
      const res = await page.evaluate(`({ url: location.pathname, modalOtp: document.querySelector(".modal .otp-field") !== null, bodyHasInvalid: document.body.innerText.includes("The confirmation code is invalid") })`);
      surfaceResults.push({ name: "stepup-session-expired", ...res });
      if (res.url !== "/signin") problems.push(`surface stepup-session-expired: url ${res.url}`);
      if (res.modalOtp) problems.push("surface stepup-session-expired: modal OTP still open");
      if (res.bodyHasInvalid) problems.push("surface stepup-session-expired: invalid code shown");
    }
  }
  // Enrolment states and gates
  {
    // incomplete passwords on a complete paste: fills, focuses password, keeps code, no request
    const ready = await loadEnrol(page, "ar", "light", 1440, 900);
    if (ready) {
      await setClipboard(page, "١٣٥٧٩٠");
      await realClick(page, ".otp-paste");
      await sleep(500);
      const probe = await page.evaluate(STATE_PROBE);
      const copy = COPY.ar;
      surfaceResults.push({ name: "enrol-incomplete-passwords", ...probe });
      if (probe.phase !== "filled") problems.push(`surface enrol-incomplete-passwords: phase ${probe.phase}`);
      if (probe.cells !== "135790") problems.push(`surface enrol-incomplete-passwords: cells ${probe.cells}`);
      if (probe.status !== copy.enrolNeed) problems.push(`surface enrol-incomplete-passwords: status ${probe.status}`);
      if (probe.activeName !== "new-password") problems.push(`surface enrol-incomplete-passwords: focus ${probe.activeName}`);
      if (probe.completeCount !== 0) problems.push("surface enrol-incomplete-passwords: request sent");
    }
  }
  {
    // short password focuses password; mismatch focuses confirm; code kept each time
    const ready = await loadEnrol(page, "en", "light", 1440, 900);
    if (ready) {
      await setClipboard(page, "135790");
      await realClick(page, ".otp-paste");
      await sleep(400);
      const shortFocus = await page.evaluate(`document.activeElement.name`);
      await setInput(page, 'input[name="new-password"]', "Synthetic-password-1");
      await realClick(page, ".otp-paste"); // paste again triggers gate
      await sleep(400);
      const mismatchFocus = await page.evaluate(`document.activeElement.name`);
      const probe = await page.evaluate(STATE_PROBE);
      surfaceResults.push({ name: "enrol-password-gates", shortFocus, mismatchFocus, ...probe });
      if (shortFocus !== "new-password") problems.push(`surface enrol-password-gates: short focus ${shortFocus}`);
      if (mismatchFocus !== "confirm-password") problems.push(`surface enrol-password-gates: mismatch focus ${mismatchFocus}`);
      if (probe.cells !== "135790") problems.push(`surface enrol-password-gates: code ${probe.cells}`);
      if (probe.completeCount !== 0) problems.push("surface enrol-password-gates: sent request");
    }
  }
  {
    // complete paste with valid passwords auto-submits once and reaches done
    const ready = await loadEnrol(page, "en", "light", 1440, 900);
    if (ready) {
      await setInput(page, 'input[name="new-password"]', "Synthetic-password-1");
      await setInput(page, 'input[name="confirm-password"]', "Synthetic-password-1");
      await setClipboard(page, "135790");
      await realClick(page, ".otp-paste");
      await sleep(900);
      const res = await page.evaluate(`({ done: document.body.innerText.includes("Enrolment complete"), complete: window.__net.filter((n) => n.url.includes("/admin/enrolment/complete")).length, url: location.pathname })`);
      surfaceResults.push({ name: "enrol-valid-auto-submit", ...res });
      if (!res.done) problems.push("surface enrol-valid-auto-submit: did not reach done");
      if (res.complete !== 1) problems.push(`surface enrol-valid-auto-submit: ${res.complete} requests`);
    }
  }
  {
    // manual typing must not auto-submit on enrolment even when passwords are valid
    const ready = await loadEnrol(page, "en", "light", 1440, 900);
    if (ready) {
      await setInput(page, 'input[name="new-password"]', "Synthetic-password-1");
      await setInput(page, 'input[name="confirm-password"]', "Synthetic-password-1");
      await typeCellDigits(page, "135790", 0);
      await sleep(450);
      const probe = await page.evaluate(STATE_PROBE);
      surfaceResults.push({ name: "enrol-manual-no-auto", ...probe });
      if (probe.phase !== "filled") problems.push(`surface enrol-manual-no-auto: phase ${probe.phase}`);
      if (probe.completeCount !== 0) problems.push("surface enrol-manual-no-auto: auto-submitted manual typing");
      await realClick(page, "form button[type=submit]");
      await sleep(800);
      const done = await page.evaluate(`document.body.innerText.includes("Enrolment complete")`);
      if (!done) problems.push("surface enrol-manual-no-auto: manual Complete did not submit");
    }
  }
  for (const [name, code, expectedPhase, expectedText, expectCell] of [
    ["enrol-invalid", "000000", "invalid_code", COPY.en.invalid, ""],
    ["enrol-rate", "111111", "rate_limited", COPY.en.rate, ""],
    ["enrol-network", "222222", "network", COPY.en.network, "222222"],
  ]) {
    const ready = await loadEnrol(page, "en", "light", 1440, 900);
    if (!ready) continue;
    await setInput(page, 'input[name="new-password"]', "Synthetic-password-1");
    await setInput(page, 'input[name="confirm-password"]', "Synthetic-password-1");
    await setClipboard(page, code);
    await realClick(page, ".otp-paste");
    await waitPhase(page, expectedPhase, 3000);
    await sleep(100);
    const probe = await page.evaluate(STATE_PROBE);
    surfaceResults.push({ name, state: expectedPhase, ...probe });
    if (probe.status !== expectedText) problems.push(`surface ${name}: status ${probe.status}`);
    if (probe.cells !== expectCell) problems.push(`surface ${name}: cells ${probe.cells}`);
  }
  {
    // unrelated server failure on enrolment (PASSWORD_BREACHED) keeps code, not invalid
    const ready = await loadEnrol(page, "en", "light", 1440, 900);
    if (ready) {
      await setInput(page, 'input[name="new-password"]', "Synthetic-password-1");
      await setInput(page, 'input[name="confirm-password"]', "Synthetic-password-1");
      await setClipboard(page, "333333");
      await realClick(page, ".otp-paste");
      await sleep(650);
      const res = await page.evaluate(`(() => {
        const field = document.querySelector(".otp-field");
        const banner = [...document.querySelectorAll(".banner")].map((b) => b.innerText.trim());
        return { phase: field.dataset.phase, cells: [...field.querySelectorAll(".otp__cell")].map((c) => c.value).join(""), banner, invalidClass: field.querySelector(".otp").classList.contains("otp--invalid"), active: document.activeElement.name };
      })()`);
      surfaceResults.push({ name: "enrol-password-breached", ...res });
      if (res.phase !== "filled") problems.push(`surface enrol-password-breached: phase ${res.phase}`);
      if (res.cells !== "333333") problems.push(`surface enrol-password-breached: cells ${res.cells}`);
      if (res.invalidClass) problems.push("surface enrol-password-breached: marked code invalid");
      if (!res.banner.some((b) => b.includes(COPY.en.passwordBreached))) problems.push(`surface enrol-password-breached: banner ${JSON.stringify(res.banner)}`);
      if (res.active !== "new-password") problems.push(`surface enrol-password-breached: focus ${res.active}`);
    }
  }

  const LOG_SPY = `(() => {
    if (window.__spy) return true;
    window.__spy = { logs: [] };
    for (const level of ["log", "info", "warn", "error", "debug"]) {
      const original = console[level].bind(console);
      console[level] = (...values) => {
        try { window.__spy.logs.push(values.map((v) => String(v)).join(" ")); } catch (error) { void error; }
        return original(...values);
      };
    }
    return true;
  })()`;
  privacy = [];
  const checkLeak = async (name, surface, code, originalClipboard) => {
    const data = await page.evaluate(`(async () => {
      const logs = window.__spy ? window.__spy.logs.join("\\n") : "";
      let clip = "";
      try { clip = await navigator.clipboard.readText(); } catch (error) { clip = "unreadable"; }
      return {
        logs, local: JSON.stringify(localStorage), session: JSON.stringify(sessionStorage),
        cookie: document.cookie, href: location.href, path: location.pathname, clip,
      };
    })()`);
    const digits = code.replace(/\D/g, "");
    const leaked = [];
    for (const [key, value] of Object.entries(data)) {
      if (key === "clip") continue;
      if (value.includes(code) || (digits !== "" && value.includes(digits))) leaked.push(`${key}:${value.slice(0, 80)}`);
    }
    privacy.push({ name, surface, code, originalClipboard, ...data, leaked });
    if (leaked.length > 0) problems.push(`privacy ${name}: code leaked to ${leaked.join(", ")}`);
    if (data.clip !== originalClipboard) problems.push(`privacy ${name}: clipboard changed from ${JSON.stringify(originalClipboard)} to ${JSON.stringify(data.clip)}`);
  };
  {
    const ready = await loadSignIn(page, "en", "light", 1440, 900);
    if (ready) {
      await page.evaluate(LOG_SPY);
      await setClipboard(page, "000000");
      await realClick(page, ".otp-paste");
      await waitPhase(page, "invalid_code", 3000);
      await checkLeak("signin-invalid", "/signin", "000000", "000000");
    }
  }
  {
    const ready = await loadSignIn(page, "en", "light", 1440, 900);
    if (ready) {
      await page.evaluate(LOG_SPY);
      await setClipboard(page, "222222");
      await realClick(page, ".otp-paste");
      await waitPhase(page, "network", 3000);
      await checkLeak("signin-network", "/signin", "222222", "222222");
    }
  }
  {
    const ready = await loadStepUp(page, "en", "light", 1440, 900);
    if (ready) {
      await page.evaluate(LOG_SPY);
      await setClipboard(page, "000000");
      await realClick(page, ".modal .otp-paste");
      await waitPhase(page, "invalid_code", 3000);
      await checkLeak("stepup-invalid", "/step-up", "000000", "000000");
    }
  }
  {
    const ready = await loadStepUp(page, "en", "light", 1440, 900);
    if (ready) {
      await page.evaluate(LOG_SPY);
      await setClipboard(page, "135 790");
      await realClick(page, ".modal .otp-paste");
      await sleep(800);
      await checkLeak("stepup-success", "/step-up", "135790", "135 790");
    }
  }
  {
    const ready = await loadEnrol(page, "en", "light", 1440, 900);
    if (ready) {
      await page.evaluate(LOG_SPY);
      await setInput(page, 'input[name="new-password"]', "Synthetic-password-1");
      await setInput(page, 'input[name="confirm-password"]', "Synthetic-password-1");
      await setClipboard(page, "000000");
      await realClick(page, ".otp-paste");
      await waitPhase(page, "invalid_code", 3000);
      await checkLeak("enrol-invalid", "/enrol", "000000", "000000");
    }
  }
  {
    const ready = await loadEnrol(page, "en", "light", 1440, 900);
    if (ready) {
      await page.evaluate(LOG_SPY);
      await setInput(page, 'input[name="new-password"]', "Synthetic-password-1");
      await setInput(page, 'input[name="confirm-password"]', "Synthetic-password-1");
      await setClipboard(page, "135790");
      await realClick(page, ".otp-paste");
      await sleep(900);
      await checkLeak("enrol-success", "/enrol", "135790", "135790");
    }
  }
  {
    const ready = await loadSignIn(page, "en", "light", 1440, 900);
    if (ready) {
      await page.evaluate(LOG_SPY);
      await setClipboard(page, "135790");
      await realClick(page, ".otp-paste");
      await sleep(900);
      await checkLeak("signin-success", "/signin", "135790", "135790");
    }
  }
  await restoreClipboard(page);

  // ------------------------------------------------------- 6. Accessibility
  a11y = [];
  for (const locale of ["ar", "en"]) {
    const copy = COPY[locale];
    const ready = await loadSignIn(page, locale, "light", 1440, 900);
    if (!ready) continue;
    const labels = await page.evaluate(`(() => {
      const field = document.querySelector(".otp-field");
      const group = field.querySelector(".otp");
      const label = field.querySelector(".otp-field__label");
      const cells = [...field.querySelectorAll(".otp__cell")];
      const status = field.querySelector(".otp-field__status");
      return {
        groupRole: group.getAttribute("role"),
        groupLabelledBy: group.getAttribute("aria-labelledby"),
        labelText: label.innerText.trim(),
        labelId: label.id,
        groupDescribedBy: group.getAttribute("aria-describedby"),
        statusId: status.id,
        cellLabels: cells.map((c) => c.getAttribute("aria-label")),
        cellDescribedBy: cells.map((c) => c.getAttribute("aria-describedby")),
        autocomplete: cells.map((c) => c.getAttribute("autocomplete")),
        dir: group.getAttribute("dir"),
        cellDir: cells.map((c) => c.getAttribute("dir")),
        fontVariant: cells.map((c) => getComputedStyle(c).fontVariantNumeric),
        pillAria: field.querySelector(".otp-paste").getAttribute("aria-label"),
        pillText: field.querySelector(".otp-paste__label").innerText.trim(),
      };
    })()`);
    a11y.push({ locale, checks: labels });
    if (labels.groupRole !== "group") problems.push(`a11y ${locale}: group role ${labels.groupRole}`);
    if (labels.groupLabelledBy !== labels.labelId) problems.push(`a11y ${locale}: group not labelled by label`);
    if (labels.groupDescribedBy !== labels.statusId) problems.push(`a11y ${locale}: group describedby ${labels.groupDescribedBy}`);
    if (labels.cellsLength === 0) void 0;
    if (labels.cellLabels.length !== 6) problems.push(`a11y ${locale}: ${labels.cellLabels.length} cells`);
    if (new Set(labels.cellLabels).size !== 6) problems.push(`a11y ${locale}: cell labels not unique`);
    if (!labels.cellLabels.every((l) => l && l.includes(labels.labelText))) problems.push(`a11y ${locale}: cell labels missing group label`);
    if (!labels.cellDescribedBy.every((v) => v === labels.statusId)) problems.push(`a11y ${locale}: cell describedby missing`);
    if (labels.autocomplete[0] !== "one-time-code") problems.push(`a11y ${locale}: first cell autocomplete ${labels.autocomplete[0]}`);
    if (labels.autocomplete.slice(1).some((v) => v === "one-time-code")) problems.push(`a11y ${locale}: repeated one-time-code ${JSON.stringify(labels.autocomplete)}`);
    if (labels.dir !== "ltr" || labels.cellDir.some((v) => v !== "ltr")) problems.push(`a11y ${locale}: OTP not LTR in ${locale}`);
    if (!labels.fontVariant.every((v) => v.includes("tabular-nums"))) problems.push(`a11y ${locale}: cells not tabular-nums ${JSON.stringify(labels.fontVariant)}`);
    if (labels.pillAria !== copy.pasteAria || labels.pillText !== copy.pill) problems.push(`a11y ${locale}: pill label mismatch`);

    // Tab order: pill -> cells -> primary action
    await page.evaluate(`document.querySelector(".otp-paste").focus()`);
    const order = [];
    for (let i = 0; i < 8; i += 1) {
      order.push(await page.evaluate(`(() => { const a = document.activeElement; return { cls: typeof a.className === "string" ? a.className : "", tag: a.tagName.toLowerCase(), text: (a.innerText || "").trim().slice(0, 20) }; })()`));
      await pressKey(page, "Tab");
    }
    a11y.push({ locale, tabOrder: order });
    const firstIsPill = await page.evaluate(`document.activeElement !== null`);
    void firstIsPill;
    if (!order[0].cls.includes("otp-paste")) problems.push(`a11y ${locale}: first focusable in OTP is ${JSON.stringify(order[0])}`);
    for (let i = 1; i <= 6; i += 1) {
      if (!order[i] || !order[i].cls.includes("otp__cell")) problems.push(`a11y ${locale}: tab position ${i} is ${JSON.stringify(order[i])}`);
    }
    if (!order[7] || !order[7].cls.includes("btn")) problems.push(`a11y ${locale}: after cells focus is ${JSON.stringify(order[7])}`);
  }

  // Focus ring on glass (sign-in) and modal (step-up) both themes and locales
  focusRings = [];
  const ringProbe = async (surface, theme, locale) => {
    await page.evaluate(`(() => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); })()`);
    let reachedPill = false;
    for (let i = 0; i < 14; i += 1) {
      await pressKey(page, "Tab");
      const cls = await page.evaluate(`typeof document.activeElement.className === "string" ? document.activeElement.className : ""`);
      if (cls.includes("otp-paste")) { reachedPill = true; break; }
    }
    const ring = await page.evaluate(`(() => {
      const pill = document.querySelector(".otp-paste");
      const face = document.querySelector(".otp-paste__face");
      const ps = getComputedStyle(face);
      const pillRing = { width: ps.outlineWidth, style: ps.outlineStyle, offset: ps.outlineOffset, color: ps.outlineColor, focused: document.activeElement === pill };
      return { pillRing };
    })()`);
    await pressKey(page, "Tab");
    const cellRing = await page.evaluate(`(() => {
      const cell = document.activeElement;
      const cs = getComputedStyle(cell);
      return { width: cs.outlineWidth, style: cs.outlineStyle, offset: cs.outlineOffset, color: cs.outlineColor, cls: cell.className, focusedIsCell: cell.classList.contains("otp__cell") };
    })()`);
    const record = { surface, theme, locale, reachedPill, pillRing: ring.pillRing, cellRing };
    focusRings.push(record);
    for (const [kind, r] of [["pill", record.pillRing], ["cell", cellRing]]) {
      if (r.style !== "solid" || r.width !== "2px" || r.offset !== "2px") {
        problems.push(`focus ring ${surface} ${theme}/${locale} ${kind}: ${JSON.stringify(r)}`);
      }
    }
    if (!reachedPill) problems.push(`focus ring ${surface} ${theme}/${locale}: keyboard tab did not reach paste pill`);
    if (!cellRing.focusedIsCell) problems.push(`focus ring ${surface} ${theme}/${locale}: next tab did not reach first cell (${cellRing.cls})`);
  };
  for (const theme of ["light", "dark"]) {
    for (const locale of ["en", "ar"]) {
      if (await loadSignIn(page, locale, theme, 1440, 900)) await ringProbe("signin", theme, locale);
      if (await loadStepUp(page, locale, theme, 1440, 900)) await ringProbe("stepup", theme, locale);
    }
  }
  function surfaceName(theme, locale) { return `${theme}/${locale}`; }
  // Keyboard operations (arrow/backspace/delete/home/end/overwrite/selection) in both locales
  keyboard = [];
  for (const locale of ["ar", "en"]) {
    const ready = await loadSignIn(page, locale, "light", 1440, 900);
    if (!ready) continue;
    await typeCellDigits(page, "123456", 0);
    // focus cell 3 (value 3) and check selection + overwrite
    await page.evaluate(`document.querySelectorAll(".otp__cell")[2].focus()`);
    const selection = await page.evaluate(`(() => { const c = document.querySelectorAll(".otp__cell")[2]; return { start: c.selectionStart, end: c.selectionEnd, value: c.value }; })()`);
    await pressKey(page, "9");
    const overwrite = await page.evaluate(`(() => ({ cells: [...document.querySelectorAll(".otp__cell")].map((c) => c.value).join(""), activeIndex: [...document.querySelectorAll(".otp__cell")].indexOf(document.activeElement) }))()`);
    await pressKey(page, "Backspace");
    const backspaceFilled = await page.evaluate(`(() => ({ cells: [...document.querySelectorAll(".otp__cell")].map((c) => c.value).join(""), activeIndex: [...document.querySelectorAll(".otp__cell")].indexOf(document.activeElement) }))()`);
    await pressKey(page, "Backspace");
    const backspaceEmpty = await page.evaluate(`(() => ({ cells: [...document.querySelectorAll(".otp__cell")].map((c) => c.value).join(""), activeIndex: [...document.querySelectorAll(".otp__cell")].indexOf(document.activeElement) }))()`);
    await pressKey(page, "Delete");
    const del = await page.evaluate(`(() => ({ cells: [...document.querySelectorAll(".otp__cell")].map((c) => c.value).join(""), activeIndex: [...document.querySelectorAll(".otp__cell")].indexOf(document.activeElement) }))()`);
    await pressKey(page, "Home");
    const home = await page.evaluate(`[...document.querySelectorAll(".otp__cell")].indexOf(document.activeElement)`);
    await pressKey(page, "End");
    const end = await page.evaluate(`[...document.querySelectorAll(".otp__cell")].indexOf(document.activeElement)`);
    await pressKey(page, "ArrowLeft");
    const left = await page.evaluate(`[...document.querySelectorAll(".otp__cell")].indexOf(document.activeElement)`);
    await pressKey(page, "ArrowRight");
    const right = await page.evaluate(`[...document.querySelectorAll(".otp__cell")].indexOf(document.activeElement)`);
    keyboard.push({ locale, selection, overwrite, backspaceFilled, backspaceEmpty, del, home, end, left, right });
    if (selection.start !== 0 || selection.end !== selection.value.length || selection.value !== "3") problems.push(`keyboard ${locale}: focus selection ${JSON.stringify(selection)}`);
    if (overwrite.cells !== "129456" || overwrite.activeIndex !== 3) problems.push(`keyboard ${locale}: overwrite ${JSON.stringify(overwrite)}`);
    if (backspaceFilled.cells !== "12956" || backspaceFilled.activeIndex !== 3) problems.push(`keyboard ${locale}: backspace filled ${JSON.stringify(backspaceFilled)}`);
    if (backspaceEmpty.cells !== "1256" || backspaceEmpty.activeIndex !== 2) problems.push(`keyboard ${locale}: backspace empty ${JSON.stringify(backspaceEmpty)}`);
    if (del.cells !== "1256" || del.activeIndex !== 2) problems.push(`keyboard ${locale}: delete ${JSON.stringify(del)}`);
    if (home !== 0 || end !== 5 || left !== 4 || right !== 5) problems.push(`keyboard ${locale}: navigation home=${home} end=${end} left=${left} right=${right}`);
  }

  // 200% zoom (1440 window -> 720 CSS layout viewport at dpr 2)
  zoom = [];
  for (const locale of ["ar", "en"]) {
    for (const surface of [
      { name: "/signin", load: () => loadSignIn(page, locale, "light", 720, 450) },
      { name: "/step-up", load: () => loadStepUp(page, locale, "light", 720, 450) },
      { name: "/enrol", load: () => loadEnrol(page, locale, "light", 720, 450).then((ok) => ok && fillEnrolValid(page)) },
    ]) {
      const ok = await surface.load();
      if (!ok) { problems.push(`zoom ${surface.name}/${locale}: surface missing`); continue; }
      const rec = await measureLayout(page);
      zoom.push({ surface: surface.name, locale, ...rec });
      if (rec.overflow > 0) problems.push(`zoom ${surface.name}/${locale}: overflow ${rec.overflow}`);
      if (rec.smallTargets.filter((t) => !t.cls.includes("otp__cell")).length > 0) problems.push(`zoom ${surface.name}/${locale}: small non-cell target`);
      if (locale === "en" && surface.name === "/signin") {
        const zoomShot = `zoom-200-${surface.name.slice(1)}.png`;
        await writeFile(join(SHOTS, zoomShot), await page.screenshot());
        shots.push(`usability/${zoomShot}`);
      }
    }
  }

  // Forced colors
  forcedColors = [];
  for (const locale of ["ar", "en"]) {
    await page.setViewport(1440, 900, { mobile: false });
    await page.setMedia([{ name: "forced-colors", value: "active" }]);
    nonce += 1;
    await page.load(`${BASE}/signin?r=${nonce}`, { theme: "light", locale });
    await page.waitFor('document.querySelector(\'input[name="email"]\') !== null');
    await installNet(page);
    await setInput(page, 'input[name="email"]', "owner.one@synth.invalid");
    await setInput(page, 'input[name="password"]', "synthetic-password-123");
    await realClick(page, 'form button[type="submit"]');
    await waitFor(page, 'document.querySelectorAll(".otp__cell").length === 6', 8000);
    await sleep(150);
    const fc = await page.evaluate(`(() => {
      const cell = document.querySelector(".otp__cell");
      const face = document.querySelector(".otp-paste__face");
      const status = document.querySelector(".otp-field__status");
      const cs = getComputedStyle(cell); const fs = getComputedStyle(face);
      return { cellBorder: cs.borderColor, cellBg: cs.backgroundColor, cellColor: cs.color, faceBorder: fs.borderColor, faceBg: fs.backgroundColor, faceColor: fs.color, statusColor: getComputedStyle(status.querySelector("p")).color };
    })()`);
    forcedColors.push({ locale, ...fc });
    await setClipboard(page, "000000");
    await realClick(page, ".otp-paste");
    await waitPhase(page, "invalid_code", 3000);
    const fcInvalid = await page.evaluate(`(() => { const field = document.querySelector(".otp-field"); return { phase: field.dataset.phase, status: field.querySelector(".otp-field__status").innerText.trim(), alert: field.querySelectorAll("[role=alert]").length }; })()`);
    forcedColors.push({ locale, state: "invalid_code", ...fcInvalid });
    if (fcInvalid.phase !== "invalid_code" || fcInvalid.alert !== 1) problems.push(`forced-colors ${locale}: invalid state lost`);
  }
  // restore normal media
  await page.setMedia([{ name: "prefers-color-scheme", value: "light" }]);

  // Reduced motion and normal motion evidence
  motion = [];
  for (const reduce of [false, true]) {
    await page.setViewport(1440, 900, { mobile: false });
    nonce += 1;
    await page.load(`${BASE}/signin?r=${nonce}`, { theme: "light", locale: "en" });
    await page.setMedia([
      { name: "prefers-color-scheme", value: "light" },
      { name: "prefers-reduced-motion", value: reduce ? "reduce" : "no-preference" },
    ]);
    await page.waitFor('document.querySelector(\'input[name="email"]\') !== null');
    await installNet(page);
    await setInput(page, 'input[name="email"]', "owner.one@synth.invalid");
    await setInput(page, 'input[name="password"]', "synthetic-password-123");
    await realClick(page, 'form button[type="submit"]');
    await waitFor(page, 'document.querySelectorAll(".otp__cell").length === 6', 8000);
    await sleep(150);
    await page.evaluate(`window.__delays.push({ match: "/admin/auth/confirm", method: "POST", ms: 650 })`);
    await setClipboard(page, "135790");
    await realClick(page, ".otp-paste");
    await waitPhase(page, "verifying", 2000);
    const during = await page.evaluate(`(() => document.getAnimations().map((a) => ({ name: a.animationName || a.transitionProperty || "", duration: Math.round(Number(a.effect.getTiming().duration) * 100) / 100, delay: Math.round(Number(a.effect.getTiming().delay) || 0), props: (a.effect.getKeyframes ? a.effect.getKeyframes() : []).flatMap((f) => Object.keys(f).filter((k) => !["offset","easing","composite","computedOffset"].includes(k))) })))()`);
    await waitPhase(page, "success", 3000);
    const successProbe = await page.evaluate(STATE_PROBE);
    motion.push({ mode: reduce ? "reduced" : "normal", duringVerifying: during, successPhase: successProbe.phase, successStatus: successProbe.status, successIcon: successProbe.pillIcon });
    if (reduce) {
      const transforms = during.filter((a) => a.props.includes("transform") && a.duration > 0.01 && a.name !== "spin");
      if (transforms.length > 0) problems.push(`reduced motion: ${JSON.stringify(transforms.slice(0, 3))}`);
      const cellAnimName = await page.evaluate(`(() => {
        const cell = document.querySelector(".otp__cell");
        const group = document.querySelector(".otp");
        const field = document.querySelector(".otp-field");
        cell.classList.add("otp__cell--enter");
        group.classList.add("otp--shake");
        const beforePhase = field.dataset.phase;
        field.dataset.phase = "success";
        const check = field.querySelector(".otp-paste__face svg");
        const values = {
          cell: getComputedStyle(cell).animationName,
          group: getComputedStyle(group).animationName,
          check: check ? getComputedStyle(check).animationName : "missing",
        };
        field.dataset.phase = beforePhase;
        cell.classList.remove("otp__cell--enter");
        group.classList.remove("otp--shake");
        return values;
      })()`);
      motion.push({ mode: "reduced-css", ...cellAnimName });
      if (cellAnimName.cell !== "none" || cellAnimName.group !== "none" || cellAnimName.check !== "none") {
        problems.push(`reduced motion: CSS animations not removed ${JSON.stringify(cellAnimName)}`);
      }
    } else {
      if (!during.some((a) => a.name === "otp-cell-in")) problems.push("motion normal: stagger animation not observed");
    }
    // invalid code motion / reduced state (loadSignIn resets media, so re-apply reduced motion)
    const ready2 = await loadSignIn(page, "en", "light", 1440, 900);
    if (ready2) {
      await page.setMedia([
        { name: "prefers-color-scheme", value: "light" },
        { name: "prefers-reduced-motion", value: reduce ? "reduce" : "no-preference" },
      ]);
      await page.evaluate(OBSERVE_SHAKE);
      await setClipboard(page, "000000");
      await realClick(page, ".otp-paste");
      await waitPhase(page, "invalid_code", 3000);
      const anims = await page.evaluate(`document.getAnimations().map((a) => ({ name: a.animationName || a.transitionProperty || "", duration: Math.round(Number(a.effect.getTiming().duration) * 1000) / 1000, props: (a.effect.getKeyframes ? a.effect.getKeyframes() : []).flatMap((f) => Object.keys(f).filter((k) => !["offset","easing","composite","computedOffset"].includes(k))) }))`);
      const probe = await page.evaluate(STATE_PROBE);
      motion.push({ mode: reduce ? "reduced" : "normal", invalidShakeSeen: probe.shakeSeen, invalidPhase: probe.phase, invalidStatus: probe.status, invalidFocusFirst: probe.activeIsFirstCell, invalidAnimations: anims });
      if (reduce) {
        if (probe.shakeSeen || anims.some((a) => a.name === "otp-shake")) problems.push("reduced motion: shake still ran");
        if (probe.status !== COPY.en.invalid) problems.push(`reduced motion: invalid status ${probe.status}`);
        if (!probe.activeIsFirstCell) problems.push("reduced motion: invalid focus not first cell");
      } else if (!probe.shakeSeen) {
        problems.push("motion normal: shake not observed");
      }
    }
  }

  await page.close();
} finally {
  await browser.close();
}

function fillEnrolValid(page) {
  return (async () => {
    await setInput(page, 'input[name="new-password"]', "Synthetic-password-1");
    await setInput(page, 'input[name="confirm-password"]', "Synthetic-password-1");
    return true;
  })();
}

const summary = {
  generatedBy: "tools/receipts/usability.mjs",
  base: BASE,
  dataLabel: "SYNTHETIC — stub /v1, no student data",
  layoutStates: 0,
  problems,
  notes,
  layout,
  parity,
  states: stateResults,
  reserve,
  parser: parserCases,
  parserKeyboard: parserKb,
  races,
  surfaces: surfaceResults,
  privacy,
  buttonSweep,
  topbar,
  a11y,
  focusRings,
  keyboard,
  zoom,
  forcedColors,
  motion,
  shots,
};
summary.layoutStates = summary.layout.length;
await mkdir(dirname(OUT), { recursive: true });
await mkdir(SHOTS, { recursive: true });
await writeFile(OUT, `${JSON.stringify(summary, null, 2)}\n`);
process.stdout.write(
  `usability: ${summary.layout.length} layout states, ${stateResults.length} state cells, ${parserCases.length + parserKb.length} parser cases, ${races.length} races, ${problems.length} failure(s)\n`,
);
for (const problem of problems) process.stdout.write(`  FAIL ${problem}\n`);
for (const note of notes.slice(0, 12)) process.stdout.write(`  note: ${note}\n`);
if (problems.length > 0) process.exit(1);