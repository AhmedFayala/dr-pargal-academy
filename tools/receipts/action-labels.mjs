/**
 * Receipt 8: table action labels stay on one line.
 *
 * Renders the BUILT admin against the synthetic stub and measures, for Students
 * (Grant), Plans (Edit) and Settings (Revoke sessions) in Arabic and English,
 * both themes and desktop/tablet widths:
 *   - every visible row-action button label occupies exactly one text line
 *     (Range.getClientRects() has one unique y position);
 *   - the button keeps the 48 px tap height (no wrapped growth);
 *   - the action cell is wide enough for the button plus its cell padding;
 *   - the table wrapper scrolls instead of the document when the table is wider
 *     than its card (document overflow stays 0).
 *
 * Usage: node tools/receipts/action-labels.mjs [--server-port 4187] [--out <json>]
 */
import { writeFile } from "node:fs/promises";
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
const OUT = normalize(flag("--out", join(ROOT, "apps", "admin", "receipts", "action-labels.json")));

const CELLS = [
  { theme: "light", locale: "ar" },
  { theme: "light", locale: "en" },
  { theme: "dark", locale: "ar" },
  { theme: "dark", locale: "en" },
];
const WIDTHS = [
  { width: 1440, height: 900, surface: "table" },
  { width: 768, height: 1024, surface: "table" },
  { width: 390, height: 844, surface: "card" },
];
const ROUTES = [
  { path: "/students", name: "students", button: { ar: "منح", en: "Grant" } },
  { path: "/plans", name: "plans", button: { ar: "تعديل", en: "Edit" } },
  { path: "/settings", name: "settings", button: { ar: "إبطال الجلسات", en: "Revoke sessions" } },
];

const MEASURE = `(() => {
  const round = (n) => Math.round(n * 10) / 10;
  const doc = document.documentElement;
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0;
  };
  const buttons = [...document.querySelectorAll('button')].filter((b) => {
    if (!visible(b)) return false;
    const row = b.closest('.table__cell--actions, .record__actions');
    return row !== null && b.querySelector('.btn__label') !== null;
  });
  const measured = buttons.map((btn) => {
    const label = btn.querySelector('.btn__label');
    const range = document.createRange();
    range.selectNodeContents(label);
    const rects = [...range.getClientRects()].map((r) => ({ x: round(r.x), y: round(r.y), w: round(r.width), h: round(r.height) }));
    const ys = [...new Set(rects.map((r) => r.y))];
    const br = btn.getBoundingClientRect();
    const cell = btn.closest('.table__cell--actions');
    const cellRect = cell ? cell.getBoundingClientRect() : null;
    const cellStyle = cell ? getComputedStyle(cell) : null;
    const actions = btn.closest('.row-actions');
    return {
      text: (label.textContent || '').trim(),
      lines: ys.length,
      labelRects: rects,
      button: { w: round(br.width), h: round(br.height), whiteSpace: getComputedStyle(btn).whiteSpace },
      cell: cellRect === null ? null : {
        w: round(cellRect.width),
        h: round(cellRect.height),
        paddingInline: cellStyle ? (cellStyle.paddingLeft + "/" + cellStyle.paddingRight) : null,
      },
      rowActionsWrap: actions ? getComputedStyle(actions).flexWrap : null,
    };
  });
  const visibleTables = [...document.querySelectorAll('table.table')].filter(visible);
  const firstTable = visibleTables[0] ?? null;
  return {
    overflow: Math.max(doc.scrollWidth, document.body.scrollWidth) - doc.clientWidth,
    viewport: { cw: doc.clientWidth, sw: Math.max(doc.scrollWidth, document.body.scrollWidth) },
    tableVisible: firstTable !== null,
    tableWrapper: firstTable === null ? null : {
      w: round(firstTable.parentElement.getBoundingClientRect().width),
      scrollW: firstTable.parentElement.scrollWidth,
    },
    recordCards: document.querySelectorAll('article.record').length,
    actions: measured,
  };
})()`;

const browser = await launchChromium({ port: 9484 });
const results = [];
const problems = [];
try {
  const page = await browser.newPage();
  for (const cell of CELLS) {
    await page.setMedia([{ name: "prefers-color-scheme", value: cell.theme }]);
    for (const vp of WIDTHS) {
      await page.setViewport(vp.width, vp.height);
      for (const route of ROUTES) {
        await page.load(`${BASE}${route.path}`, { theme: cell.theme, locale: cell.locale });
        await page.waitFor("document.querySelector('.shell') !== null", { timeoutMs: 20_000 });
        await sleep(220);
        const measured = await page.evaluate(MEASURE);
        const record = {
          route: route.path,
          surface: vp.surface,
          width: vp.width,
          ...cell,
          expectedButton: route.button[cell.locale],
          ...measured,
        };
        results.push(record);
        const where = `${route.path} ${cell.locale}/${cell.theme}@${vp.width}`;
        if (record.actions.length === 0) {
          problems.push(`${where}: no row-action button found`);
          continue;
        }
        for (const action of record.actions) {
          if (action.text !== route.button[cell.locale]) {
            problems.push(`${where}: action text ${JSON.stringify(action.text)} expected ${JSON.stringify(route.button[cell.locale])}`);
          }
          if (action.lines !== 1) problems.push(`${where}: ${JSON.stringify(action.text)} renders on ${action.lines} lines`);
          if (action.button.h > 49) problems.push(`${where}: ${JSON.stringify(action.text)} button height ${action.button.h} > 48`);
          if (action.button.whiteSpace !== "nowrap") problems.push(`${where}: button white-space is ${action.button.whiteSpace}`);
          if (action.cell !== null && action.cell.w + 0.5 < action.button.w + 40) {
            problems.push(`${where}: action cell ${action.cell.w} narrower than button ${action.button.w} + 40 padding`);
          }
          if (action.cell !== null && action.rowActionsWrap !== "nowrap") {
            problems.push(`${where}: row-actions flex-wrap is ${action.rowActionsWrap}`);
          }
        }
        if (record.overflow > 0) problems.push(`${where}: document overflow ${record.overflow}px`);
        if (vp.surface === "table" && !record.tableVisible) problems.push(`${where}: table not visible at ${vp.width}`);
        if (vp.surface === "card" && record.recordCards === 0) problems.push(`${where}: record cards missing`);
      }
    }
  }
  await page.close();
} finally {
  await browser.close();
}

const summary = {
  generatedBy: "tools/receipts/action-labels.mjs",
  base: BASE,
  dataLabel: "SYNTHETIC — stub /v1, no student data",
  cells: CELLS,
  widths: WIDTHS.map((w) => w.width),
  states: results.length,
  problems,
  results,
};
await writeFile(OUT, `${JSON.stringify(summary, null, 2)}\n`);
process.stdout.write(`action-labels: ${results.length} states, ${problems.length} failure(s)\n`);
for (const problem of problems) process.stdout.write(`  FAIL ${problem}\n`);
if (problems.length > 0) process.exit(1);
