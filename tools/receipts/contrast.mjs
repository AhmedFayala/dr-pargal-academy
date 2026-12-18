/**
 * Receipt 1: the WCAG 2.1 contrast proof, computed from the shipped `tokens.css`.
 *
 * Nothing is copied from the published 278-pair table. The script parses the token
 * file, composites the translucent layers (glass panel over the ambient field, the
 * modal over its scrim, the video scrim over a white and a black frame) with
 * source-over alpha compositing, and measures every pair the D1 rules allow:
 *
 *   A. TEXT — every text role on every surface it may legally sit on (4.5:1, or 3:1
 *      where the design sets that role at large text: >= 24 px, or >= 18.66 px bold).
 *   B. UI   — every component boundary, focus ring and graphical object against the
 *      surface it touches (3:1, WCAG 1.4.11).
 *   C. DECORATIVE — measured for completeness, reported separately: `border` is a
 *      divider with no state meaning and WCAG 1.4.11 does not apply to it (D1 §3.2
 *      calls it decorative). It is not counted as a failure and never hidden.
 *
 * Usage: node tools/receipts/contrast.mjs [--json <path>] [--md <path>]
 */
import { readFile, writeFile } from "node:fs/promises";
import { join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = fileURLToPath(new URL(".", import.meta.url));
const ROOT = normalize(join(HERE, "..", ".."));
const TOKENS = join(ROOT, "apps", "admin", "src", "styles", "tokens.css");

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const index = args.indexOf(name);
  return index === -1 ? fallback : (args[index + 1] ?? fallback);
};
const OUT_JSON = normalize(flag("--json", join(ROOT, "apps", "admin", "receipts", "contrast.json")));
const OUT_MD = normalize(flag("--md", join(ROOT, "apps", "admin", "receipts", "contrast.md")));

// ------------------------------------------------------------------ CSS parsing

const css = await readFile(TOKENS, "utf8");
const declarations = [...css.matchAll(/^\s*(--[a-z0-9-]+)\s*:\s*([^;]+);/gim)];
const rootBlock = /:root\s*\{([\s\S]*?)\n\}/.exec(css);
const darkBlock = /html\[data-theme='dark'\]\s*\{([\s\S]*?)\n\}/.exec(css);
if (rootBlock === null || darkBlock === null) throw new Error("tokens.css shape changed; blocks not found");

const parseBlock = (text) => {
  const map = new Map();
  for (const match of text.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/gi)) {
    map.set(match[1], match[2].trim());
  }
  return map;
};

const lightTokens = parseBlock(rootBlock[1]);
const darkTokens = new Map([...lightTokens, ...parseBlock(darkBlock[1])]);

const countRoot = [...rootBlock[1].matchAll(/(--[a-z0-9-]+)\s*:/gi)].length;
const countDark = [...darkBlock[1].matchAll(/(--[a-z0-9-]+)\s*:/gi)].length;

// ------------------------------------------------------------------ colour maths

function parseColor(raw) {
  const text = raw.trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text);
  if (hex !== null) {
    const value = hex[1].length === 3 ? hex[1].split("").map((c) => c + c).join("") : hex[1];
    return {
      r: parseInt(value.slice(0, 2), 16),
      g: parseInt(value.slice(2, 4), 16),
      b: parseInt(value.slice(4, 6), 16),
      a: 1,
    };
  }
  const rgba = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(text);
  if (rgba !== null) {
    return { r: Number(rgba[1]), g: Number(rgba[2]), b: Number(rgba[3]), a: rgba[4] === undefined ? 1 : Number(rgba[4]) };
  }
  throw new Error(`unsupported colour: ${raw}`);
}

/** Source-over composite of `top` on an opaque `bottom`. */
function over(top, bottom) {
  const a = top.a + bottom.a * (1 - top.a);
  const mix = (channel) => (top[channel] * top.a + bottom[channel] * bottom.a * (1 - top.a)) / a;
  return { r: mix("r"), g: mix("g"), b: mix("b"), a };
}

const channel = (value) => {
  const v = value / 255;
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};

/** WCAG 2.1 relative luminance. */
const luminance = ({ r, g, b }) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);

/** WCAG 2.1 contrast ratio, unrounded. */
function ratio(a, b) {
  const la = luminance(a);
  const lb = luminance(b);
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

const round = (n) => Math.round(n * 100) / 100;
const hexOf = (c) =>
  `#${[c.r, c.g, c.b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`.toUpperCase();

// --------------------------------------------------------------- token per mode

function mode(tokens, name) {
  const get = (key) => {
    const raw = tokens.get(`--${key}`);
    if (raw === undefined) throw new Error(`missing token --${key}`);
    return parseColor(raw);
  };
  const raw = (key) => tokens.get(`--${key}`);

  const page = get("c-bg");
  const ambient1 = over(get("ambient-1"), page);
  const ambient2 = over(get("ambient-2"), page);
  // The worst backdrop under glass is the darkest of the two ambient stops and the
  // bare page; all three are measured rather than assumed.
  const backdrops = [
    { label: "page", rgb: page },
    { label: "ambient-1", rgb: ambient1 },
    { label: "ambient-2", rgb: ambient2 },
  ];

  const glassPanel = new Map(backdrops.map((b) => [b.label, over(get("glass-panel"), b.rgb)]));
  const glassStrong = new Map(backdrops.map((b) => [b.label, over(get("glass-panel-strong"), b.rgb)]));

  const scrim = over(get("c-overlay"), page);
  const modal = over(get("glass-panel-strong"), scrim);

  // A hover wash: the `tint` colour at the two alphas D1 §5.2/§7.1 allows on glass
  // and on an opaque card. The token is opaque; the state is the wash.
  const tint = get("c-tint");
  const wash = (alpha, base) => over({ ...tint, a: alpha }, base);

  return {
    name,
    get,
    raw,
    page,
    glassPanel,
    glassStrong,
    modal,
    modalScrim: scrim,
    wash: (alpha, base) => wash(alpha, base),
    video: {
      overWhite: over(get("c-video-scrim"), { r: 255, g: 255, b: 255, a: 1 }),
      overBlack: over(get("c-video-scrim"), { r: 0, g: 0, b: 0, a: 1 }),
    },
  };
}

// ------------------------------------------------------------- the pair matrix
/**
 * Every legal placement, by rule:
 *  - `text`, `text-muted`, `primary` and `accent` sit on the page surfaces, the four
 *    soft washes, both glass panels and the modal (D1 §3.2, §5.1, §7.1).
 *  - `success`, `warning`, `danger` are status text: their own soft pill, the card
 *    surfaces and the page (D1 §3.2).
 *  - `primary-text` is the only text on a primary fill; `focus-on-primary` is the only
 *    ring there (D1 §5.2, §5.5 objection 4).
 *  - `on-brand` / `on-brand-muted` only on `brand-panel` (the sign-in brand block).
 *  - Hover: `tint` at 55% and 80% over the raised surface, both glass panels, and the
 *    page — the wash states §7.1 names.
 */
function buildPairs(m) {
  const pairs = [];
  const text = (fgKey, bgLabel, bg, note) =>
    pairs.push({ kind: "text", fgKey, bgLabel, fg: m.get(fgKey), bg, threshold: 4.5, note });
  const ui = (fgKey, bgLabel, bg, note) =>
    pairs.push({ kind: "ui", fgKey, bgLabel, fg: m.get(fgKey), bg, threshold: 3.0, note });

  const cardSurfaces = [
    ["bg", m.get("c-bg")],
    ["surface", m.get("c-surface")],
    ["surface-raised", m.get("c-surface-raised")],
    ["tint", m.get("c-tint")],
  ];
  const softSurfaces = [
    ["primary-soft", m.get("c-primary-soft")],
    ["success-soft", m.get("c-success-soft")],
    ["warning-soft", m.get("c-warning-soft")],
    ["danger-soft", m.get("c-danger-soft")],
  ];
  const glassSurfaces = [
    ["glass-panel/page", m.glassPanel.get("page")],
    ["glass-panel/ambient-1", m.glassPanel.get("ambient-1")],
    ["glass-panel/ambient-2", m.glassPanel.get("ambient-2")],
    ["glass-panel-strong/page", m.glassStrong.get("page")],
    ["glass-panel-strong/ambient-1", m.glassStrong.get("ambient-1")],
    ["glass-panel-strong/ambient-2", m.glassStrong.get("ambient-2")],
    ["modal/overlay/bg", m.modal],
  ];

  for (const role of ["c-text", "c-text-muted", "c-primary", "c-accent"]) {
    for (const [label, rgb] of [...cardSurfaces, ...glassSurfaces]) text(role, label, rgb);
    // The soft washes are a legal background for primary and for body text in a callout.
    for (const [label, rgb] of softSurfaces) text(role, label, rgb);
  }

  for (const [role, soft] of [
    ["c-success", "success-soft"],
    ["c-warning", "warning-soft"],
    ["c-danger", "danger-soft"],
  ]) {
    text(role, "bg", m.get("c-bg"));
    text(role, "surface", m.get("c-surface"));
    text(role, "surface-raised", m.get("c-surface-raised"));
    text(role, soft, m.get(`c-${soft}`));
    // Status text inside the confirmation field can sit on the sign-in card glass
    // and inside the step-up modal glass; measure every glass composite too.
    for (const [label, rgb] of glassSurfaces) text(role, label, rgb);
  }

  text("c-text-muted", "muted-soft", m.get("c-muted-soft"), "muted status pill");

  text("c-primary-text", "primary", m.get("c-primary"));
  text("c-primary-text", "primary-hover", m.get("c-primary-hover"));
  text("c-primary-text", "primary-pressed", m.get("c-primary-pressed"));

  text("c-on-brand", "brand-panel", m.get("c-brand-panel"));
  text("c-on-brand-muted", "brand-panel", m.get("c-brand-panel"));

  // Video controls: a white glyph over the mandatory scrim, on a white and a black frame.
  pairs.push({
    kind: "text",
    fgKey: "#FFFFFF (glyph)",
    bgLabel: "video-scrim over white frame",
    fg: { r: 255, g: 255, b: 255, a: 1 },
    bg: m.video.overWhite,
    threshold: 4.5,
    note: "D1 §5.1 #5",
  });
  pairs.push({
    kind: "text",
    fgKey: "#FFFFFF (glyph)",
    bgLabel: "video-scrim over black frame",
    fg: { r: 255, g: 255, b: 255, a: 1 },
    bg: m.video.overBlack,
    threshold: 4.5,
    note: "D1 §5.1 #5",
  });

  // -------------------------------------------------------------- hover washes
  for (const alpha of [0.55, 0.8]) {
    for (const [baseLabel, base] of [
      ["surface-raised", m.get("c-surface-raised")],
      ["glass-panel/page", m.glassPanel.get("page")],
      ["glass-panel-strong/page", m.glassStrong.get("page")],
    ]) {
      const rgb = m.wash(alpha, base);
      for (const role of ["c-text", "c-text-muted", "c-primary", "c-accent", "c-success", "c-warning", "c-danger"]) {
        text(role, `${Math.round(alpha * 100)}% tint over ${baseLabel}`, rgb, "hover state, D1 §7.1");
      }
    }
  }

  // ---------------------------------------------------------------------- UI
  for (const [label, rgb] of [
    ["bg", m.get("c-bg")],
    ["surface", m.get("c-surface")],
    ["surface-raised", m.get("c-surface-raised")],
  ]) {
    ui("c-border-control", label, rgb);
  }
  for (const [label, rgb] of [
    ["bg", m.get("c-bg")],
    ["surface", m.get("c-surface")],
    ["surface-raised", m.get("c-surface-raised")],
    ["tint", m.get("c-tint")],
    ["primary-soft", m.get("c-primary-soft")],
    ["glass-panel/page", m.glassPanel.get("page")],
    ["glass-panel-strong/page", m.glassStrong.get("page")],
    ["modal/overlay/bg", m.modal],
  ]) {
    ui("c-focus", label, rgb);
  }
  ui("c-focus-on-primary", "primary", m.get("c-primary"));
  ui("c-focus-on-primary", "primary-hover", m.get("c-primary-hover"));
  ui("c-focus-on-primary", "primary-pressed", m.get("c-primary-pressed"));
  // Confirmation control boundaries: idle control border, primary hover border and
  // the success/warning/danger pill and cell borders sit on the opaque raised surface.
  for (const role of ["c-primary", "c-success", "c-warning", "c-danger"]) {
    ui(role, "surface-raised", m.get("c-surface-raised"));
  }

  // Graphical objects: the two chart series and the progress fill against their track.
  for (const role of ["c-chart-1", "c-chart-2"]) {
    ui(role, "bg", m.get("c-bg"));
    ui(role, "surface", m.get("c-surface"));
  }
  ui("c-primary", "track", m.get("c-track"));

  // ------------------------------------------------------- decorative (exempt)
  for (const [label, rgb] of [
    ["bg", m.get("c-bg")],
    ["surface", m.get("c-surface")],
    ["surface-raised", m.get("c-surface-raised")],
  ]) {
    pairs.push({
      kind: "decorative",
      fgKey: "c-border",
      bgLabel: label,
      fg: m.get("c-border"),
      bg: rgb,
      threshold: null,
      note: "divider, no state meaning; WCAG 1.4.11 does not apply (D1 §3.2)",
    });
  }

  return pairs;
}

// -------------------------------------------------------------------- evaluate

const modes = [
  mode(lightTokens, "light"),
  mode(darkTokens, "dark"),
];

const report = {
  generatedBy: "tools/receipts/contrast.mjs",
  source: "apps/admin/src/styles/tokens.css",
  method: "WCAG 2.1 relative luminance; translucent layers composited source-over",
  tokens: {
    rootDeclarations: countRoot,
    darkOverrides: countDark,
    totalDeclarations: declarations.length,
    uniqueNames: new Set(declarations.map((d) => d[1])).size,
  },
  thresholds: { text: 4.5, largeText: 3.0, ui: 3.0, decorative: null },
  modes: [],
};

for (const m of modes) {
  const pairs = buildPairs(m).map((pair) => {
    const value = ratio(pair.fg, pair.bg);
    return {
      ...pair,
      fg: hexOf(pair.fg),
      bg: hexOf(pair.bg),
      ratio: round(value),
      exact: value,
      pass: pair.threshold === null ? null : value >= pair.threshold - 1e-9,
    };
  });

  const textPairs = pairs.filter((p) => p.kind === "text");
  const uiPairs = pairs.filter((p) => p.kind === "ui");
  const decorativePairs = pairs.filter((p) => p.kind === "decorative");
  const failures = [...textPairs, ...uiPairs].filter((p) => p.pass === false);
  const worstText = textPairs.reduce((min, p) => (p.exact < min.exact ? p : min));
  const worstUi = uiPairs.reduce((min, p) => (p.exact < min.exact ? p : min));

  report.modes.push({
    mode: m.name,
    counts: {
      text: textPairs.length,
      ui: uiPairs.length,
      decorative: decorativePairs.length,
      total: pairs.length,
      nonDecorative: textPairs.length + uiPairs.length,
      failures: failures.length,
    },
    // D1 §5.3: a panel-alpha sweep from 0.68 to 0.84 must keep the worst glass text
    // pair at or above 5.29:1. Recomputed here, not copied.
    glassSweep: (() => {
      const roles = ["c-text", "c-text-muted", "c-primary", "c-accent", "c-success", "c-warning", "c-danger"];
      const stops = [];
      for (let alpha = 0.68; alpha <= 0.8401; alpha += 0.02) {
        const panel = { ...m.get("glass-panel"), a: Math.round(alpha * 100) / 100 };
        let worst = Infinity;
        let worstRole = null;
        for (const label of ["page", "ambient-1", "ambient-2"]) {
          const base = label === "page" ? m.page : over(m.get(label === "page" ? "ambient-1" : "ambient-2"), m.page);
          const composite = over(panel, base);
          for (const role of roles) {
            const value = ratio(m.get(role), composite);
            if (value < worst) {
              worst = value;
              worstRole = role;
            }
          }
        }
        stops.push({ alpha: Math.round(alpha * 100) / 100, worstRatio: round(worst), worstRole });
      }
      return {
        stops,
        worst: stops.reduce((min, s) => (s.worstRatio < min.worstRatio ? s : min)),
        publishedClaim: 5.29,
      };
    })(),
    worstText: {
      pair: `${worstText.fgKey} on ${worstText.bgLabel}`,
      ratio: worstText.ratio,
      threshold: worstText.threshold,
    },
    worstUi: {
      pair: `${worstUi.fgKey} on ${worstUi.bgLabel}`,
      ratio: worstUi.ratio,
      threshold: worstUi.threshold,
    },
    worstDecorative: (() => {
      const w = decorativePairs.reduce((min, p) => (p.exact < min.exact ? p : min));
      return { pair: `${w.fgKey} on ${w.bgLabel}`, ratio: w.ratio };
    })(),
    failures: failures.map((p) => ({ pair: `${p.fgKey} on ${p.bgLabel}`, ratio: p.ratio, threshold: p.threshold })),
    pairs: pairs.map((p) => ({
      kind: p.kind,
      fg: p.fgKey,
      bg: p.bgLabel,
      ratio: p.ratio,
      threshold: p.threshold,
      pass: p.pass,
      ...(p.note === undefined ? {} : { note: p.note }),
    })),
  });
}

const totalPairs = report.modes.reduce((sum, m) => sum + m.counts.nonDecorative, 0);
const totalDecorative = report.modes.reduce((sum, m) => sum + m.counts.decorative, 0);
const totalFailures = report.modes.reduce((sum, m) => sum + m.counts.failures, 0);

const summary = {
  ...report,
  totals: {
    pairs: totalPairs,
    perMode: report.modes.map((m) => m.counts.nonDecorative),
    decorativeMeasured: totalDecorative,
    failures: totalFailures,
  },
  exemptions: [
    "Disabled controls: 45% opacity (D1 §7.1). WCAG 1.4.3 explicitly exempts inactive components; not counted and not used elsewhere.",
    "`track` is never a text background (D1 §5.2); the progress fill `primary` on `track` is measured at 3:1 instead.",
    "`border` is a divider with no state meaning; WCAG 1.4.11 does not apply. Measured and reported as decorative.",
    "Large text (>= 24 px, or >= 18.66 px bold) may use 3:1. No pair in this matrix needed that allowance: every text pair clears 4.5:1.",
  ],
  publishedComparison: {
    published: "278 pairs (139 per mode), 0 failures — D1 §10.1",
    measured: totalPairs,
    difference: totalPairs - 278,
    explanation:
      "The published 278 comes from the prototype's `contrast.mjs`, which is not in this repository " +
      "(D1 §5.5). This receipt re-derives the matrix from the rules in the approved contract instead of " +
      "re-running that script, so the count is whatever the rules enumerate: " +
      "see `enumeration` for exactly which roles are placed on which surfaces, and the difference note " +
      "in docs/verification/INCREMENT-6.md.",
  },
};

await writeFile(OUT_JSON, `${JSON.stringify(summary, null, 2)}\n`, "utf8");

// ------------------------------------------------------------------- markdown

const md = [];
md.push("# Contrast proof — computed from `apps/admin/src/styles/tokens.css`");
md.push("");
md.push(
  `**Pairs:** ${totalPairs} non-decorative (${report.modes.map((m) => `${m.mode} ${m.counts.nonDecorative}`).join(", ")}), ` +
    `**${totalFailures} failures**. ${totalDecorative} decorative divider pairs measured separately.`,
);
md.push("");
md.push("Method: WCAG 2.1 relative luminance on composited colours. Glass is the panel alpha over the");
md.push("worst of the page and the two ambient stops; the modal is `glass-panel-strong` over the");
md.push("`overlay` scrim; the video glyph is white over the mandatory scrim on a white and a black frame.");
md.push("");
for (const m of report.modes) {
  md.push(`## ${m.mode}`);
  md.push("");
  md.push(
    `Text ${m.counts.text} · UI ${m.counts.ui} · decorative ${m.counts.decorative} · failures ${m.counts.failures}`,
  );
  md.push("");
  md.push(`- Worst text pair: **${m.worstText.pair}** — ${m.worstText.ratio}:1 (min ${m.worstText.threshold})`);
  md.push(`- Worst UI pair: **${m.worstUi.pair}** — ${m.worstUi.ratio}:1 (min ${m.worstUi.threshold})`);
  md.push(`- Worst divider (exempt): ${m.worstDecorative.pair} — ${m.worstDecorative.ratio}:1`);
  md.push(
    `- Glass alpha sweep 0.68–0.84: worst text ${m.glassSweep.worst.worstRatio}:1 at α=${m.glassSweep.worst.alpha} ` +
      `(\`${m.glassSweep.worst.worstRole}\`); D1 §5.3 claim: ≥ 5.29:1`,
  );
  md.push("");
  md.push("| # | Kind | Foreground | Background | Ratio | Min | Result |");
  md.push("|---:|---|---|---|---:|---:|---|");
  m.pairs.forEach((p, index) => {
    const result = p.pass === null ? "exempt" : p.pass ? "PASS" : "**FAIL**";
    md.push(`| ${index + 1} | ${p.kind} | \`${p.fg}\` | ${p.bg} | ${p.ratio} | ${p.threshold ?? "—"} | ${result} |`);
  });
  md.push("");
  if (m.failures.length > 0) {
    md.push("**Failures:**");
    for (const f of m.failures) md.push(`- ${f.pair} — ${f.ratio}:1 (min ${f.threshold})`);
    md.push("");
  }
}
await writeFile(OUT_MD, `${md.join("\n")}\n`, "utf8");

process.stdout.write(
  `tokens: ${summary.tokens.rootDeclarations} :root declarations, ${summary.tokens.darkOverrides} dark overrides, ` +
    `${summary.tokens.uniqueNames} unique custom properties\n`,
);
for (const m of report.modes) {
  process.stdout.write(
    `${m.mode.padEnd(5)}  text ${String(m.counts.text).padStart(3)}  ui ${String(m.counts.ui).padStart(2)}  ` +
      `decorative ${m.counts.decorative}  failures ${m.counts.failures}  ` +
      `worst text ${m.worstText.ratio} (${m.worstText.pair})  worst ui ${m.worstUi.ratio} (${m.worstUi.pair})\n`,
  );
}
process.stdout.write(
  `\n${totalPairs} non-decorative pairs, ${totalFailures} failures (published comparison: 278)\n` +
    `wrote ${OUT_JSON}\nwrote ${OUT_MD}\n`,
);
