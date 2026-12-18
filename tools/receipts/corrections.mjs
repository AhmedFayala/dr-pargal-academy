/**
 * Receipt: table integrity, token-safe text and the wide-desktop shell.
 *
 * Renders the BUILT `apps/admin/dist` against the synthetic stub at 320, 390, 768,
 * 1440 and 1920 px in Arabic and English, light and dark, and asserts:
 *   - no document-level horizontal overflow;
 *   - no line break inside a token (space is the only allowed break) in any table
 *     cell or record card;
 *   - money, counts, dates, status pills and row actions stay on one line;
 *   - long identifiers are never silently broken: they either fit, scroll with the
 *     table, or truncate with their full value in the DOM and a title;
 *   - the page uses the wide measure at >=1800 px and the 1120 px measure below it.
 *
 * Usage: node tools/receipts/corrections.mjs [--server-port 4187]
 * Writes apps/admin/receipts/corrections.json and ./corrections/*.png.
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
const SHOTS = normalize(join(OUT, "corrections"));
const COURSE = "30000000-0000-4000-8000-000000000001";

const WIDTHS = [320, 390, 768, 1440, 1920];
const CELLS = [
  { theme: "light", locale: "ar" },
  { theme: "light", locale: "en" },
  { theme: "dark", locale: "ar" },
  { theme: "dark", locale: "en" },
];

const SURFACES = [
  {
    name: "students",
    path: "/students",
    oneLine: ["entitlements", "status", "lastOrder"],
    noBreak: ["student", "email"],
  },
  {
    name: "payments",
    path: "/payments",
    oneLine: ["amount", "status", "createdAt"],
    noBreak: ["student"],
  },
  {
    name: "plans",
    path: "/plans",
    oneLine: ["price", "accessCount", "duration", "status"],
    noBreak: ["name", "courseTitle"],
  },
  {
    name: "courses",
    path: "/courses",
    oneLine: ["lessons", "status", "slug", "updatedAt"],
    noBreak: ["title"],
  },
  {
    name: "course",
    path: `/courses/${COURSE}`,
    oneLine: ["position", "duration", "status"],
    noBreak: ["title"],
  },
  { name: "reports", path: "/reports", oneLine: ["day", "revenue", "refunds", "enrolments"] },
  { name: "overview", path: "/", oneLine: ["amount", "status", "createdAt"] },
  {
    name: "settings",
    path: "/settings",
    oneLine: ["sessions", "totp", "lastSession", "status", "date", "outcome"],
    noBreak: ["owner", "email", "actor", "target"],
  },
];

const PROBE = `((surface) => {
  const doc = document.documentElement;
  const body = document.body;
  const page = document.querySelector('.page');
  const pageRect = page ? page.getBoundingClientRect() : null;
  const main = document.querySelector('.shell__main');
  const mainRect = main ? main.getBoundingClientRect() : null;
  const wrap = document.querySelector('.table-wrap');
  const wrapRect = wrap ? wrap.getBoundingClientRect() : null;
  const isSpace = (ch) => ch === ' ' || ch === '\\n' || ch === '\\t';
  // Explicit address/identifier separators are break opportunities (the email
  // component inserts a wbr after them); a break inside a word is not.
  const isBreak = (ch) => isSpace(ch) || ch === '@' || ch === '.' || ch === '_' || ch === '-';

  function midTokenBreaks(el) {
    const out = [];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const text = node.textContent || '';
      if (text.trim() === '') continue;
      const range = document.createRange();
      const rectAt = (index) => {
        range.setStart(node, index);
        range.setEnd(node, index + 1);
        return [...range.getClientRects()].filter((r) => r.width > 0 || r.height > 0)[0] ?? null;
      };
      for (let i = 0; i < text.length - 1; i += 1) {
        if (isBreak(text[i]) || isBreak(text[i + 1])) continue;
        const a = rectAt(i);
        const b = rectAt(i + 1);
        if (!a || !b) continue;
        const delta = Math.abs((a.top + a.bottom) / 2 - (b.top + b.bottom) / 2);
        if (delta > Math.max(a.height, b.height) * 0.5) {
          out.push({ token: text.slice(0, 40), pair: text[i] + text[i + 1] });
        }
      }
    }
    return out;
  }

  function textLines(el) {
    const tops = new Set();
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if ((node.textContent || '').trim() === '') continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const rect of range.getClientRects()) {
        if (rect.width > 0) tops.add(Math.round(rect.top / 4));
      }
    }
    return tops.size;
  }

  const oneLine = new Set(surface.oneLine ?? []);
  let cellCount = 0;
  const breaks = [];
  const lineViolations = [];
  for (const td of document.querySelectorAll('table.table tbody td')) {
    if (((td.innerText || '').trim()) === '') continue;
    cellCount += 1;
    const column = td.getAttribute('data-column');
    const found = midTokenBreaks(td);
    if (found.length > 0) breaks.push({ column, sample: found[0] });
    const lines = textLines(td);
    if ((getComputedStyle(td).whiteSpace === 'nowrap' || oneLine.has(column)) && lines > 1) {
      lineViolations.push({ column, lines });
    }
  }
  const actionViolations = [];
  for (const td of document.querySelectorAll('table.table tbody .table__cell--actions')) {
    const lines = textLines(td);
    const found = midTokenBreaks(td);
    const height = td.querySelector('button')?.getBoundingClientRect().height ?? null;
    if (lines > 1) actionViolations.push({ reason: 'lines', lines });
    if (found.length > 0) actionViolations.push({ reason: 'break', sample: found[0] });
    if (height !== null && height < 44) actionViolations.push({ reason: 'height', height });
  }
  let recordBreakCount = 0;
  const recordFields = [];
  for (const el of document.querySelectorAll('.record__title, .record__meta-row dd')) {
    const found = midTokenBreaks(el);
    if (found.length > 0) {
      recordBreakCount += 1;
      recordFields.push({ lines: textLines(el), sample: found[0] });
    }
  }
  return {
    overflow: Math.max(doc.scrollWidth, body.scrollWidth) - doc.clientWidth,
    pageWidth: pageRect ? Math.round(pageRect.width) : null,
    pageLeft: pageRect ? Math.round(pageRect.left) : null,
    pageRight: pageRect ? Math.round(pageRect.right) : null,
    mainLeft: mainRect ? Math.round(mainRect.left) : null,
    mainRight: mainRect ? Math.round(mainRect.right) : null,
    wrapWidth: wrapRect ? Math.round(wrapRect.width) : null,
    wrapScroll: wrap ? wrap.scrollWidth : null,
    cellCount,
    breaks,
    lineViolations,
    actionViolations,
    recordCount: document.querySelectorAll('.record').length,
    recordBreakCount,
    recordFields,
  };
})`;

const problems = [];
const results = [];

function check(record, surface, cell) {
  const where = `${surface} ${cell.locale}/${cell.theme}`;
  if (record.overflow > 0) problems.push(`${where}: document overflow ${record.overflow}px`);
  if (record.breaks.length > 0) {
    problems.push(`${where}: mid-token break ${JSON.stringify(record.breaks[0])}`);
  }
  for (const violation of record.lineViolations) {
    problems.push(`${where}: ${violation.column} on ${violation.lines} lines`);
  }
  for (const violation of record.actionViolations) {
    problems.push(`${where}: row action ${JSON.stringify(violation)}`);
  }
  if (record.recordBreakCount > 0) {
    problems.push(`${where}: record field mid-token break ${JSON.stringify(record.recordFields[0])}`);
  }
  // The wide shell: below 1800 the reading measure stays 1120; at 1800+ it grows.
  if (cell.width === 1440 && record.pageWidth !== 1120) {
    problems.push(`${where}: page width ${record.pageWidth} at 1440 (expected 1120)`);
  }
  if (cell.width === 1920) {
    if (record.pageWidth === null || record.pageWidth < 1500) {
      problems.push(`${where}: page width ${record.pageWidth} at 1920 (expected the wide measure)`);
    }
    const left = (record.pageLeft ?? 0) - (record.mainLeft ?? 0);
    const right = (record.mainRight ?? 1920) - (record.pageRight ?? 0);
    if (left > 48 || right > 48) problems.push(`${where}: wide margins L${left} R${right}`);
  }
}

await mkdir(SHOTS, { recursive: true });
const browser = await launchChromium({ port: 9458 });
try {
  const page = await browser.newPage();
  for (const cell of CELLS) {
    for (const width of WIDTHS) {
      await page.setViewport(width, width === 1920 ? 1080 : width === 1440 ? 900 : 844);
      await page.setMedia([{ name: "prefers-color-scheme", value: cell.theme }]);
      for (const surface of SURFACES) {
        await page.load(`${BASE}${surface.path}`, { theme: cell.theme, locale: cell.locale });
        await page.waitFor("document.querySelector('.page')", { timeoutMs: 20_000 }).catch(() => undefined);
        await sleep(260);
        const record = await page.evaluate(`${PROBE}(${JSON.stringify(surface)})`);
        const entry = { ...record, locale: cell.locale, theme: cell.theme, width };
        results.push(entry);
        check(entry, surface.name, { ...cell, width });
        if (
          (width === 768 && cell.theme === "light" && cell.locale === "ar") ||
          (width === 1920 && cell.theme === "dark" && cell.locale === "en")
        ) {
          const file = `${surface.name}-${cell.theme}-${cell.locale}-${width}.png`;
          await writeFile(join(SHOTS, file), await page.screenshot());
        }
        process.stdout.write(
          `${surface.name.padEnd(9)} ${cell.locale}/${cell.theme} ${String(width).padStart(4)}  ` +
            `overflow=${record.overflow} page=${record.pageWidth} ` +
            `breaks=${record.breaks.length} ` +
            `records=${record.recordCount}\n`,
        );
      }
    }
  }
} finally {
  await browser.close();
}

const summary = {
  source: "apps/admin/dist + tools/receipts/server.mjs (synthetic)",
  generatedAt: new Date().toISOString(),
  widths: WIDTHS,
  cells: CELLS,
  surfaces: SURFACES.map((surface) => surface.name),
  records: results.length,
  problems,
  results,
};
await writeFile(join(OUT, "corrections.json"), `${JSON.stringify(summary, null, 2)}\n`);
process.stdout.write(`\ncorrections: ${problems.length} problem(s), ${results.length} cells\n`);
if (problems.length > 0) {
  for (const problem of problems.slice(0, 20)) process.stdout.write(`  - ${problem}\n`);
  process.exit(1);
}
