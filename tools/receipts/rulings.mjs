/**
 * Receipt 6 (supporting): the six rulings, read off the running build.
 *
 * Spec 0006 §5 acceptance item 1 and D1 §7's 36-component inventory are judged on the
 * rendered pages, not on the source. For all seven sections at 390 and 1440 this
 * records: the bottom bar (R-1), the fixed labelled action and its absence on
 * overview/reports/settings (R-6), the chart's left-to-right plot (R-2), the overview
 * composition (R-3), the centred sign-in card (R-4), and every element that paints the
 * bronze accent, by class and pseudo-element (R-5).
 *
 * Usage: node tools/receipts/rulings.mjs [--port 4187] [--json <path>] [--md <path>]
 */
import { writeFile } from "node:fs/promises";
import { join, normalize } from "node:path";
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
const OUT_JSON = normalize(flag("--json", join(ROOT, "apps", "admin", "receipts", "rulings.json")));
const OUT_MD = normalize(flag("--md", join(ROOT, "apps", "admin", "receipts", "rulings.md")));

const SECTIONS = [
  { id: "overview", path: "/", ar: "نظرة عامة", en: "Overview" },
  { id: "students", path: "/students", ar: "الطلاب", en: "Students" },
  { id: "payments", path: "/payments", ar: "المدفوعات", en: "Payments" },
  { id: "courses", path: "/courses", ar: "الكورسات والمحاضرات", en: "Courses & lectures" },
  { id: "plans", path: "/plans", ar: "الاشتراكات والخطط", en: "Subscriptions & plans" },
  { id: "reports", path: "/reports", ar: "التقارير", en: "Reports" },
  { id: "settings", path: "/settings", ar: "الإعدادات", en: "Settings" },
];

/** R-6: the fixed action exists on exactly these four sections. */
const FIXED_ACTION_SECTIONS = new Set(["students", "payments", "courses", "plans"]);
/** R-5: the four bronze surfaces, by the class that paints them. */
const BRONZE_ALLOWED = new Set([
  "brand__mark", // the arch mark
  "nav-item__indicator", // the 3 px active-navigation bar
  "nav__indicator",
  "nav-item__bar",
  "bottombar__indicator", // R-1 reuses the active-navigation rule
  "page-header__rule", // the 14 px section rule above an eyebrow
  "chart__swatch--previous", // legend chip for the previous-period series
  "chart__line--previous",
]);

const PROBE = `(() => {
  const accent = getComputedStyle(document.documentElement).getPropertyValue('--c-accent').trim();
  const toRgb = (value) => {
    const probe = document.createElement('span');
    probe.style.color = value;
    document.body.appendChild(probe);
    const rgb = getComputedStyle(probe).color;
    probe.remove();
    return rgb;
  };
  const accentRgb = toRgb(accent);
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    const s = getComputedStyle(el);
    if (s.visibility === 'hidden' || s.display === 'none' || Number(s.opacity) <= 0) return false;
    return typeof el.checkVisibility === 'function' ? el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) : true;
  };
  const dialogs = document.querySelectorAll('.fixed-action');
  const fixed = [...dialogs].filter(visible).map((el) => ({ label: el.innerText.trim(), rect: (() => { const r = el.getBoundingClientRect(); return { top: Math.round(r.top), height: Math.round(r.height) }; })() }));
  const bottombar = document.querySelector('.bottombar');
  const plot = document.querySelector('.chart__plot');
  const h1 = document.querySelector('h1');
  const headerAction = document.querySelector('.page__header .btn, .page__header .icon-btn');
  const bronze = [];
  for (const el of document.querySelectorAll('body *')) {
    const classes = (typeof el.className === 'string' ? el.className : '').split(/\\s+/).filter(Boolean);
    const s = getComputedStyle(el);
    // color inherits and border-*-color defaults to currentColor: only an element
    // that SETS the accent is a bronze surface, so an inherited value is skipped.
    const parentColour = el.parentElement === null ? null : getComputedStyle(el.parentElement).color;
    const setsColour = classes.length > 0 && s.color === accentRgb && s.color !== parentColour;
    const paintsBackground = s.backgroundColor === accentRgb;
    const drawsBorder = s.borderBottomColor === accentRgb && parseFloat(s.borderBottomWidth) > 0;
    if (setsColour) bronze.push({ classes: classes.slice(0, 3), property: 'color', text: (el.textContent || '').trim().slice(0, 24) });
    if (paintsBackground) bronze.push({ classes: classes.slice(0, 3), property: 'background-color', text: (el.textContent || '').trim().slice(0, 24) });
    if (drawsBorder) bronze.push({ classes: classes.slice(0, 3), property: 'border-bottom-color', text: (el.textContent || '').trim().slice(0, 24) });
    for (const pseudo of ['::before', '::after']) {
      const ps = getComputedStyle(el, pseudo);
      if (ps.content === 'none' || ps.content === 'normal') continue;
      if (ps.backgroundColor === accentRgb && ps.backgroundColor !== 'rgba(0, 0, 0, 0)') {
        bronze.push({ classes: classes.slice(0, 3), property: pseudo + ' background-color', text: (el.textContent || '').trim().slice(0, 24) });
      }
      if (ps.borderBottomColor === accentRgb && parseFloat(ps.borderBottomWidth) > 0) {
        bronze.push({ classes: classes.slice(0, 3), property: pseudo + ' border-bottom-color', text: (el.textContent || '').trim().slice(0, 24) });
      }
    }
  }
  const kpiCount = document.querySelectorAll('.kpi').length;
  const kpiLabels = [...document.querySelectorAll('.kpi')].map((el) => ((el.querySelector('.kpi__label') || {}).textContent || '').trim());
  const kpiValues = [...document.querySelectorAll('.kpi__value')].map((el) => el.textContent.trim());
  const lineCount = (el) => {
    if (!el) return 0;
    const range = document.createRange();
    range.selectNodeContents(el);
    const rects = [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
    return new Set(rects.map((r) => Math.round(r.top))).size;
  };
  const headers = [...document.querySelectorAll('table.table thead th')]
    .filter(visible)
    .map((th) => ({ text: (th.textContent || '').trim(), lines: lineCount(th) }));
  const defs = [...document.querySelectorAll('.defs__row')].filter(visible).map((row) => ({
    label: ((row.querySelector('.defs__label') || {}).textContent || '').trim(),
    value: ((row.querySelector('.defs__value') || {}).textContent || '').trim(),
  }));
  const glass = [...document.querySelectorAll('body *')].filter((el) => {
    const blur = getComputedStyle(el).backdropFilter || 'none';
    return blur !== 'none' && blur !== '' && visible(el);
  }).length;
  return {
    url: location.pathname,
    lang: document.documentElement.lang,
    dir: document.documentElement.dir,
    theme: document.documentElement.dataset.theme,
    h1Count: document.querySelectorAll('h1').length,
    h1Text: h1 ? h1.textContent.trim() : null,
    kpiCount: document.querySelectorAll('.kpi').length,
    kpiLabels,
    kpiValues: [...document.querySelectorAll('.kpi__value')].map((el) => el.textContent.trim()),
    headers,
    defs,
    sampleMoney: (document.querySelector('.kpi__meta') || {}).textContent || null,
    recordCards: document.querySelectorAll('article.record').length,
    tablesVisible: [...document.querySelectorAll('table.table')].filter(visible).length,
    bottomBarVisible: bottombar === null ? false : visible(bottombar),
    fixedActions: fixed,
    pageHeaderAction: headerAction === null ? false : visible(headerAction),
    paginationInfo: [...document.querySelectorAll('.pagination__info')].map((el) => (el.textContent || '').trim()),
    defsMaxGap: (() => {
      const rows = [...document.querySelectorAll('.defs__row')].filter(visible);
      if (rows.length === 0) return null;
      const textRect = (el) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        const r = range.getBoundingClientRect();
        return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
      };
      let max = 0;
      for (const row of rows) {
        const label = row.querySelector('.defs__label');
        const value = row.querySelector('.defs__value');
        if (label === null || value === null) continue;
        const lr = label.getBoundingClientRect();
        const vr = value.getBoundingClientRect();
        const lt = textRect(label);
        const vt = textRect(value);
        const sameRow = Math.abs(lr.top - vr.top) < 8;
        // Measure the rendered text edges, not the grid tracks: a fixed label track
        // can report a 16 px element gap while the text sits 150 px apart.
        const gap = sameRow
          ? Math.max(lt.left, vt.left) - Math.min(lt.right, vt.right)
          : Math.max(lt.top, vt.top) - Math.min(lt.bottom, vt.bottom);
        if (gap > max) max = gap;
      }
      return Math.round(max * 10) / 10;
    })(),
    chart: plot === null ? null : (() => {
      const svg = plot.querySelector('svg.chart__svg');
      const rectOf = (el) => { const r = el.getBoundingClientRect(); return { left: Math.round(r.left * 10) / 10, right: Math.round(r.right * 10) / 10, top: Math.round(r.top * 10) / 10, width: Math.round(r.width * 10) / 10 }; };
      const clean = (el) => (el.innerText || el.textContent || '').replace(/\\s+/g, ' ').trim();
      const paths = plot.querySelectorAll('path.chart__line--current');
      let firstPointX = null;
      let lastPointX = null;
      if (paths.length > 0) {
        const d = paths[0].getAttribute('d') || '';
        const points = d.trim().split(/\\s+/).filter((p) => p.startsWith('M') || p.startsWith('L')).map((p) => Number(p.slice(1).split(' ')[0]));
        firstPointX = points[0] ?? null;
        lastPointX = points[points.length - 1] ?? null;
      }
      const svgRect = svg ? rectOf(svg) : null;
      const ylabels = [...plot.querySelectorAll('.chart__ylabel')].map((el) => ({ text: clean(el), rect: rectOf(el) }));
      const xlabels = [...plot.querySelectorAll('.chart__xlabel')].filter(visible).map((el) => ({ text: clean(el), rect: rectOf(el) })).sort((a, b) => a.rect.left - b.rect.left);
      const weekCells = [...document.querySelectorAll('.chart__data tbody tr th')].map(clean);
      return {
        dir: plot.getAttribute('dir'),
        firstPointX,
        lastPointX,
        svgRect,
        ylabels,
        xlabels,
        xlabelCount: xlabels.length,
        weekCells,
      };
    })(),
    glass,
    bronze,
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  };
})()`;

const results = [];
const signIn = [];
const browser = await launchChromium({ port: 9480 });
try {
  const page = await browser.newPage();
  for (const width of [390, 1440]) {
    for (const section of SECTIONS) {
      for (const locale of ["ar", "en"]) {
        await page.setViewport(width, width < 768 ? 844 : 900);
        await page.setMedia([{ name: "prefers-color-scheme", value: "light" }]);
        await page.load(`${BASE}${section.path}`, { theme: "system", locale });
        await page.waitFor("document.querySelector('h1') !== null", { timeoutMs: 20_000 });
        await sleep(250);
        const measured = await page.evaluate(PROBE);
        results.push({ section: section.id, width, locale, expectedTitle: locale === "ar" ? section.ar : section.en, ...measured });
        process.stdout.write(
          `${section.id.padEnd(8)} ${locale} @${width}: h1=${measured.h1Count} kpi=${measured.kpiCount} ` +
            `cards=${measured.recordCards} table=${measured.tablesVisible} bar=${measured.bottomBarVisible} ` +
            `fixed=${measured.fixedActions.length} headerAction=${measured.pageHeaderAction} glass=${measured.glass}\n`,
        );
      }
    }
  }

  // R-4: the sign-in page is one centred card.
  for (const width of [390, 1440]) {
    for (const locale of ["ar", "en"]) {
      await page.setViewport(width, width < 768 ? 844 : 900);
      await page.setMedia([{ name: "prefers-color-scheme", value: "light" }]);
      await page.load(`${BASE}/signin`, { theme: "system", locale });
      await page.waitFor("document.querySelector('.signin-card')", { timeoutMs: 20_000 });
      await sleep(200);
      const measured = await page.evaluate(`(() => {
        const card = document.querySelector('.signin-card');
        const r = card.getBoundingClientRect();
        return {
          width: Math.round(r.width), height: Math.round(r.height),
          left: Math.round(r.left), right: Math.round(window.innerWidth - r.right),
          centered: Math.abs(r.left - (window.innerWidth - r.right)) <= 1,
          viewport: window.innerWidth,
          text: document.body.innerText.replace(/\\s+/g, ' ').trim().slice(0, 400),
        };
      })()`);
      signIn.push({ width, locale, ...measured });
      process.stdout.write(
        `signin ${locale} @${width}: card ${measured.width}x${measured.height} centered=${measured.centered} ` +
          `left=${measured.left} right=${measured.right}\n`,
      );
    }
  }
  await page.close();
} finally {
  await browser.close();
}

const problems = [];
for (const row of results) {
  const where = `${row.section}/${row.locale}@${row.width}`;
  if (row.h1Count !== 1) problems.push(`${where}: ${row.h1Count} h1 elements`);
  if (row.h1Text !== row.expectedTitle) problems.push(`${where}: h1 "${row.h1Text}" is not "${row.expectedTitle}"`);
  if (row.width < 768 && !row.bottomBarVisible) problems.push(`${where}: R-1 bottom bar missing`);
  if (row.width >= 768 && row.bottomBarVisible) problems.push(`${where}: R-1 bottom bar visible at desktop width`);
  const expectsFixed = FIXED_ACTION_SECTIONS.has(row.section);
  if (row.width < 768 && expectsFixed && row.fixedActions.length !== 1) problems.push(`${where}: R-6 expected one fixed action, found ${row.fixedActions.length}`);
  if (row.width < 768 && !expectsFixed && row.fixedActions.length !== 0) problems.push(`${where}: R-6 fixed action on a section that must not have one`);
  if (row.width >= 768 && row.fixedActions.length !== 0) problems.push(`${where}: R-6 fixed action visible on desktop`);
  if (row.width < 768 && expectsFixed && row.pageHeaderAction) problems.push(`${where}: M-1 both the header action and the fixed action are visible`);
  if (row.section === "overview" && row.width >= 768 && row.kpiCount !== 4) problems.push(`${where}: R-3 ${row.kpiCount} KPI cards, expected 4`);
  if (row.chart !== null && row.chart.dir !== "ltr") problems.push(`${where}: R-2 chart plot dir is ${row.chart.dir}, expected ltr`);
  if (row.section === "overview") {
    const chart = row.chart;
    if (chart === null) {
      problems.push(`${where}: chart missing on the overview`);
    } else {
      if (chart.firstPointX === null || chart.lastPointX === null || !(chart.firstPointX < chart.lastPointX)) {
        problems.push(`${where}: R-2 current-series path does not run left to right (first ${chart.firstPointX}, last ${chart.lastPointX})`);
      }
      if (chart.ylabels.length !== 3) {
        problems.push(`${where}: y-axis has ${chart.ylabels.length} value labels, expected 3`);
      } else {
        if (chart.ylabels.some((label) => label.text === "")) problems.push(`${where}: empty y-axis label`);
        if (chart.svgRect !== null && chart.ylabels.some((label) => label.rect.right > chart.svgRect.left + 1)) {
          problems.push(`${where}: y-axis labels overlap the plot area (${JSON.stringify(chart.ylabels.map((l) => l.rect.right))} vs svg ${chart.svgRect.left})`);
        }
        const digits = (text) => {
          const ascii = text.replace(/[٠-٩]/g, (ch) => String(ch.charCodeAt(0) - 0x0660));
          const match = /-?[0-9][0-9,٬.]*/.exec(ascii.replace(/٬/g, ","));
          return match === null ? null : Number(match[0].replace(/,/g, ""));
        };
        const values = chart.ylabels.map((label) => digits(label.text));
        const [top, middle, bottom] = values;
        if (top === null || middle === null || bottom === null) {
          problems.push(`${where}: y-axis label not numeric (${JSON.stringify(chart.ylabels.map((l) => l.text))})`);
        } else if (!(top > middle && middle > bottom) || bottom !== 0) {
          problems.push(`${where}: y-axis values are not descending to zero (${JSON.stringify(values)})`);
        }
      }
      const minimumLabels = row.width < 768 ? 3 : 3;
      if (chart.xlabelCount < minimumLabels) {
        problems.push(`${where}: x-axis shows ${chart.xlabelCount} visible labels, expected at least ${minimumLabels}`);
      }
      const firstWeek = chart.weekCells[0];
      const lastWeek = chart.weekCells[chart.weekCells.length - 1];
      if (chart.xlabels.length > 0 && firstWeek !== undefined && chart.xlabels[0].text !== firstWeek) {
        problems.push(`${where}: leftmost x-axis label "${chart.xlabels[0].text}" is not the first week "${firstWeek}"`);
      }
      if (chart.xlabels.length > 0 && lastWeek !== undefined && chart.xlabels[chart.xlabels.length - 1].text !== lastWeek) {
        problems.push(`${where}: rightmost x-axis label "${chart.xlabels[chart.xlabels.length - 1].text}" is not the last week "${lastWeek}"`);
      }
      for (let i = 1; i < chart.xlabels.length; i += 1) {
        if (chart.xlabels[i].rect.left <= chart.xlabels[i - 1].rect.left) {
          problems.push(`${where}: x-axis labels do not progress left to right`);
          break;
        }
      }
      if (row.width >= 768 && chart.xlabelCount < 5) {
        problems.push(`${where}: x-axis shows ${chart.xlabelCount} labels at desktop width, expected 5`);
      }
    }
  }
  const LABELS = {
    ar: { account: "الحسابات النشطة", access: "الطلاب الذين لديهم وصول نشط", old: "الطلاب النشطون" },
    en: { account: "Active accounts", access: "Students with active access", old: "Active students" },
  };
  const expectedLabels = LABELS[row.locale];
  if (row.section === "overview" || row.section === "reports") {
    if (!row.kpiLabels.includes(expectedLabels.account)) {
      problems.push(`${where}: active-accounts label missing (${row.kpiLabels.join(" | ")})`);
    }
    if (row.kpiLabels.includes(expectedLabels.old)) {
      problems.push(`${where}: old active-students label is still rendered`);
    }
  }
  if (row.section === "plans" && !row.defs.some((item) => item.label === expectedLabels.access)) {
    problems.push(`${where}: students-with-active-access label missing`);
  }
  if (row.section === "students" && row.width >= 768) {
    for (const header of row.headers) {
      if (header.text !== "" && header.lines !== 1) {
        problems.push(`${where}: column header "${header.text}" wraps to ${header.lines} lines`);
      }
    }
  }
  if (row.section === "settings") {
    if (row.paginationInfo.length !== 1) {
      problems.push(`${where}: expected one pagination line on settings, found ${row.paginationInfo.length}`);
    } else {
      const info = row.paginationInfo[0];
      if (row.locale === "ar") {
        if (!/[\u0660-\u0669]/.test(info)) problems.push(`${where}: pagination lacks Arabic-Indic digits (${info})`);
        if (!/من/.test(info)) problems.push(`${where}: pagination has no total page count (${info})`);
      } else if (!/^Page \d+ of \d+$/.test(info)) {
        problems.push(`${where}: pagination is not "Page n of m" (${info})`);
      }
      if (!/of 3|من ٣/.test(info)) problems.push(`${where}: pagination does not report 3 pages for 60 rows at 25 per page (${info})`);
    }
    if (row.defsMaxGap !== null && row.defsMaxGap > 24) {
      problems.push(`${where}: settings security values are ${row.defsMaxGap}px from their labels`);
    }
  }
  // D-04: Arabic numerals are Arabic-Indic, English numerals are Latin.
  if (row.locale === "ar" && row.kpiValues.length > 0) {
    const joined = row.kpiValues.join(" ");
    if (!/[\u0660-\u0669]/.test(joined) && /[0-9]/.test(joined)) {
      problems.push(`${where}: Arabic locale renders Latin digits in a KPI value (${joined})`);
    }
  }
  if (row.locale === "en" && row.kpiValues.length > 0) {
    const joined = row.kpiValues.join(" ");
    if (/[\u0660-\u0669]/.test(joined)) problems.push(`${where}: English locale renders Arabic-Indic digits (${joined})`);
  }
  const outside = row.bronze.filter((item) => !item.classes.some((cls) => BRONZE_ALLOWED.has(cls)));
  if (outside.length > 0) problems.push(`${where}: R-5 bronze outside the allowed surfaces — ${JSON.stringify(outside.slice(0, 4))}`);
}
for (const row of signIn) {
  const where = `signin/${row.locale}@${row.width}`;
  if (!row.centered) problems.push(`${where}: R-4 card is not centred (left ${row.left}, right ${row.right})`);
  if (row.width > 480) problems.push(`${where}: R-4 card wider than 480 px (${row.width})`);
  if (/example\.com|since 20\d\d|keep session/i.test(row.text)) problems.push(`${where}: R-4 forbidden content on the sign-in card`);
}

const report = {
  generatedBy: "tools/receipts/rulings.mjs",
  dataLabel: "SYNTHETIC — stub /v1",
  sections: results,
  signIn,
  bronzeAllowlist: [...BRONZE_ALLOWED],
  failures: problems,
  pass: problems.length === 0,
};
await writeFile(OUT_JSON, `${JSON.stringify(report, null, 2)}\n`, "utf8");

const md = [];
md.push("# The six rulings, read off the rendered build");
md.push("");
md.push("| Section | Width | Lang | h1 | KPI | cards | table | bottom bar | fixed action | header action | glass | bronze |");
md.push("|---|---:|---|---|---:|---:|---:|---|---|---|---:|---|");
for (const row of results) {
  md.push(
    `| ${row.section} | ${row.width} | ${row.locale} | ${row.h1Text} | ${row.kpiCount} | ${row.recordCards} | ${row.tablesVisible} | ` +
      `${row.bottomBarVisible ? "yes" : "no"} | ${row.fixedActions.length === 0 ? "—" : row.fixedActions[0].label} | ` +
      `${row.pageHeaderAction ? "yes" : "no"} | ${row.glass} | ${row.bronze.length} |`,
  );
}
md.push("");
md.push("## Sign-in card (R-4)");
md.push("");
md.push("| Width | Lang | Card | Centred | Left / right gap |");
md.push("|---:|---|---:|---|---|");
for (const row of signIn) md.push(`| ${row.width} | ${row.locale} | ${row.width}×${row.height} | ${row.centered ? "yes" : "**no**"} | ${row.left} / ${row.right} |`);
md.push("");
md.push("## Bronze (R-5)");
md.push("");
md.push("Every element or pseudo-element whose computed colour or background resolves to `--c-accent`, with the class that paints it:");
md.push("");
const bronzeTally = new Map();
for (const row of results) {
  for (const item of row.bronze) {
    const key = `${item.classes.join(".") || "(no class)"} — ${item.property}`;
    bronzeTally.set(key, (bronzeTally.get(key) ?? 0) + 1);
  }
}
for (const [key, count] of bronzeTally) md.push(`- \`${key}\` ×${count}`);
md.push("");
md.push("## Failures");
md.push("");
if (problems.length === 0) md.push("None.");
for (const problem of problems) md.push(`- ${problem}`);
md.push("");
await writeFile(OUT_MD, `${md.join("\n")}\n`, "utf8");

process.stdout.write(`\nrulings: ${problems.length} failure(s)\n`);
for (const problem of problems.slice(0, 20)) process.stdout.write(`  FAIL ${problem}\n`);
process.stdout.write(`wrote ${OUT_JSON}\nwrote ${OUT_MD}\n`);