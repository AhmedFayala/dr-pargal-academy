/**
 * Receipt 7: paste-code affordance and narrow-layout overflow.
 *
 * Part A renders the BUILT admin against the synthetic stub for Students and Settings at
 * 320, 390 and 1440 px in both themes and languages and asserts zero horizontal overflow
 * (and the table / record-card / bottom-bar structure at each width).
 *
 * Part B exercises the six confirmation surfaces — /signin step 2, the step-up modal and
 * /enrol, in Arabic and English — and asserts: a Paste code button exists; an invalid
 * clipboard value shows the invalid message and fills nothing; a denied clipboard shows
 * the denial message; a valid six-digit clipboard value fills the cells; a refused code
 * shows the localized invalid-code error; and the probe code never reaches console,
 * localStorage, sessionStorage or cookies.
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
const WIDTHS = [320, 390, 1440];
const ROUTES = ["/students", "/settings"];

const COPY = {
  ar: {
    paste: "لصق الرمز",
    denied:
      "الوصول إلى الحافظة محظور. اسمح بالوصول إلى الحافظة لهذا الموقع، ثم أعد المحاولة أو أدخل الرمز يدوياً.",
    invalid: "لا تحتوي الحافظة على رمز من ستة أرقام.",
    invalidMfa: "رمز التأكيد غير صالح أو منتهي الصلاحية.",
    export: "تصدير CSV",
  },
  en: {
    paste: "Paste code",
    denied:
      "Clipboard access is blocked. Allow clipboard access for this site, then try again or enter the code manually.",
    invalid: "The clipboard does not contain a six-digit code.",
    invalidMfa: "The confirmation code is invalid or has expired.",
    export: "Export CSV",
  },
};

const VALID_CODE = "135790";
const INVALID_CODE = "000000";
const ENROL_TOKEN = "synthetic-enrolment-token-for-receipts-only-000001";

const OVERFLOW = `(() => {
  const cw = document.documentElement.clientWidth;
  const sw = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth);
  const offenders = [];
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    if (r.width <= 0 || r.height <= 0 || s.display === 'none' || s.visibility === 'hidden') continue;
    if (el.closest('.skip-link')) continue;
    if (r.right > cw + 0.5 || r.left < -0.5) {
      offenders.push({
        tag: el.tagName.toLowerCase(),
        cls: (typeof el.className === 'string' ? el.className : '').split(/\\s+/).filter(Boolean).slice(0, 3).join('.'),
        left: Math.round(r.left * 10) / 10,
        right: Math.round(r.right * 10) / 10,
        text: (el.innerText || el.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 40),
      });
    }
  }
  return {
    cw,
    sw,
    overflow: sw - cw,
    offenderCount: offenders.length,
    offenders: offenders.slice(0, 6),
    tablesVisible: [...document.querySelectorAll('table.table')].filter((t) => t.getBoundingClientRect().width > 0).length,
    recordCards: document.querySelectorAll('article.record').length,
    bottomBarVisible: (() => {
      const bar = document.querySelector('.bottombar');
      if (bar === null) return false;
      const r = bar.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(bar).display !== 'none';
    })(),
  };
})()`;

const STORE = `(() => ({
  local: JSON.stringify(localStorage),
  session: JSON.stringify(sessionStorage),
  cookie: document.cookie,
  logs: window.__spy ? window.__spy.logs.join("\\n") : "",
}))()`;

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

async function waitText(page, selector, expected, timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const text = await page.evaluate(
      `(() => { const el = document.querySelector(${JSON.stringify(selector)}); return el ? (el.textContent || '').trim() : null; })()`,
    );
    if (text === expected) return true;
    await sleep(80);
  }
  return false;
}

async function waitIncludes(page, selector, expected, timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const text = await page.evaluate(
      `(() => { const el = document.querySelector(${JSON.stringify(selector)}); return el ? (el.textContent || '').replace(/\\s+/g, ' ').trim() : ''; })()`,
    );
    if (text.includes(expected)) return true;
    await sleep(80);
  }
  return false;
}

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

async function cells(page, root = "") {
  return page.evaluate(`(() => {
    const scope = ${JSON.stringify(root)} === "" ? document : document.querySelector(${JSON.stringify(root)});
    if (!scope) return null;
    return [...scope.querySelectorAll(".otp__cell")].map((c) => c.value).join("");
  })()`);
}

async function pasteError(page, root = "") {
  return page.evaluate(`(() => {
    const scope = ${JSON.stringify(root)} === "" ? document : document.querySelector(${JSON.stringify(root)});
    const el = scope ? scope.querySelector(".otp__paste-error") : null;
    return el ? (el.textContent || "").trim() : null;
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

async function restoreClipboard(page) {
  return page.evaluate(`(() => {
    try { delete navigator.clipboard.readText; } catch { return false; }
    return true;
  })()`);
}

const browser = await launchChromium({ port: 9482 });
await mkdir(SHOTS, { recursive: true });
const results = [];
const pasteResults = [];
const problems = [];
const notes = [];
try {
  const page = await browser.newPage();
  try {
    await page.send("Emulation.setFocusEmulationEnabled", { enabled: true });
  } catch {
    /* focus emulation is best-effort; real clicks still focus the button */
  }
  try {
    await page.send("Browser.grantPermissions", {
      origin: BASE,
      permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"],
    });
  } catch {
    notes.push("clipboard permission grant failed; clipboard flows may be refused by the browser");
  }

  // ------------------------------------------------------------ Part A: layout
  for (const cell of CELLS) {
    await page.setMedia([{ name: "prefers-color-scheme", value: cell.theme }]);
    for (const width of WIDTHS) {
      await page.setViewport(width, 844);
      for (const route of ROUTES) {
        await page.load(`${BASE}${route}`, { theme: cell.theme, locale: cell.locale });
        await page.waitFor("document.querySelector('.shell') !== null", { timeoutMs: 20_000 });
        await sleep(250);
        const measure = await page.evaluate(OVERFLOW);
        const record = { route, width, ...cell, ...measure };
        results.push(record);
        const where = `${route} ${cell.locale}/${cell.theme}@${width}`;
        if (record.overflow > 0) problems.push(`${where}: horizontal overflow ${record.overflow}px`);
        if (record.offenderCount > 0) problems.push(`${where}: ${record.offenderCount} element(s) cross the viewport`);
        if (width < 768) {
          if (!record.bottomBarVisible) problems.push(`${where}: bottom bar missing`);
          if (record.tablesVisible > 0) problems.push(`${where}: a table is visible below 768px`);
          if (record.recordCards === 0) problems.push(`${where}: no record cards below 768px`);
        } else {
          if (record.bottomBarVisible) problems.push(`${where}: bottom bar visible at desktop width`);
          if (route === "/students" && record.tablesVisible !== 1) problems.push(`${where}: expected 1 table, found ${record.tablesVisible}`);
          if (route === "/settings" && record.tablesVisible < 1) problems.push(`${where}: no table at desktop width`);
          if (record.recordCards > 0) problems.push(`${where}: record cards at desktop width`);
        }
        if (record.offenderCount > 0) notes.push(`${where}: ${JSON.stringify(record.offenders.slice(0, 2))}`);
        if (width < 768 || (width === 1440 && cell.theme === "light")) {
          const file = `${route.slice(1)}-${cell.theme}-${cell.locale}-${width}.png`;
          await writeFile(join(SHOTS, file), await page.screenshot());
          record.screenshot = `usability/${file}`;
        }
      }
    }
  }

  // ----------------------------------------------------- Part B: paste flows
  const runOtpChecks = async (where, locale, scope) => {
    const copy = COPY[locale];
    const root = scope === "" ? "" : scope;
    const inScope = (selector) => (root === "" ? selector : `${root} ${selector}`);
    const record = { surface: where, locale, label: null, checks: {} };

    const button = await page.evaluate(`(() => {
      const root = ${JSON.stringify(root)};
      const scope = root === "" ? document : document.querySelector(root);
      const el = scope ? scope.querySelector(".otp__paste") : null;
      return el ? (el.textContent || "").replace(/\\s+/g, " ").trim() : null;
    })()`);
    record.label = button;
    if (button !== copy.paste) {
      problems.push(`${where}/${locale}: paste button is ${JSON.stringify(button)}, expected ${JSON.stringify(copy.paste)}`);
      return record;
    }

    await page.evaluate(LOG_SPY);

    // 1. Invalid clipboard content → clear message, nothing filled.
    await page.evaluate(`(() => { const scope = ${JSON.stringify(root)} === "" ? document : document.querySelector(${JSON.stringify(root)}); for (const c of scope.querySelectorAll(".otp__cell")) { c.value = ""; } return true; })()`);
    await setClipboard(page, "abc-123");
    await realClick(page, inScope(".otp__paste"));
    const invalidMessage = await waitText(page, inScope(".otp__paste-error"), copy.invalid);
    const afterInvalid = await cells(page, root);
    record.checks.invalidClipboard = { message: invalidMessage, cells: afterInvalid };
    if (!invalidMessage) problems.push(`${where}/${locale}: invalid clipboard message missing`);
    if (afterInvalid !== "") problems.push(`${where}/${locale}: invalid clipboard filled cells (${afterInvalid})`);

    // 2. Clipboard denial → clear denial message, nothing filled.
    if (await denyClipboard(page)) {
      await realClick(page, inScope(".otp__paste"));
      const deniedMessage = await waitText(page, inScope(".otp__paste-error"), copy.denied);
      const afterDenied = await cells(page, root);
      record.checks.deniedClipboard = { message: deniedMessage, cells: afterDenied };
      if (!deniedMessage) problems.push(`${where}/${locale}: clipboard denial message missing`);
      if (afterDenied !== "") problems.push(`${where}/${locale}: denied clipboard filled cells (${afterDenied})`);
      await restoreClipboard(page);
    } else {
      problems.push(`${where}/${locale}: could not install clipboard denial probe`);
    }

    // 3. Valid six-digit code → fills directly and clears the error.
    const wrote = await setClipboard(page, VALID_CODE);
    if (!wrote) problems.push(`${where}/${locale}: could not write the probe clipboard`);
    await realClick(page, inScope(".otp__paste"));
    const filled = await (async () => {
      const deadline = Date.now() + 4000;
      while (Date.now() < deadline) {
        const value = await cells(page, root);
        if (value === VALID_CODE) return value;
        await sleep(80);
      }
      return cells(page, root);
    })();
    const errorAfterValid = await pasteError(page, root);
    record.checks.validPaste = { cells: filled, pasteError: errorAfterValid };
    if (filled !== VALID_CODE) problems.push(`${where}/${locale}: valid paste filled ${JSON.stringify(filled)}`);
    if (errorAfterValid !== null) problems.push(`${where}/${locale}: paste error remained after a valid paste`);

    // 4. Refused code → localized error, cells cleared (sign-in and step-up).
    if (where !== "/enrol") {
      await setClipboard(page, INVALID_CODE);
      await realClick(page, inScope(".otp__paste"));
      const deadline = Date.now() + 3000;
      while (Date.now() < deadline) {
        if ((await cells(page, root)) === INVALID_CODE) break;
        await sleep(80);
      }
      if (scope === "") {
        await realClick(page, 'form button[type="submit"]');
      } else {
        await realClick(page, `${scope} .modal__footer button[type="submit"]`);
      }
      const errorShown = await waitIncludes(page, scope === "" ? "body" : scope, copy.invalidMfa);
      const cleared = await (async () => {
        const wait = Date.now() + 3000;
        while (Date.now() < wait) {
          const value = await cells(page, root);
          if (value === "") return "";
          await sleep(80);
        }
        return cells(page, root);
      })();
      record.checks.invalidCode = { message: errorShown, cells: cleared };
      if (!errorShown) problems.push(`${where}/${locale}: invalid-code error message missing`);
      if (cleared !== "") problems.push(`${where}/${locale}: refused code was not cleared (${cleared})`);
    }

    const store = await page.evaluate(STORE);
    const leaked = [VALID_CODE, INVALID_CODE].filter(
      (code) => store.logs.includes(code) || store.local.includes(code) || store.session.includes(code) || store.cookie.includes(code),
    );
    record.checks.noLogOrStore = { leaked, logs: store.logs.length };
    if (leaked.length > 0) problems.push(`${where}/${locale}: probe code reached log/storage: ${leaked.join(", ")}`);
    if (page.consoleErrors.length > 0) {
      notes.push(`${where}/${locale}: console errors observed (expected for the refusal flow only): ${JSON.stringify(page.consoleErrors.slice(0, 2))}`);
    }
    return record;
  };

  for (const locale of ["ar", "en"]) {
    const copy = COPY[locale];

    // /signin step 2
    await page.setViewport(1440, 900);
    await page.load(`${BASE}/signin`, { theme: "light", locale });
    await page.waitFor('document.querySelector(\'input[name="email"]\') !== null', { timeoutMs: 15_000 });
    await setInput(page, 'input[name="email"]', "owner.one@synth.invalid");
    await setInput(page, 'input[name="password"]', "synthetic-password-123");
    await realClick(page, 'form button[type="submit"]');
    await page.waitFor('document.querySelectorAll(".otp__cell").length === 6', { timeoutMs: 15_000 });
    await sleep(200);
    pasteResults.push(await runOtpChecks("/signin", locale, ""));
    await writeFile(join(SHOTS, `signin-step2-${locale}.png`), await page.screenshot());

    // /reports export → step-up modal
    await page.load(`${BASE}/reports`, { theme: "light", locale });
    await page.waitFor('document.querySelector(".page__header") !== null', { timeoutMs: 15_000 });
    await sleep(250);
    if (!(await clickByText(page, copy.export))) {
      problems.push(`/step-up/${locale}: export button ${JSON.stringify(copy.export)} not found`);
    } else {
      await page.waitFor('document.querySelector(".modal .otp__cell") !== null', { timeoutMs: 8000 });
      await sleep(200);
      pasteResults.push(await runOtpChecks("/step-up", locale, ".modal"));
      await writeFile(join(SHOTS, `stepup-${locale}.png`), await page.screenshot());
    }

    // /enrol (begin returns a synthetic otpauth URI from the stub)
    await page.load(`${BASE}/enrol#${ENROL_TOKEN}`, { theme: "light", locale });
    await page.waitFor('document.querySelectorAll(".otp__cell").length === 6', { timeoutMs: 15_000 });
    await sleep(200);
    pasteResults.push(await runOtpChecks("/enrol", locale, ""));
    await writeFile(join(SHOTS, `enrol-${locale}.png`), await page.screenshot());

    // /enrol invalid-code submission
    await setClipboard(page, INVALID_CODE);
    await realClick(page, ".otp__paste");
    const waitCells = Date.now() + 3000;
    while (Date.now() < waitCells && (await cells(page, "")) !== INVALID_CODE) await sleep(80);
    await setInput(page, 'input[name="new-password"]', "Synthetic-password-12345");
    await setInput(page, 'input[name="confirm-password"]', "Synthetic-password-12345");
    await realClick(page, 'form button[type="submit"]');
    const enrolError = await waitIncludes(page, "body", copy.invalidMfa);
    if (!enrolError) problems.push(`/enrol/${locale}: invalid-code error message missing`);
    const enrolRecord = pasteResults.find((item) => item.surface === "/enrol" && item.locale === locale);
    if (enrolRecord) enrolRecord.checks.invalidCode = { message: enrolError };
  }

  await page.close();
} finally {
  await browser.close();
}

const summary = {
  generatedBy: "tools/receipts/usability.mjs",
  base: BASE,
  dataLabel: "SYNTHETIC — stub /v1, no student data",
  responsiveStates: results.length,
  pasteSurfaces: pasteResults.length,
  problems,
  notes,
  results,
  pasteResults,
};
await mkdir(dirname(OUT), { recursive: true });
await mkdir(SHOTS, { recursive: true });
await writeFile(OUT, JSON.stringify(summary, null, 2));
process.stdout.write(`usability: ${results.length} layout states, ${pasteResults.length} paste surfaces, ${problems.length} failure(s)\n`);
for (const problem of problems) process.stdout.write(`  FAIL ${problem}\n`);
for (const note of notes) process.stdout.write(`  note: ${note}\n`);
if (problems.length > 0) process.exit(1);
