#!/usr/bin/env node
/**
 * D1 image render + parity audit.
 *
 * Renders the eight review images (2 screens × 2 themes × 2 widths) at 2x, then proves:
 *   - light and dark have identical DOM, text and geometry (only tokens differ)
 *   - no horizontal overflow at any captured width
 *   - blurred surfaces are confined to the five allowed places
 *   - primary controls meet the 44 px target floor
 *   - the Arabic and Latin faces actually loaded
 *
 * Outputs: design/d1/images-2026-12-12/*.png
 *          design/d1/system/receipts/{parity,audit,images}-2026-12-12.json
 */
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const pwPkg = process.env.D1_PLAYWRIGHT_PKG;
if (!pwPkg) {
  throw new Error('Set D1_PLAYWRIGHT_PKG to the playwright package directory (the one containing package.json)');
}
const require = createRequire(join(pwPkg, 'package.json'));
const { chromium } = require(pwPkg);

const here = dirname(fileURLToPath(import.meta.url));
const IMAGES = join(here, '..', 'images-2026-12-12');
const RECEIPTS = join(here, 'receipts');
mkdirSync(IMAGES, { recursive: true });
mkdirSync(RECEIPTS, { recursive: true });

const EXE = '/root/.hermes/tools/chromium-1208/chrome-linux64/chrome';
const BASE = 'http://127.0.0.1:8765';

const screens = {
  signin: { file: 'signin.html', selectors: ['.auth-brand', '.auth-form', '.auth-card', '.auth-legal'] },
  overview: {
    file: 'overview.html',
    selectors: ['.topbar', '.sidebar', '.page-head', '.kpi-grid', '.content-grid', '.panel-table'],
  },
};
const themes = ['light', 'dark'];
const widths = [
  { name: '1440', width: 1440, height: 1120, signinHeight: 900, mobile: false, fullPage: false },
  { name: '390', width: 390, height: 844, signinHeight: 844, mobile: true, fullPage: true },
];

const GEOMETRY_SELECTORS = [
  '.topbar', '.sidebar', '.page-head', '.kpi-grid', '.kpi', '.content-grid',
  '.panel-table', '.auth-brand', '.auth-form', '.auth-card', '.auth-title', '.auth-submit',
];

const browser = await chromium.launch({ executablePath: EXE, headless: true });

async function open(screen, theme, vp) {
  const width = vp.width;
  const height = screen === 'signin' ? vp.signinHeight : vp.height;
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 2,
    isMobile: vp.mobile,
    hasTouch: vp.mobile,
    locale: 'ar-EG',
    colorScheme: theme,
  });
  const page = await context.newPage();
  const url = `${BASE}/${screens[screen].file}?theme=${theme}&lang=ar&static=1`;
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(350);
  return { context, page };
}

const imageRows = [];
const parityRows = [];
const auditRows = [];

for (const screen of Object.keys(screens)) {
  for (const theme of themes) {
    for (const vp of widths) {
      const { context, page } = await open(screen, theme, vp);
      const name = `${screen}-ar-${theme}-${vp.name}.png`;
      const path = join(IMAGES, name);
      await page.screenshot({ path, fullPage: vp.fullPage && screen === 'overview' });
      const buf = readFileSync(path);
      const dims = await page.evaluate(() => ({
        w: document.documentElement.scrollWidth,
        h: document.documentElement.scrollHeight,
        vw: document.documentElement.clientWidth,
      }));
      imageRows.push({
        file: name,
        bytes: statSync(path).size,
        sha256: createHash('sha256').update(buf).digest('hex'),
        css_size: { width: dims.w, height: dims.h },
        viewport: { width: vp.width, height: screen === 'signin' ? vp.signinHeight : vp.height, mobile: vp.mobile },
        full_page: vp.fullPage && screen === 'overview',
      });

      const audit = await page.evaluate(() => {
        const allowed = ['.glass-topbar', '.glass-sidebar', '.glass-modal', '.glass-auth-card', '.glass-video'];
        const blurred = [];
        for (const el of document.querySelectorAll('*')) {
          const cs = getComputedStyle(el);
          if (cs.backdropFilter && cs.backdropFilter !== 'none') {
            const r = el.getBoundingClientRect();
            blurred.push({
              tag: el.tagName.toLowerCase(),
              cls: el.className && String(el.className),
              visible: r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth,
            });
          }
        }
        const allowedMatch = (el) => allowed.some((s) => el.matches(s));
        const outside = blurred.filter((b) => !allowed.some((s) => {
          const probe = document.createElement('div');
          probe.className = s.slice(1);
          return b.cls.split(/\s+/).includes(s.slice(1));
        }));
        const targets = [...document.querySelectorAll('button, input, .nav-item, a.panel-link, .btn')].map((el) => {
          const r = el.getBoundingClientRect();
          const visible = r.width > 0 && r.height > 0 && r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight;
          return { tag: el.tagName.toLowerCase(), cls: String(el.className), w: Math.round(r.width), h: Math.round(r.height), visible };
        }).filter((t) => t.visible);
        return {
          overflow_x: document.documentElement.scrollWidth > document.documentElement.clientWidth,
          scroll_width: document.documentElement.scrollWidth,
          client_width: document.documentElement.clientWidth,
          blurred_count: blurred.length,
          blurred_visible: blurred.filter((b) => b.visible).length,
          blurred,
          glass_outside_allowed: outside.length,
          small_targets: targets.filter((t) => t.w < 44 || t.h < 44),
          fonts: {
            arabic: document.fonts.check('16px IBMPersSansArabic') || document.fonts.check('16px IBMPlexSansArabic'),
            latin: document.fonts.check('16px Inter'),
          },
        };
      });

      auditRows.push({ screen, theme, width: vp.name, ...audit });

      if (screen === 'overview' || screen === 'signin') {
        const geometry = await page.evaluate((sels) => {
          const out = {};
          for (const s of sels) {
            const el = document.querySelector(s);
            if (!el) continue;
            const r = el.getBoundingClientRect();
            out[s] = [Number(r.x.toFixed(2)), Number(r.y.toFixed(2)), Number(r.width.toFixed(2)), Number(r.height.toFixed(2))];
          }
          return out;
        }, GEOMETRY_SELECTORS);
        const html = await page.evaluate(() => document.body.innerHTML);
        const text = await page.evaluate(() => document.body.innerText);
        parityRows.push({ screen, theme, width: vp.name, geometry, html_hash: createHash('sha256').update(html).digest('hex'), text_hash: createHash('sha256').update(text).digest('hex') });
      }

      await context.close();
    }
  }
}

await browser.close();

// Pair light/dark at the same screen+width.
const parity = [];
for (const screen of Object.keys(screens)) {
  for (const vp of widths) {
    const a = parityRows.find((r) => r.screen === screen && r.theme === 'light' && r.width === vp.name);
    const b = parityRows.find((r) => r.screen === screen && r.theme === 'dark' && r.width === vp.name);
    if (!a || !b) continue;
    let maxDelta = 0;
    const mismatches = [];
    for (const key of Object.keys(a.geometry)) {
      const va = a.geometry[key];
      const vb = b.geometry[key];
      if (!vb) { mismatches.push(key); continue; }
      for (let i = 0; i < 4; i += 1) maxDelta = Math.max(maxDelta, Math.abs(va[i] - vb[i]));
    }
    parity.push({
      screen,
      width: vp.name,
      dom_equal: a.html_hash === b.html_hash,
      text_equal: a.text_hash === b.text_hash,
      geometry_max_delta_px: Number(maxDelta.toFixed(2)),
      geometry_ok: maxDelta <= 0.5,
      missing: mismatches,
    });
  }
}

const audit = {
  generated_at: new Date().toISOString(),
  all_overflow_clear: auditRows.every((r) => !r.overflow_x),
  all_targets_ok: auditRows.every((r) => r.small_targets.length === 0),
  all_glass_inside_allowed: auditRows.every((r) => r.glass_outside_allowed === 0),
  fonts_loaded_everywhere: auditRows.every((r) => r.fonts.arabic && r.fonts.latin),
  max_visible_blurred_surfaces: Math.max(...auditRows.map((r) => r.blurred_visible)),
  rows: auditRows,
};

const paritySummary = {
  generated_at: new Date().toISOString(),
  all_dom_equal: parity.every((p) => p.dom_equal),
  all_text_equal: parity.every((p) => p.text_equal),
  all_geometry_ok: parity.every((p) => p.geometry_ok),
  max_delta_px: Math.max(...parity.map((p) => p.geometry_max_delta_px)),
  rows: parity,
};

const manifest = {
  generated_at: new Date().toISOString(),
  renderer: { executable: EXE, device_scale_factor: 2, locale: 'ar-EG' },
  count: imageRows.length,
  images: imageRows,
};

writeFileSync(join(RECEIPTS, 'images-2026-12-12.json'), JSON.stringify(manifest, null, 2));
writeFileSync(join(RECEIPTS, 'parity-2026-12-12.json'), JSON.stringify(paritySummary, null, 2));
writeFileSync(join(RECEIPTS, 'audit-2026-12-12.json'), JSON.stringify(audit, null, 2));

console.log(JSON.stringify({
  images: imageRows.length,
  parity: {
    dom: paritySummary.all_dom_equal,
    text: paritySummary.all_text_equal,
    geometry: paritySummary.all_geometry_ok,
    max_delta_px: paritySummary.max_delta_px,
  },
  audit: {
    overflow_clear: audit.all_overflow_clear,
    targets_ok: audit.all_targets_ok,
    glass_inside_allowed: audit.all_glass_inside_allowed,
    fonts: audit.fonts_loaded_everywhere,
    max_visible_blurred: audit.max_visible_blurred_surfaces,
    small_targets: auditRows.flatMap((r) => r.small_targets.map((t) => `${r.screen}/${r.theme}/${r.width}:${t.cls}`)),
  },
}, null, 2));

if (!paritySummary.all_dom_equal || !paritySummary.all_text_equal || !paritySummary.all_geometry_ok || !audit.all_overflow_clear) {
  process.exit(1);
}
