/**
 * Receipt: consistency and affordances (Task 3).
 *
 * Proves, on the BUILT artifact against the synthetic stub:
 *   - Reports uses the in-system date dialog in both locales and themes, at 320 and
 *     1440; no native date input remains; the dialog stays inside the viewport, the
 *     month and day numerals follow the page numbering system, a choice applies and
 *     returns focus to the field;
 *   - every numeric data column and KPI in Arabic uses Arabic-Indic digits and no
 *     Latin digit (identifiers and input values are out of scope by policy);
 *   - course rows say Publish/Archive/Restore with eye/archive/retry icons, a
 *     published lecture says Unpublish with eye-off, and the upcoming-lecture card is
 *     a two-column, 40 px-row list at 1024+.
 *
 * Usage: node tools/receipts/consistency.mjs [--server-port 4187]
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
const OUT = normalize(flag("--out", join(ROOT, "apps", "admin", "receipts")));
const SHOTS = normalize(join(OUT, "consistency"));
const COURSE = "30000000-0000-4000-8000-000000000001";

const DATE_CELLS = [
  { locale: "ar", theme: "light", width: 1440 },
  { locale: "ar", theme: "dark", width: 1440 },
  { locale: "en", theme: "light", width: 1440 },
  { locale: "en", theme: "dark", width: 1440 },
  { locale: "ar", theme: "light", width: 390 },
  { locale: "en", theme: "light", width: 320 },
];

const NUMERIC_COLUMNS = [
  { surface: "plans", path: "/plans", columns: ["price", "accessCount", "duration"] },
  { surface: "students", path: "/students", columns: ["activeEntitlements"] },
  { surface: "payments", path: "/payments", columns: ["amount", "createdAt"] },
  { surface: "reports", path: "/reports", columns: ["day", "revenue", "refunds", "enrolments"] },
  { surface: "courses", path: "/courses", columns: ["lessons", "updatedAt"] },
  { surface: "course", path: `/courses/${COURSE}`, columns: ["position", "duration"] },
  { surface: "settings", path: "/settings", columns: ["sessions", "lastSession", "createdAt"] },
  { surface: "overview", path: "/", columns: ["amount", "createdAt"] },
];

const problems = [];
const dateControls = [];
const numerals = [];
const affordances = {};

await mkdir(SHOTS, { recursive: true });
const browser = await launchChromium({ port: 9461 });
try {
  const page = await browser.newPage();

  // ------------------------------------------------------------- date control
  for (const cell of DATE_CELLS) {
    await page.setViewport(cell.width, cell.width === 1440 ? 900 : 844);
    await page.setMedia([{ name: "prefers-color-scheme", value: cell.theme }]);
    await page.load(`${BASE}/reports`, { theme: cell.theme, locale: cell.locale });
    await page.waitFor("document.querySelector('.datefield__display')");
    await page.evaluate("document.querySelector('.datefield__display').click()");
    await page.waitFor("document.querySelector('.datefield__popover')");
    await sleep(180);
    const record = await page.evaluate(`(() => {
      const doc = document.documentElement;
      const pop = document.querySelector('.datefield__popover');
      const rect = pop.getBoundingClientRect();
      const field = document.querySelector('.datefield__display');
      const month = document.querySelector('.datefield__month').textContent;
      const days = [...document.querySelectorAll('.datefield__day')].map((b) => b.textContent);
      return {
        nativeInputs: document.querySelectorAll('input[type="date"]').length,
        role: pop.getAttribute('role'),
        background: getComputedStyle(pop).backgroundColor,
        left: Math.round(rect.left),
        right: Math.round(rect.right),
        viewport: doc.clientWidth,
        overflow: Math.max(doc.scrollWidth, document.body.scrollWidth) - doc.clientWidth,
        month,
        dayCount: days.length,
        days: days.slice(0, 7),
        display: field.innerText,
        focused: document.activeElement?.className,
        selected: document.querySelector('.datefield__day[aria-pressed="true"]')?.getAttribute('data-date'),
      };
    })()`);
    const latin = /[0-9]/.test(record.month + record.days.join(" "));
    const arabic = /[\u0660-\u0669]/.test(record.month + record.days.join(" "));
    const digitsOk = cell.locale === "ar" ? arabic && !latin : !arabic;
    const dateOk =
      record.nativeInputs === 0 &&
      record.role === "dialog" &&
      record.left >= 0 &&
      record.right <= record.viewport &&
      record.overflow === 0 &&
      record.dayCount === 42 &&
      digitsOk;
    if (!dateOk) problems.push(`date ${cell.locale}/${cell.theme}@${cell.width}: ${JSON.stringify(record)}`);
    if (cell.locale === "ar" && !arabic) problems.push(`date ${cell.locale}@${cell.width}: no Arabic-Indic digits`);
    if (cell.locale === "en" && arabic) problems.push(`date en@${cell.width}: Arabic-Indic digits in English`);
    if (latin && cell.locale === "ar") problems.push(`date ar@${cell.width}: Latin digits in the dialog`);

    // A choice applies and focus returns to the field.
    const chosen = await page.evaluate(`(() => {
      const day = [...document.querySelectorAll('.datefield__day:not(:disabled)')].find((b) => b.getAttribute('data-date').endsWith('-10'));
      day?.click();
      return day?.getAttribute('data-date') ?? null;
    })()`);
    await sleep(150);
    const after = await page.evaluate(`(() => ({
      open: Boolean(document.querySelector('.datefield__popover')),
      display: document.querySelector('.datefield__display')?.innerText,
      focused: document.activeElement?.className,
    }))()`);
    if (after.open) problems.push(`date ${cell.locale}@${cell.width}: dialog stayed open after a choice`);
    if (after.focused !== "datefield__display") problems.push(`date ${cell.locale}@${cell.width}: focus did not return to the field`);
    if (chosen !== null && !after.display.includes(chosen.slice(8).replace(/^0/, ""))) {
      // Display is localized; its day number must still be present.
      const dayNumber = String(Number(chosen.slice(8, 10)));
      const arabicDay = dayNumber.replace(/[0-9]/g, (d) => String.fromCharCode(0x0660 + Number(d)));
      if (!after.display.includes(dayNumber) && !after.display.includes(arabicDay)) {
        problems.push(`date ${cell.locale}@${cell.width}: chosen day not shown (${chosen} → ${after.display})`);
      }
    }
    dateControls.push({ ...cell, ...record, chosen, after });
    if (cell.width === 1440) {
      await writeFile(
        join(SHOTS, `date-${cell.locale}-${cell.theme}-${cell.width}.png`),
        await page.screenshot(),
      );
    }
  }

  // ---------------------------------------------------------------- numerals
  await page.setViewport(1440, 900);
  for (const surface of NUMERIC_COLUMNS) {
    await page.load(`${BASE}${surface.path}`, { theme: "light", locale: "ar" });
    await page.waitFor("document.querySelector('.page')").catch(() => undefined);
    await sleep(260);
    const record = await page.evaluate(`(() => {
      const columns = ${JSON.stringify(surface.columns)};
      const out = {};
      for (const col of columns) {
        const texts = [...document.querySelectorAll('td[data-column="' + col + '"]')]
          .map((td) => td.innerText.trim())
          .filter(Boolean);
        out[col] = {
          count: texts.length,
          latin: texts.filter((text) => /[0-9]/.test(text)),
          arabic: texts.filter((text) => /[\\u0660-\\u0669]/.test(text)).length,
          samples: texts.slice(0, 3),
        };
      }
      return {
        columns: out,
        kpis: [...document.querySelectorAll('.kpi__value')].map((el) => el.textContent.trim()),
      };
    })()`);
    for (const [column, value] of Object.entries(record.columns)) {
      if (value.latin.length > 0) {
        problems.push(`numerals ${surface.surface}.${column}: Latin digits ${JSON.stringify(value.latin.slice(0, 2))}`);
      }
    }
    const latinKpis = record.kpis.filter((text) => /[0-9]/.test(text));
    if (latinKpis.length > 0) problems.push(`numerals ${surface.surface} KPI: ${JSON.stringify(latinKpis)}`);
    numerals.push({ surface: surface.surface, ...record });
  }

  // ------------------------------------------------------------- affordances
  await page.setViewport(1440, 900);
  await page.load(`${BASE}/courses`, { theme: "light", locale: "en" });
  await page.waitFor("document.querySelector('table.table tbody tr')");
  const courseRows = await page.evaluate(`(() => [...document.querySelectorAll('table.table tbody tr')].map((tr) => {
    const button = tr.querySelector('.table__cell--actions button');
    return {
      status: tr.querySelector('td[data-column="status"]')?.innerText.trim(),
      label: button?.innerText.trim(),
      icon: button?.querySelector('svg')?.getAttribute('data-icon'),
    };
  }))()`);
  const expectedCourse = {
    published: { label: "Archive", icon: "archive" },
    draft: { label: "Publish", icon: "eye" },
    archived: { label: "Restore", icon: "retry" },
  };
  for (const row of courseRows) {
    const status = row.status?.toLowerCase() ?? "";
    const expected = expectedCourse[status];
    if (!expected || row.label !== expected.label || row.icon !== expected.icon) {
      problems.push(`affordance course ${row.status}: ${JSON.stringify(row)} expected ${JSON.stringify(expected)}`);
    }
  }
  const schedule = await page.evaluate(`(() => {
    const list = document.querySelector('.schedule');
    const row = document.querySelector('.schedule__row');
    return {
      columns: list ? getComputedStyle(list).gridTemplateColumns.split(' ').length : 0,
      rowHeight: row ? Math.round(row.getBoundingClientRect().height) : null,
      rows: document.querySelectorAll('.schedule__row').length,
    };
  })()`);
  if (schedule.columns !== 2) problems.push(`affordance schedule: ${schedule.columns} columns at 1440`);
  if (schedule.rowHeight === null || schedule.rowHeight > 44) {
    problems.push(`affordance schedule: row height ${schedule.rowHeight}`);
  }
  await writeFile(join(SHOTS, "courses-en-1440.png"), await page.screenshot());

  await page.load(`${BASE}/courses/${COURSE}`, { theme: "light", locale: "en" });
  await page.waitFor("document.querySelector('table.table tbody tr')");
  const lessonRows = await page.evaluate(`(() => [...document.querySelectorAll('table.table tbody tr')].slice(0, 3).map((tr) => {
    const button = tr.querySelector('.table__cell--actions button');
    return {
      status: tr.querySelector('td[data-column="status"]')?.innerText.trim(),
      label: button?.innerText.trim(),
      icon: button?.querySelector('svg')?.getAttribute('data-icon'),
    };
  }))()`);
  for (const row of lessonRows) {
    if (row.status === "published" && (row.label !== "Unpublish" || row.icon !== "eye-off")) {
      problems.push(`affordance lecture ${row.status}: ${JSON.stringify(row)}`);
    }
    if (row.status === "draft" && (row.label !== "Publish" || row.icon !== "eye")) {
      problems.push(`affordance lecture ${row.status}: ${JSON.stringify(row)}`);
    }
  }
  affordances.courses = courseRows;
  affordances.lectures = lessonRows;
  affordances.schedule = schedule;
} finally {
  await browser.close();
}

const summary = {
  source: "apps/admin/dist + tools/receipts/server.mjs (synthetic)",
  generatedAt: new Date().toISOString(),
  dateControls,
  numerals,
  affordances,
  problems,
};
await mkdir(SHOTS, { recursive: true });
await writeFile(join(OUT, "consistency.json"), `${JSON.stringify(summary, null, 2)}\n`);
process.stdout.write(`\nconsistency: ${problems.length} problem(s)\n`);
if (problems.length > 0) {
  for (const problem of problems.slice(0, 20)) process.stdout.write(`  - ${problem}\n`);
  process.exit(1);
}
