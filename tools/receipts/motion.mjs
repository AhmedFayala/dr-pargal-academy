/**
 * Receipt 4: motion.
 *
 * Part A is static: every `transition` and `animation` declared in app.css is
 * enumerated with its selector and line, its duration resolved from the motion tokens
 * (no duration is hard-coded in the checker), its animated properties read from the
 * @keyframes blocks, and the reduced-motion block checked for the four guarantees.
 *
 * Part B is runtime: the built app is driven over CDP and `document.getAnimations()`
 * is read after the interactions that actually animate — opening the More sheet, the
 * navigation drawer, and hovering a button — once with motion allowed and once with
 * `prefers-reduced-motion: reduce` emulated.
 *
 * Usage: node tools/receipts/motion.mjs [--port 4187] [--json <path>] [--md <path>]
 */
import { readFile, writeFile } from "node:fs/promises";
import { join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

import { launchChromium, sleep } from "./lib/cdp.mjs";

const HERE = fileURLToPath(new URL(".", import.meta.url));
const ROOT = normalize(join(HERE, "..", ".."));
const APP_CSS = join(ROOT, "apps", "admin", "src", "styles", "app.css");
const TOKENS_CSS = join(ROOT, "apps", "admin", "src", "styles", "tokens.css");

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const index = args.indexOf(name);
  return index === -1 ? fallback : (args[index + 1] ?? fallback);
};
const PORT = Number(flag("--server-port", "4187"));
const BASE = flag("--base", `http://127.0.0.1:${PORT}`);
const OUT_JSON = normalize(flag("--json", join(ROOT, "apps", "admin", "receipts", "motion.json")));
const OUT_MD = normalize(flag("--md", join(ROOT, "apps", "admin", "receipts", "motion.md")));

// ------------------------------------------------------------------ durations

const tokenCss = await readFile(TOKENS_CSS, "utf8");
const durations = new Map();
for (const match of tokenCss.matchAll(/(--motion-[a-z]+)\s*:\s*(\d+(?:\.\d+)?)(ms|s);/g)) {
  durations.set(match[1], match[3] === "s" ? Number(match[2]) * 1000 : Number(match[2]));
}

function resolveDuration(text) {
  const token = /var\((--motion-[a-z]+)\)/.exec(text);
  if (token !== null) {
    if (!durations.has(token[1])) throw new Error(`unknown motion token ${token[1]}`);
    return { ms: durations.get(token[1]), from: token[1] };
  }
  const literal = /(-?\d*\.?\d+)(ms|s)\b/.exec(text);
  if (literal !== null) {
    return { ms: literal[2] === "s" ? Number(literal[1]) * 1000 : Number(literal[1]), from: "literal" };
  }
  return null;
}

// --------------------------------------------------------------------- parsing

const rawCss = await readFile(APP_CSS, "utf8");
// Comments are blanked (newlines kept) so a comment before a rule cannot become part
// of that rule's selector — `@keyframes drawer-in-end` is preceded by one.
const css = rawCss.replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, " "));
const lines = css.split("\n");
const lineOf = (index) => css.slice(0, index).split("\n").length;

const splitTopLevel = (value) => {
  const parts = [];
  let depth = 0;
  let current = "";
  for (const char of value) {
    if (char === "(") depth += 1;
    if (char === ")") depth -= 1;
    if (char === "," && depth === 0) {
      parts.push(current.trim());
      current = "";
      continue;
    }
    current += char;
  }
  if (current.trim() !== "") parts.push(current.trim());
  return parts;
};

const blocks = [];
const keyframes = new Map();
{
  let index = 0;
  const stack = [];
  let buffer = "";
  let selectorStart = 0;
  while (index < css.length) {
    const char = css[index];
    if (char === "{") {
      stack.push({ selector: buffer.trim().replace(/\s+/g, " "), start: selectorStart });
      buffer = "";
      index += 1;
      selectorStart = index;
      continue;
    }
    if (char === "}") {
      const frame = stack.pop();
      const parent = stack[stack.length - 1];
      if (frame !== undefined && parent !== undefined && parent.selector.startsWith("@keyframes")) {
        // A keyframe step (from / to / 42%) belongs to the enclosing @keyframes.
        const name = parent.selector.replace("@keyframes", "").trim();
        const entry = keyframes.get(name) ?? { name, properties: new Set(), steps: [] };
        for (const declaration of buffer.split(";")) {
          const [prop, ...rest] = declaration.split(":");
          if (prop === undefined || rest.length === 0) continue;
          const clean = prop.trim();
          if (clean === "" || clean.startsWith("/*")) continue;
          entry.properties.add(clean);
          entry.steps.push(`${frame.selector}: ${declaration.trim().replace(/\s+/g, " ")}`);
        }
        keyframes.set(name, entry);
      } else if (frame !== undefined && !frame.selector.startsWith("@keyframes")) {
        const declarations = buffer
          .split(";")
          .map((d) => d.trim())
          .filter((d) => d !== "" && !d.startsWith("/*") && d.includes(":"));
        const context = stack.map((item) => item.selector).join(" > ");
        blocks.push({
          selector: frame.selector,
          context,
          line: lineOf(frame.start),
          declarations,
        });
      }
      buffer = "";
      index += 1;
      selectorStart = index;
      continue;
    }
    buffer += char;
    index += 1;
  }
}

const transitions = [];
const animations = [];
const otherMotion = [];

for (const block of blocks) {
  for (const declaration of block.declarations) {
    const colon = declaration.indexOf(":");
    const property = declaration.slice(0, colon).trim();
    let value = declaration.slice(colon + 1).trim();
    // Drop a `!important` for resolution but remember it.
    const important = /!important/.test(value);
    value = value.replace(/!important/, "").trim();

    if (property === "transition" || property === "transition-duration" || property === "animation" || property === "animation-duration" || property === "animation-name" || property === "animation-iteration-count") {
      for (const part of splitTopLevel(value)) {
        const duration = resolveDuration(part);
        if (property === "transition") {
          const prop = part.split(/\s+/)[0];
          transitions.push({
            selector: block.selector,
            context: block.context,
            line: block.line,
            property: prop,
            durationMs: duration === null ? null : duration.ms,
            durationFrom: duration === null ? null : duration.from,
            raw: part,
          });
        } else if (property === "animation") {
          const words = part.split(/\s+/);
          const name = words.find((w) => /^[a-z-]+$/i.test(w) && !["infinite", "linear", "ease", "ease-in", "ease-out", "ease-in-out", "normal", "reverse", "alternate", "forwards", "backwards", "both", "none", "running", "paused"].includes(w));
          const iteration = /infinite/.test(part) ? "infinite" : "1";
          animations.push({
            selector: block.selector,
            context: block.context,
            line: block.line,
            name: name ?? null,
            durationMs: duration === null ? null : duration.ms,
            durationFrom: duration === null ? null : duration.from,
            iterations: iteration,
            raw: part,
          });
        } else if (property !== "transition-duration" && property !== "animation-duration" && property !== "animation-name" && property !== "animation-iteration-count") {
          void 0;
        }
      }
    } else if (/transform|filter|backdrop|width|height|top|left|margin|padding/.test(property) && block.context.includes("@media")) {
      otherMotion.push({ selector: block.selector, context: block.context, line: block.line, property, value });
    }
  }
}

// Reduced-motion block: find the @media (prefers-reduced-motion: reduce) region and
// slice to its matching closing brace.
const reducedIndex = css.indexOf("@media (prefers-reduced-motion: reduce)");
const reducedSource = (() => {
  if (reducedIndex === -1) return "";
  const open = css.indexOf("{", reducedIndex);
  let depth = 0;
  for (let i = open; i < css.length; i += 1) {
    if (css[i] === "{") depth += 1;
    if (css[i] === "}") {
      depth -= 1;
      if (depth === 0) return css.slice(open + 1, i).trim();
    }
  }
  return "";
})();
const reducedChecks = {
  blockPresent: reducedIndex !== -1,
  zeroesAnimationDuration: /animation-duration:\s*0\.01ms\s*!important/.test(reducedSource),
  zeroesTransitionDuration: /transition-duration:\s*0\.01ms\s*!important/.test(reducedSource),
  stopsIteration: /animation-iteration-count:\s*1\s*!important/.test(reducedSource),
  scrollBehaviorAuto: /scroll-behavior:\s*auto\s*!important/.test(reducedSource),
  resetsTransforms:
    /transform:\s*none\s*!important/.test(reducedSource) &&
    [".modal", ".drawer", ".toast", ".skip-link"].every((cls) => reducedSource.includes(cls)),
  spinnerExceptionDocumented: /\.btn__spinner[\s\S]*?900ms\s*!important/.test(reducedSource),
  source: reducedSource.trim(),
};

// ------------------------------------------------------------------ assertions

const ALLOWED_TRANSITION_PROPS = new Set([
  "background-color",
  "border-color",
  "color",
  "opacity",
  "transform",
  "fill",
  "stroke",
  "outline-color",
  "box-shadow",
]);
const ALLOWED_ANIMATED_PROPS = new Set(["transform", "opacity"]);

const failures = [];
const maxTransition = transitions.reduce((max, t) => Math.max(max, t.durationMs ?? 0), 0);
const maxAnimation = animations
  .filter((a) => a.iterations !== "infinite")
  .reduce((max, a) => Math.max(max, a.durationMs ?? 0), 0);
const infiniteAnimations = animations.filter((a) => a.iterations === "infinite");

for (const transition of transitions) {
  if (transition.durationMs === null) failures.push(`unresolved duration: ${transition.raw}`);
  else if (transition.durationMs > 320) failures.push(`${transition.selector} ${transition.property}: ${transition.durationMs}ms > 320ms`);
  if (!ALLOWED_TRANSITION_PROPS.has(transition.property)) {
    failures.push(`${transition.selector} transitions \`${transition.property}\`, which is not a colour/opacity/transform property`);
  }
}
for (const animation of animations) {
  if (animation.durationMs === null) failures.push(`unresolved animation duration: ${animation.raw}`);
  else if (animation.durationMs > 320 && animation.iterations !== "infinite") {
    failures.push(`${animation.selector} ${animation.name}: ${animation.durationMs}ms > 320ms`);
  }
  const frame = animation.name === null ? undefined : keyframes.get(animation.name);
  if (frame === undefined) failures.push(`animation ${animation.name} has no @keyframes block`);
  else {
    for (const property of frame.properties) {
      if (!ALLOWED_ANIMATED_PROPS.has(property)) {
        failures.push(`@keyframes ${animation.name} animates \`${property}\`, not transform/opacity`);
      }
    }
  }
}
for (const check of ["blockPresent", "zeroesAnimationDuration", "zeroesTransitionDuration", "stopsIteration", "scrollBehaviorAuto", "resetsTransforms"]) {
  if (reducedChecks[check] !== true) failures.push(`reduced-motion: ${check} is false`);
}
// An infinite animation is allowed only for a loading spinner (D1 §8 verification rule).
for (const animation of infiniteAnimations) {
  if (!/spinner/.test(animation.selector)) {
    failures.push(`infinite animation on non-spinner ${animation.selector} (${animation.name})`);
  }
}

// --------------------------------------------------------------------- runtime

const PROBE = `(() => {
  const list = document.getAnimations();
  return {
    count: list.length,
    animations: list.map((a) => {
      const timing = a.effect && a.effect.getTiming ? a.effect.getTiming() : {};
      const frames = a.effect && a.effect.getKeyframes ? a.effect.getKeyframes() : [];
      const props = new Set();
      for (const frame of frames) {
        for (const key of Object.keys(frame)) {
          if (['offset', 'easing', 'composite', 'computedOffset'].includes(key)) continue;
          props.add(key);
        }
      }
      return {
        kind: a.constructor.name,
        name: a.animationName || a.transitionProperty || '(unknown)',
        duration: Math.round(Number(timing.duration ?? 0) * 1000) / 1000,
        iterations: timing.iterations ?? 1,
        properties: [...props],
        target: a.effect && a.effect.target ? a.effect.target.className : null,
      };
    }),
  };
})()`;

const runtime = [];
const browser = await launchChromium({ port: 9460 });
try {
  const page = await browser.newPage();

  const probeAnimations = () =>
    page.evaluate(PROBE).then(async (measured) => ({
      ...measured,
      drawerPresent: await page.evaluate("document.querySelector('.drawer') !== null"),
      drawerTransform: await page.evaluate(
        "(() => { const d = document.querySelector('.drawer'); return d === null ? null : getComputedStyle(d).transform; })()",
      ),
    }));

  const setup = async (width, locale, reduce, path = "/") => {
    await page.setViewport(width, width < 768 ? 844 : 900);
    await page.setMedia([
      { name: "prefers-color-scheme", value: "light" },
      { name: "prefers-reduced-motion", value: reduce ? "reduce" : "no-preference" },
    ]);
    await page.load(`${BASE}${path}`, { theme: "system", locale });
    await page.waitFor("document.querySelectorAll('table.table, article.record').length > 0");
    await sleep(120);
  };

  // 1-2. The More sheet at 390 (mobile shell).
  for (const reduce of [false, true]) {
    await setup(390, "ar", reduce);
    const opened = await page.evaluate(`(() => {
      const items = [...document.querySelectorAll('.bottombar__item')];
      const more = items[items.length - 1];
      if (more === undefined) return false;
      more.click();
      return true;
    })()`);
    await page.waitFor("document.querySelector('.drawer') !== null", { timeoutMs: 3000 }).catch(() => undefined);
    const measured = await probeAnimations();
    runtime.push({ label: "More sheet", width: 390, locale: "ar", reduce, opened, ...measured });
    await page.evaluate("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))");
    await sleep(300);
  }

  // 3-4. The navigation drawer at 768 (tablet shell).
  for (const reduce of [false, true]) {
    await setup(768, "en", reduce);
    const opened = await page.evaluate(`(() => {
      const button = document.querySelector('.topbar__menu button');
      if (button === null) return false;
      button.click();
      return true;
    })()`);
    await page.waitFor("document.querySelector('.drawer') !== null", { timeoutMs: 3000 }).catch(() => undefined);
    const measured = await probeAnimations();
    runtime.push({ label: "Navigation drawer", width: 768, locale: "en", reduce, opened, ...measured });
    await page.evaluate("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))");
    await sleep(300);
  }

  // 5. A colour transition on a real hover, driven by a real mouse move over CDP.
  //    The overview has no primary action (R-3), so the probe uses the Students page.
  await setup(1024, "en", false, "/students");
  const point = await page.evaluate(`(() => {
    const button = document.querySelector('.page-header .btn') || document.querySelector('.page .btn') || document.querySelector('button');
    if (button === null) return null;
    const r = button.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, cls: button.className };
  })()`);
  let hovered = null;
  if (point !== null) {
    await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: point.x, y: point.y, buttons: 0 });
    await sleep(30);
    hovered = await probeAnimations();
    await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 1, y: 1, buttons: 0 });
  }
  runtime.push({
    label: "Control hover",
    width: 1024,
    locale: "en",
    reduce: false,
    opened: point !== null,
    target: point === null ? null : point.cls,
    ...(hovered ?? { count: 0, animations: [] }),
  });

  await page.close();
} finally {
  await browser.close();
}

const COLOUR_PROPS = new Set([
  "backgroundColor",
  "borderColor",
  "borderTopColor",
  "borderRightColor",
  "borderBottomColor",
  "borderLeftColor",
  "color",
  "opacity",
  "transform",
  "outlineColor",
  "fill",
  "stroke",
  "boxShadow",
]);

const runtimeProblems = [];
const runtimeNotes = [];
for (const probe of runtime) {
  const transformAnimated = probe.animations.filter(
    (a) => a.properties.includes("transform") && a.duration > 0.01,
  );
  if (probe.reduce && transformAnimated.length > 0) {
    runtimeProblems.push(`${probe.label}: ${transformAnimated.length} transform animation(s) survive reduced motion`);
  }
  const tooLong = probe.animations.filter((a) => a.duration > 320 && a.iterations !== Infinity && a.iterations !== "infinite");
  if (tooLong.length > 0) runtimeProblems.push(`${probe.label}: ${JSON.stringify(tooLong)}`);

  // A CSSAnimation must animate transform/opacity only (D1 §8 prohibited list).
  const animationOffenders = probe.animations.filter(
    (a) => a.kind === "CSSAnimation" && a.properties.some((p) => p !== "transform" && p !== "opacity"),
  );
  if (animationOffenders.length > 0) {
    runtimeProblems.push(`${probe.label}: keyframe animation on a non transform/opacity property ${JSON.stringify(animationOffenders)}`);
  }
  // A CSSTransition must stay on a colour/opacity/transform property: the spec names
  // background-color, border-color and colour for hover/focus and press.
  const transitionOffenders = probe.animations.filter(
    (a) => a.kind === "CSSTransition" && a.properties.some((p) => !COLOUR_PROPS.has(p)),
  );
  if (transitionOffenders.length > 0) {
    runtimeProblems.push(`${probe.label}: transition on a property the spec does not name ${JSON.stringify(transitionOffenders)}`);
  }
  // "At most two simultaneous animated elements" is about elements, not longhands: a
  // single `transition: border-color` expands into four.
  const targets = new Set(probe.animations.map((a) => a.target).filter((t) => t !== null));
  if (targets.size > 2) runtimeProblems.push(`${probe.label}: ${targets.size} elements animate at once (max 2)`);
  if (probe.animations.length > 2) {
    runtimeNotes.push(
      `${probe.label}: ${probe.animations.length} transitions on ${targets.size} element(s) — one shorthand expands: ` +
        `${probe.animations.map((a) => `${a.name} ${a.duration}ms`).join(", ")}`,
    );
  }
}

const report = {
  generatedBy: "tools/receipts/motion.mjs",
  source: "apps/admin/src/styles/app.css",
  durationsFromTokens: Object.fromEntries(durations),
  limits: { maxDurationMs: 320, allowedTransitionProperties: [...ALLOWED_TRANSITION_PROPS], allowedAnimatedProperties: [...ALLOWED_ANIMATED_PROPS] },
  transitions,
  animations,
  keyframes: [...keyframes.values()].map((entry) => ({ name: entry.name, properties: [...entry.properties] })),
  reducedMotion: reducedChecks,
  summary: {
    transitions: transitions.length,
    animations: animations.length,
    infiniteAnimations: infiniteAnimations.map((a) => `${a.selector} ${a.name} ${a.durationMs}ms`),
    maxTransitionMs: maxTransition,
    maxAnimationMs: maxAnimation,
    distinctProperties: [...new Set(transitions.map((t) => t.property))].sort(),
  },
  runtime,
  runtimeProblems,
  runtimeNotes,
  failures,
  pass: failures.length === 0 && runtimeProblems.length === 0,
};

await writeFile(OUT_JSON, `${JSON.stringify(report, null, 2)}\n`, "utf8");

const md = [];
md.push("# Motion enumeration — `apps/admin/src/styles/app.css`");
md.push("");
md.push(
  `Transitions **${transitions.length}**, animations **${animations.length}**, maximum transition **${maxTransition} ms**, ` +
    `maximum non-spinner animation **${maxAnimation} ms**, limit **320 ms**. Failures: **${failures.length}**; runtime: **${runtimeProblems.length}**.`,
);
md.push("");
md.push("## Transitions");
md.push("");
md.push("| Line | Selector | Property | Duration | Token |");
md.push("|---:|---|---|---:|---|");
for (const t of transitions) md.push(`| ${t.line} | \`${t.selector}\` | ${t.property} | ${t.durationMs} ms | ${t.durationFrom} |`);
md.push("");
md.push("## Animations");
md.push("");
md.push("| Line | Selector | Name | Duration | Iterations | Animated properties |");
md.push("|---:|---|---|---:|---|---|");
for (const a of animations) {
  const frame = a.name === null ? undefined : keyframes.get(a.name);
  md.push(
    `| ${a.line} | \`${a.selector}\` | ${a.name} | ${a.durationMs} ms | ${a.iterations} | ${frame === undefined ? "—" : [...frame.properties].join(", ")} |`,
  );
}
md.push("");
md.push("## Reduced motion");
md.push("");
for (const [key, value] of Object.entries(reducedChecks)) {
  if (key === "source") continue;
  md.push(`- ${key}: **${value}**`);
}
md.push("");
md.push("## Runtime `document.getAnimations()`");
md.push("");
md.push("| Interaction | Viewport | Reduced motion | Animations | Detail |");
md.push("|---|---:|---|---:|---|");
for (const probe of runtime) {
  const detail = probe.animations.map((a) => `${a.name}:${a.duration}ms`).join(", ") || "none";
  md.push(`| ${probe.label} | ${probe.width} | ${probe.reduce ? "yes" : "no"} | ${probe.count} | ${detail} |`);
}
md.push("");
if (failures.length + runtimeProblems.length > 0) {
  md.push("## Failures");
  md.push("");
  for (const failure of [...failures, ...runtimeProblems]) md.push(`- ${failure}`);
  md.push("");
}
await writeFile(OUT_MD, `${md.join("\n")}\n`, "utf8");

process.stdout.write(
  `transitions ${transitions.length}, animations ${animations.length}, max transition ${maxTransition}ms, ` +
    `max non-spinner animation ${maxAnimation}ms\n`,
);
process.stdout.write(`infinite: ${report.summary.infiniteAnimations.join(" | ") || "none"}\n`);
for (const probe of runtime) {
  process.stdout.write(
    `runtime ${probe.label} @${probe.width} reduce=${probe.reduce}: ${probe.count} animation(s) ` +
      `[${probe.animations.map((a) => `${a.name}(${a.duration}ms,${a.properties.join("+")})`).join(", ")}]\n`,
  );
}
process.stdout.write(`\nfailures ${failures.length}, runtime problems ${runtimeProblems.length}\n`);
for (const failure of [...failures, ...runtimeProblems]) process.stdout.write(`  FAIL ${failure}\n`);
void lines;
