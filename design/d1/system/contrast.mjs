#!/usr/bin/env node
/**
 * D1 contrast proof.
 *
 * Reads tokens.css, composites every glass layer over every ambient stop over the page
 * colour (the method of the landing token suite), and asserts:
 *   text roles      >= 4.5:1
 *   UI boundaries   >= 3:1
 *   focus ring      >= 3:1
 *
 * Scope is narrowed by spec §5.2, and the narrow rules are what make the exclusions safe:
 *   - `track` is a graphical object; no text is ever placed on it (the fill is measured at 3:1).
 *   - `border-control` is never placed on a primary fill; controls there use `primary-text`.
 *   - on a glass surface the only permitted wash is `tint` at 55-80%, measured at 80%.
 *   - video controls use `video-scrim`, not the light `glass-panel`.
 * Every pair is written to receipts/contrast-2026-12-12.{json,md}; a failure exits 1.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const css = readFileSync(join(here, 'tokens.css'), 'utf8');

function block(selector) {
  const start = css.indexOf(selector);
  if (start < 0) throw new Error(`selector not found: ${selector}`);
  const open = css.indexOf('{', start);
  const close = css.indexOf('}', open);
  return css.slice(open + 1, close);
}

function vars(text) {
  const out = {};
  for (const m of text.matchAll(/--([a-z0-9-]+)\s*:\s*([^;]+);/g)) {
    out[m[1]] = m[2].trim();
  }
  return out;
}

const normalize = (v) => {
  const out = { ...v };
  for (const [k, val] of Object.entries(v)) {
    if (k.startsWith('c-')) out[k.slice(2)] = val;
  }
  return out;
};
const light = normalize(vars(block(':root {')));
const dark = normalize(vars(block("html[data-theme='dark'] {")));
const themes = { light, dark };

const hex = (v) => {
  const m = /^#([0-9a-f]{6})$/i.exec(v);
  if (!m) throw new Error(`not a hex colour: ${v}`);
  return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16));
};
const rgba = (v) => {
  const m = /^rgba\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*\)$/i.exec(v);
  if (!m) throw new Error(`not an rgba colour: ${v}`);
  return { rgb: [Number(m[1]), Number(m[2]), Number(m[3])], a: Number(m[4]) };
};
const over = (front, back, a) => front.map((c, i) => a * c + (1 - a) * back[i]);
const chan = (v) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const lum = (rgb) => 0.2126 * chan(rgb[0]) + 0.7152 * chan(rgb[1]) + 0.0722 * chan(rgb[2]);
const ratio = (a, b) => {
  const la = lum(a);
  const lb = lum(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};

const rows = [];
const add = (mode, kind, fg, bg, value, min) => {
  const r = ratio(hex(value.fg), hex(value.bg));
  rows.push({
    mode,
    kind,
    pair: `${fg} on ${bg}`,
    foreground: value.fg,
    background: value.bg,
    ratio: Number(r.toFixed(2)),
    minimum: min,
    pass: r >= min,
  });
};

const TEXT = 4.5;
const UI = 3;

for (const mode of ['light', 'dark']) {
  const t = themes[mode];
  const solid = {
    bg: t.bg,
    surface: t.surface,
    'surface-raised': t['surface-raised'],
    tint: t.tint,
    'primary-soft': t['primary-soft'],
  };
  const textRoles = ['text', 'text-muted', 'primary', 'accent', 'success', 'warning', 'danger'];
  for (const [surface, color] of Object.entries(solid)) {
    for (const role of textRoles) {
      add(mode, 'text', role, surface, { fg: t[role], bg: color }, TEXT);
    }
  }
  add(mode, 'text', 'primary-text', 'primary', { fg: t['primary-text'], bg: t.primary }, TEXT);
  add(mode, 'text', 'primary-text', 'primary-hover', { fg: t['primary-text'], bg: t['primary-hover'] }, TEXT);
  add(mode, 'text', 'primary-text', 'primary-pressed', { fg: t['primary-text'], bg: t['primary-pressed'] }, TEXT);
  for (const role of ['success', 'warning', 'danger']) {
    add(mode, 'text', role, `${role}-soft`, { fg: t[role], bg: t[`${role}-soft`] }, TEXT);
  }
  add(mode, 'text', 'on-brand', 'brand-panel', { fg: t['on-brand'], bg: t['brand-panel'] }, TEXT);
  add(mode, 'text', 'on-brand-muted', 'brand-panel', { fg: t['on-brand-muted'], bg: t['brand-panel'] }, TEXT);

  for (const surface of ['bg', 'surface', 'surface-raised']) {
    add(mode, 'ui', 'border-control', surface, { fg: t['border-control'], bg: t[surface] }, UI);
    add(mode, 'ui', 'focus', surface, { fg: t.focus, bg: t[surface] }, UI);
  }
  add(mode, 'ui', 'chart-1', 'surface', { fg: t['chart-1'], bg: t.surface }, UI);
  add(mode, 'ui', 'chart-2', 'surface', { fg: t['chart-2'], bg: t.surface }, UI);
  add(mode, 'ui', 'focus-on-primary', 'primary', { fg: t['focus-on-primary'], bg: t.primary }, UI);
  // Progress fill: the track is a graphical object, never a text background (spec §5.2).
  add(mode, 'ui', 'primary', 'track', { fg: t.primary, bg: t.track }, UI);

  // Table header wash: tint 45% over surface. Text never sits on a bare tint/track token.
  const tint = hex(t.tint);
  const surf = hex(t.surface);
  const header = tint.map((c, i) => 0.45 * c + 0.55 * surf[i]);
  for (const role of ['text', 'text-muted']) {
    const r = ratio(hex(t[role]), header);
    rows.push({
      mode, kind: 'text', pair: `${role} on table-header wash`,
      foreground: t[role], background: `rgba(${header.map((n) => Math.round(n)).join(',')},1)`,
      ratio: Number(r.toFixed(2)), minimum: TEXT, pass: r >= TEXT,
    });
  }

  // Glass composites: panel -> ambient stop -> page background.
  const base = hex(t.bg);
  const stops = { 'ambient-1': rgba(t['ambient-1']), 'ambient-2': rgba(t['ambient-2']) };
  for (const panelName of ['glass-panel', 'glass-panel-strong']) {
    const panel = rgba(t[panelName]);
    for (const [stopName, stop] of Object.entries(stops)) {
      const back = over(stop.rgb, base, stop.a);
      const comp = over(panel.rgb, back, panel.a);
      for (const role of textRoles) {
        const r = ratio(hex(t[role]), comp);
        rows.push({
          mode,
          kind: 'glass-text',
          pair: `${role} on ${panelName} / ${stopName}`,
          foreground: t[role],
          background: `rgba(${comp.map((n) => Math.round(n)).join(',')},1)`,
          ratio: Number(r.toFixed(2)),
          minimum: TEXT,
          pass: r >= TEXT,
        });
      }
      for (const role of ['border-control', 'focus']) {
        const r = ratio(hex(t[role]), comp);
        rows.push({
          mode,
          kind: 'glass-ui',
          pair: `${role} on ${panelName} / ${stopName}`,
          foreground: t[role],
          background: `rgba(${comp.map((n) => Math.round(n)).join(',')},1)`,
          ratio: Number(r.toFixed(2)),
          minimum: UI,
          pass: r >= UI,
        });
      }
      // Hover/pressed wash on a glass surface. Spec §7.1 allows `tint` at 55-80%;
      // 80% is the darkest end and therefore the worst case for every text role.
      const wash = over(hex(t.tint), comp, 0.8);
      for (const role of textRoles) {
        const r = ratio(hex(t[role]), wash);
        rows.push({
          mode,
          kind: 'glass-wash-text',
          pair: `${role} on tint 80% over ${panelName} / ${stopName}`,
          foreground: t[role],
          background: `rgba(${wash.map((n) => Math.round(n)).join(',')},1)`,
          ratio: Number(r.toFixed(2)),
          minimum: TEXT,
          pass: r >= TEXT,
        });
      }
    }
  }

  // The real modal composite: panelStrong over the scrim over the ambient field.
  const overlay = rgba(t.overlay);
  for (const [stopName, stop] of Object.entries(stops)) {
    const ambient = over(stop.rgb, base, stop.a);
    const scrimmed = over(overlay.rgb, ambient, overlay.a);
    const modal = over(rgba(t['glass-panel-strong']).rgb, scrimmed, rgba(t['glass-panel-strong']).a);
    for (const role of textRoles) {
      const r = ratio(hex(t[role]), modal);
      rows.push({
        mode, kind: 'modal-text', pair: `${role} on modal over scrim / ${stopName}`,
        foreground: t[role], background: `rgba(${modal.map((n) => Math.round(n)).join(',')},1)`,
        ratio: Number(r.toFixed(2)), minimum: TEXT, pass: r >= TEXT,
      });
    }
    for (const role of ['border-control', 'focus']) {
      const r = ratio(hex(t[role]), modal);
      rows.push({
        mode, kind: 'modal-ui', pair: `${role} on modal over scrim / ${stopName}`,
        foreground: t[role], background: `rgba(${modal.map((n) => Math.round(n)).join(',')},1)`,
        ratio: Number(r.toFixed(2)), minimum: UI, pass: r >= UI,
      });
    }
  }

  // Video controls: glass over a mandatory scrim, over the worst frame the player can show.
  const scrim = rgba(t['video-scrim']);
  for (const frame of ['#FFFFFF', '#000000']) {
    const comp = over(scrim.rgb, hex(frame), scrim.a);
    const r = ratio(hex('#FFFFFF'), comp);
    rows.push({
      mode, kind: 'video-text', pair: `white glyph on video scrim over ${frame}`,
      foreground: '#FFFFFF', background: `rgba(${comp.map((n) => Math.round(n)).join(',')},1)`,
      ratio: Number(r.toFixed(2)), minimum: TEXT, pass: r >= TEXT,
    });
  }
}

const failures = rows.filter((r) => !r.pass);
const summary = {
  generated_at: new Date().toISOString(),
  source: 'design/d1/system/tokens.css',
  total_pairs: rows.length,
  failures: failures.length,
  by_mode: Object.fromEntries(
    ['light', 'dark'].map((m) => {
      const set = rows.filter((r) => r.mode === m);
      const worst = set.reduce((a, b) => (a.ratio <= b.ratio ? a : b));
      return [m, {
        pairs: set.length,
        passed: set.filter((r) => r.pass).length,
        worst_pair: worst.pair,
        worst_ratio: worst.ratio,
      }];
    }),
  ),
  by_kind: Object.fromEntries(
    [...new Set(rows.map((r) => r.kind))].map((k) => {
      const set = rows.filter((r) => r.kind === k);
      const worst = set.reduce((a, b) => (a.ratio <= b.ratio ? a : b));
      return [k, { pairs: set.length, passed: set.filter((r) => r.pass).length, worst_ratio: worst.ratio, worst_pair: worst.pair }];
    }),
  ),
};

mkdirSync(join(here, 'receipts'), { recursive: true });
writeFileSync(join(here, 'receipts', 'contrast-2026-12-12.json'), JSON.stringify({ summary, rows }, null, 2));

const md = [];
md.push('# D1 contrast proof — measured');
md.push('');
md.push(`Generated: ${summary.generated_at}`);
md.push(`Source: \`${summary.source}\``);
md.push('');
md.push('Method: WCAG relative luminance over sRGB; glass pairs are composited (panel → ambient stop → page).');
md.push('');
md.push(`**Total pairs: ${summary.total_pairs}; failures: ${summary.failures}.**`);
md.push('');
for (const mode of ['light', 'dark']) {
  const s = summary.by_mode[mode];
  md.push(`- ${mode}: ${s.passed}/${s.pairs} pass; worst ${s.worst_ratio}:1 (${s.worst_pair})`);
}
md.push('');
md.push('| Mode | Kind | Pair | Ratio | Min | Pass |');
md.push('|---|---|---|---:|---:|---|');
for (const r of rows) {
  md.push(`| ${r.mode} | ${r.kind} | ${r.pair} | ${r.ratio} | ${r.minimum} | ${r.pass ? 'yes' : 'NO'} |`);
}
writeFileSync(join(here, 'receipts', 'contrast-2026-12-12.md'), md.join('\n'));

console.log(JSON.stringify(summary, null, 2));
if (failures.length) {
  console.error(`FAIL: ${failures.length} pairs below threshold`);
  process.exit(1);
}
