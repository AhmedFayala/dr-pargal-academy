/**
 * Receipt 2 + 3: the visual matrix and the light/dark parity proof.
 *
 * Renders the BUILT `apps/admin/dist` against the synthetic stub and, for every
 * (theme × language × viewport) state, asserts:
 *   - no horizontal overflow (scrollWidth <= clientWidth, and no visible element
 *     crosses the viewport edge),
 *   - no visible interactive target smaller than 44 px (WCAG 2.5.8 inline text links
 *     are recorded and exempted explicitly, not silently dropped),
 *   - the table → record-card transform at 768 px,
 *   - the glass budget (2 desktop / 1 below 1024 px / never 3) and that every blurred
 *     element is one of the five allowed surfaces,
 *   - one h1, and the R-1 bottom bar present only below 768 px.
 *
 * Then it compares the light and dark DOM of each (language × viewport) pair:
 * element count, text content, and every element's bounding box.
 *
 * Usage: node tools/receipts/matrix.mjs [--port 4187] [--base http://127.0.0.1:4187]
 *        [--out apps/admin/receipts] [--shots apps/admin/receipts/matrix]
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
const SHOTS = normalize(flag("--shots", join(OUT, "matrix")));
const DEBUG_PORT = Number(flag("--debug-port", "9450"));

const WIDTHS = [
  { width: 320, height: 844, label: "320" },
  { width: 390, height: 844, label: "390" },
  { width: 768, height: 1024, label: "768" },
  { width: 1024, height: 900, label: "1024" },
  { width: 1440, height: 900, label: "1440" },
];
const CELLS = [
  { theme: "light", locale: "ar" },
  { theme: "light", locale: "en" },
  { theme: "dark", locale: "ar" },
  { theme: "dark", locale: "en" },
];

/** The five surfaces D1 §5.1 allows; anything else with a blur is a violation. */
const ALLOWED_GLASS = ["topbar", "sidebar", "modal", "drawer", "signin-card"];

const TARGET_PROBE = `(() => {
  const allowed = ${JSON.stringify(ALLOWED_GLASS)};
  const rect = (el) => el.getBoundingClientRect();
  const visible = (el) => {
    const r = rect(el);
    const style = getComputedStyle(el);
    if (r.width <= 0 || r.height <= 0) return false;
    if (style.visibility === 'hidden' || style.display === 'none' || Number(style.opacity) <= 0) return false;
    // A closed <details> (the chart's data-table fallback) is laid out by Chromium but
    // not rendered; checkVisibility() is what tells the two apart.
    return typeof el.checkVisibility === 'function'
      ? el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
      : true;
  };

  // --- glass -----------------------------------------------------------------
  const glass = [];
  for (const el of document.querySelectorAll('body *')) {
    const style = getComputedStyle(el);
    const blur = style.backdropFilter || style.webkitBackdropFilter || 'none';
    if (blur === 'none' || blur === '') continue;
    if (!visible(el)) continue;
    const classes = el.className && typeof el.className === 'string' ? el.className.split(/\\s+/) : [];
    glass.push({ classes: classes.filter(Boolean), allowed: classes.some((c) => allowed.includes(c)) });
  }

  // --- targets ---------------------------------------------------------------
  const selector = 'a[href], button, input, select, textarea, [role="button"], [role="tab"], [tabindex]:not([tabindex="-1"])';
  const targets = [];
  const exemptInline = [];
  for (const el of document.querySelectorAll(selector)) {
    if (el.closest('.skip-link')) continue;
    if (!visible(el)) continue;
    const r = rect(el);
    const style = getComputedStyle(el);
    const entry = {
      tag: el.tagName.toLowerCase(),
      cls: (typeof el.className === 'string' ? el.className : '').split(/\\s+/).filter(Boolean).slice(0, 2).join('.'),
      text: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 40),
      w: Math.round(r.width * 10) / 10,
      h: Math.round(r.height * 10) / 10,
    };
    const inlineTextLink = el.tagName === 'A' && style.display === 'inline' && r.height < 44;
    // An input inside a 48 px control shell (.search / .field) has a small inner box;
    // the effective target is the shell, so it is recorded separately rather than
    // dropped. Both numbers end up in the receipt.
    const shell = el.closest('.search, .field, label');
    const shellRect = shell === null ? null : rect(shell);
    entry.shell = shell === null || shellRect === null ? null : { w: Math.round(shellRect.width * 10) / 10, h: Math.round(shellRect.height * 10) / 10 };
    if (inlineTextLink) exemptInline.push(entry);
    else targets.push(entry);
  }
  const small = targets.filter((t) => t.w < 44 || t.h < 44);
  const smallEffective = small.filter((t) => t.shell === null || t.shell.w < 44 || t.shell.h < 44);

  // --- overflow --------------------------------------------------------------
  const doc = document.documentElement;
  const body = document.body;
  const cw = doc.clientWidth;
  const offenders = [];
  for (const el of document.querySelectorAll('body *')) {
    if (el.closest('.skip-link')) continue;
    if (!visible(el)) continue;
    const r = rect(el);
    if (r.right > cw + 1 || r.left < -1) {
      offenders.push({
        tag: el.tagName.toLowerCase(),
        cls: (typeof el.className === 'string' ? el.className : '').split(/\\s+/).filter(Boolean).slice(0, 2).join('.'),
        left: Math.round(r.left * 10) / 10,
        right: Math.round(r.right * 10) / 10,
      });
    }
  }

  // --- structure -------------------------------------------------------------
  const tableVisible = [...document.querySelectorAll('table.table')].filter(visible).length;
  const records = document.querySelectorAll('article.record').length;
  const bottomBar = document.querySelector('.bottombar');
  const shell = document.querySelector('.shell');

  return {
    viewport: { width: window.innerWidth, height: window.innerHeight, dpr: window.devicePixelRatio },
    lang: document.documentElement.lang,
    dir: document.documentElement.dir,
    theme: document.documentElement.dataset.theme,
    scrollWidth: Math.max(doc.scrollWidth, body.scrollWidth),
    clientWidth: cw,
    overflow: Math.max(doc.scrollWidth, body.scrollWidth) - cw,
    offenders: offenders.slice(0, 8),
    offenderCount: offenders.length,
    targets: targets.length,
    minTarget: targets.reduce((min, t) => Math.min(min, t.w, t.h), 9999),
    smallTargets: small,
    smallTargetCount: small.length,
    smallEffectiveCount: smallEffective.length,
    smallEffective: smallEffective.slice(0, 6),
    exemptInlineLinks: exemptInline.length,
    exemptInlineSample: exemptInline.slice(0, 3),
    tablesVisible: tableVisible,
    recordCards: records,
    bottomBarVisible: bottomBar === null ? false : visible(bottomBar),
    h1: document.querySelectorAll('h1').length,
    glass,
    glassCount: glass.length,
    glassOutsideAllowed: glass.filter((g) => !g.allowed).length,
    shellOverlay: shell === null ? false : shell.classList.contains('shell--overlay'),
    skipLinkPresent: document.querySelector('.skip-link') !== null,
  };
})()`;

/** A compact, order-stable fingerprint of every element for the parity diff. */
const SNAPSHOT_PROBE = `(() => {
  const els = [...document.querySelectorAll('body *')];
  const round = (n) => Math.round(n * 100) / 100;
  const nodes = els.map((el, i) => {
    const r = el.getBoundingClientRect();
    return [el.tagName, i, round(r.x), round(r.y), round(r.width), round(r.height)];
  });
  return {
    count: els.length,
    htmlCount: els.filter((el) => el.closest('svg') === null).length,
    text: document.body.innerText.replace(/\\s+/g, ' ').trim(),
    nodes,
  };
})()`;

const results = [];
const signIn = [];
const snapshots = new Map();

const browser = await launchChromium({ port: DEBUG_PORT });
try {
  const page = await browser.newPage();
  await page.setCpuThrottle(1);

  for (const cell of CELLS) {
    for (const vp of WIDTHS) {
      await page.setViewport(vp.width, vp.height);
      await page.setMedia([{ name: "prefers-color-scheme", value: cell.theme }]);
      await page.load(`${BASE}/`, { theme: "system", locale: cell.locale });
      await page.waitFor(
        "document.querySelectorAll('table.table, article.record').length > 0",
        { timeoutMs: 25_000 },
      );
      // Two animation frames so the paint is settled before the measurement.
      await page.evaluate("new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))");

      const measure = await page.evaluate(TARGET_PROBE);
      const name = `overview-${cell.theme}-${cell.locale}-${vp.label}.png`;
      const shot = await page.screenshot();
      await writeFile(join(SHOTS, name), shot);

      const record = {
        cell: `overview/${cell.theme}/${cell.locale}`,
        width: vp.width,
        ...measure,
        screenshot: `matrix/${name}`,
        screenshotBytes: shot.length,
        consoleErrors: [...page.consoleErrors],
      };
      results.push(record);
      snapshots.set(`${cell.locale}@${vp.width}@${cell.theme}`, await page.evaluate(SNAPSHOT_PROBE));

      process.stdout.write(
        `${cell.theme.padEnd(5)} ${cell.locale} ${String(vp.width).padStart(4)}  ` +
          `overflow=${String(record.overflow).padStart(3)}  ` +
          `targets=${String(record.targets).padStart(3)}/min ${String(record.minTarget).padStart(5)}  ` +
          `small=${record.smallTargetCount}(eff ${record.smallEffectiveCount})  ` +
          `table=${record.tablesVisible} cards=${record.recordCards}  ` +
          `glass=${record.glassCount}${record.glassOutsideAllowed > 0 ? ` OUTSIDE=${record.glassOutsideAllowed}` : ""}` +
          `${record.bottomBarVisible ? "  bottom-bar" : ""}\n`,
      );
      if (record.overflow > 0 || record.offenderCount > 0) {
        process.stdout.write(`        offenders: ${JSON.stringify(record.offenders)}\n`);
      }
      await sleep(40);
    }
  }

  // ---------------------------------------------------------------- sign-in
  // R-4: one centred card at every width; the page composites one blurred surface.
  for (const cell of CELLS) {
    for (const vp of [WIDTHS[1], WIDTHS[4]]) {
      await page.setViewport(vp.width, vp.height);
      await page.setMedia([{ name: "prefers-color-scheme", value: cell.theme }]);
      await page.load(`${BASE}/signin`, { theme: "system", locale: cell.locale });
      await page.waitFor("document.querySelector('.signin-card')", { timeoutMs: 20_000 });
      await page.evaluate("new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))");
      const measure = await page.evaluate(TARGET_PROBE);
      const name = `signin-${cell.theme}-${cell.locale}-${vp.label}.png`;
      const shot = await page.screenshot();
      await writeFile(join(SHOTS, name), shot);
      signIn.push({
        cell: `signin/${cell.theme}/${cell.locale}`,
        width: vp.width,
        ...measure,
        screenshot: `matrix/${name}`,
        screenshotBytes: shot.length,
        consoleErrors: [...page.consoleErrors],
      });
      process.stdout.write(
        `signin ${cell.theme.padEnd(5)} ${cell.locale} ${String(vp.width).padStart(4)}  ` +
          `overflow=${measure.overflow}  targets=${measure.targets} small=${measure.smallTargets.length}  ` +
          `glass=${measure.glassCount}\n`,
      );
    }
  }

  await page.close();
} finally {
  await browser.close();
}

// ------------------------------------------------------------------- parity
const parity = [];
const compare = (locale, width) => {
  const light = snapshots.get(`${locale}@${width}@light`);
  const dark = snapshots.get(`${locale}@${width}@dark`);
  if (light === undefined || dark === undefined) return;
  const max = Math.max(light.nodes.length, dark.nodes.length);
  let maxDelta = 0;
  let worst = null;
  const mismatches = [];
  for (let i = 0; i < max; i += 1) {
    const a = light.nodes[i];
    const b = dark.nodes[i];
    if (a === undefined || b === undefined) {
      mismatches.push({ index: i, reason: "missing element", light: a ?? null, dark: b ?? null });
      continue;
    }
    if (a[0] !== b[0]) mismatches.push({ index: i, reason: `tag ${a[0]} vs ${b[0]}` });
    const delta = Math.max(
      Math.abs(a[2] - b[2]),
      Math.abs(a[3] - b[3]),
      Math.abs(a[4] - b[4]),
      Math.abs(a[5] - b[5]),
    );
    if (delta > maxDelta) {
      maxDelta = delta;
      worst = { index: i, tag: a[0], light: a.slice(2), dark: b.slice(2) };
    }
  }
  parity.push({
    locale,
    width,
    lightElements: light.count,
    darkElements: dark.count,
    elementDelta: dark.count - light.count,
    lightHtmlElements: light.htmlCount,
    darkHtmlElements: dark.htmlCount,
    htmlElementDelta: dark.htmlCount - light.htmlCount,
    textIdentical: light.text === dark.text,
    textLength: { light: light.text.length, dark: dark.text.length },
    maxDeltaPx: Math.round(maxDelta * 100) / 100,
    worst,
    mismatches: mismatches.slice(0, 5),
    mismatchCount: mismatches.length,
  });
};

for (const locale of ["ar", "en"]) for (const vp of WIDTHS) compare(locale, vp.width);

// ---------------------------------------------------------------- verdicts
const problems = [];
const notes = [];
for (const record of [...results, ...signIn]) {
  const where = `${record.cell} @${record.width}`;
  if (record.overflow > 0) problems.push(`${where}: horizontal overflow ${record.overflow}px`);
  if (record.offenderCount > 0) problems.push(`${where}: ${record.offenderCount} element(s) cross the viewport edge`);
  if (record.smallEffectiveCount > 0) {
    problems.push(`${where}: ${record.smallEffectiveCount} target(s) below 44px — ${JSON.stringify(record.smallEffective.slice(0, 3))}`);
  }
  if (record.smallTargetCount > record.smallEffectiveCount) {
    notes.push(
      `${where}: ${record.smallTargetCount - record.smallEffectiveCount} inner input box(es) below 44px inside a 48px shell — ` +
        `${JSON.stringify(record.smallTargets.filter((t) => t.shell !== null && t.shell.h >= 44).slice(0, 2))}`,
    );
  }
  if (record.exemptInlineLinks > 0) {
    notes.push(`${where}: ${record.exemptInlineLinks} inline text link(s) below 44px, WCAG 2.5.8 inline exception — ${JSON.stringify(record.exemptInlineSample.slice(0, 2))}`);
  }
  if (record.glassOutsideAllowed > 0) problems.push(`${where}: ${record.glassOutsideAllowed} blurred surface(s) outside the five allowed`);
  if (record.h1 !== 1) problems.push(`${where}: ${record.h1} h1 elements`);
  if (record.consoleErrors.length > 0) problems.push(`${where}: console error(s) ${JSON.stringify(record.consoleErrors.slice(0, 2))}`);
}
for (const record of results) {
  const mobile = record.width < 768;
  const desktop = record.width >= 1024;
  const expectedGlass = desktop ? 2 : 1;
  if (record.glassCount !== expectedGlass) {
    problems.push(`${record.cell} @${record.width}: glass ${record.glassCount}, expected ${expectedGlass}`);
  }
  if (record.glassCount > 2) problems.push(`${record.cell} @${record.width}: ${record.glassCount} blurred surfaces (max 2)`);
  if (mobile && record.recordCards === 0) problems.push(`${record.cell} @${record.width}: no record cards below 768`);
  if (mobile && record.tablesVisible > 0) problems.push(`${record.cell} @${record.width}: table still visible below 768`);
  if (!mobile && record.recordCards > 0) problems.push(`${record.cell} @${record.width}: record cards at/above 768`);
  if (!mobile && record.tablesVisible === 0) problems.push(`${record.cell} @${record.width}: no table at/above 768`);
  if (mobile && !record.bottomBarVisible) problems.push(`${record.cell} @${record.width}: bottom bar missing below 768`);
  if (!mobile && record.bottomBarVisible) problems.push(`${record.cell} @${record.width}: bottom bar visible at/above 768`);
}
for (const record of signIn) {
  if (record.glassCount !== 1) problems.push(`${record.cell} @${record.width}: sign-in glass ${record.glassCount}, expected 1`);
}
for (const row of parity) {
  if (row.elementDelta !== 0) problems.push(`parity ${row.locale}@${row.width}: element count delta ${row.elementDelta}`);
  if (!row.textIdentical) problems.push(`parity ${row.locale}@${row.width}: text differs`);
  if (row.maxDeltaPx > 0.5) problems.push(`parity ${row.locale}@${row.width}: geometry delta ${row.maxDeltaPx}px`);
}

const matrixReport = {
  generatedBy: "tools/receipts/matrix.mjs",
  artifact: "apps/admin/dist",
  dataLabel: "SYNTHETIC — stub /v1, no student data",
  base: BASE,
  chromium: "host chromium (headless=new, --disable-gpu, scrollbars hidden)",
  viewports: WIDTHS.map((vp) => vp.width),
  viewportNote:
    "Each record carries window.innerWidth and document.documentElement.clientWidth. At 320 px in mobile emulation they differ when the page overflows: clientWidth stays 320 (the visual viewport, visualViewport.scale is 1) while innerWidth reports the overflowing layout viewport (375 px in RTL, 383 px in LTR). overflow = max(documentElement.scrollWidth, body.scrollWidth) - clientWidth.", 
  cells: CELLS,
  expectations: {
    glass: "2 at 1024/1440 (sidebar + top bar); 1 below 1024 (top bar only, the sidebar is an off-canvas drawer)",
    targets: "44 px minimum, WCAG 2.5.8 inline text links recorded and exempted",
    table: "record cards below 768 px, table at 768 px and above",
  },
  captured: results.length + signIn.length,
  overview: results,
  signIn,
  failures: problems,
  notes,
  pass: problems.length === 0,
};

const parityReport = {
  generatedBy: "tools/receipts/matrix.mjs",
  method:
    "light and dark rendered from the same build with prefers-color-scheme emulated and the theme preference left on 'system', so the component tree, the copy and the control glyphs are identical by construction; element order, text and bounding boxes compared",
  cells: parity,
  maxDeltaPx: parity.reduce((max, row) => Math.max(max, row.maxDeltaPx), 0),
  allTextIdentical: parity.every((row) => row.textIdentical),
  allCountsEqual: parity.every((row) => row.elementDelta === 0),
  pass: parity.every((row) => row.elementDelta === 0 && row.textIdentical && row.maxDeltaPx <= 0.5),
};

await mkdir(SHOTS, { recursive: true });
await writeFile(join(OUT, "visual-matrix.json"), `${JSON.stringify(matrixReport, null, 2)}\n`, "utf8");
await writeFile(join(OUT, "theme-parity.json"), `${JSON.stringify(parityReport, null, 2)}\n`, "utf8");

process.stdout.write(
  `\nvisual matrix: ${results.length} overview states + ${signIn.length} sign-in states, ` +
    `${problems.length} failure(s) → ${join(OUT, "visual-matrix.json")}\n`,
);
process.stdout.write(
  `theme parity: max geometry delta ${parityReport.maxDeltaPx}px, text identical ${parityReport.allTextIdentical}, ` +
    `counts equal ${parityReport.allCountsEqual} → ${join(OUT, "theme-parity.json")}\n`,
);
for (const problem of problems) process.stdout.write(`  FAIL ${problem}\n`);
void dirname;
