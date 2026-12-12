#!/usr/bin/env node
/**
 * D1 glass-cost probe.
 *
 * Measures the same overview route with the glass material on and off, under 4x CPU
 * throttling, in headless Chromium. This host has no GPU passthrough, so rasterisation is
 * software: the absolute numbers are a worst-case proxy, not a phone measurement. The
 * relative delta answers the design question ("does the material cost frames on scroll?").
 *
 * Product gate: Lighthouse mobile (Moto G Power) + a real low-end Android device, Increment 6.
 */
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const pwPkg = process.env.D1_PLAYWRIGHT_PKG;
if (!pwPkg) {
  throw new Error('Set D1_PLAYWRIGHT_PKG to the playwright package directory (the one containing package.json)');
}
const require = createRequire(join(pwPkg, 'package.json'));
const { chromium } = require(pwPkg);

const here = dirname(fileURLToPath(import.meta.url));
const EXE = '/root/.hermes/tools/chromium-1208/chrome-linux64/chrome';
const BASE = 'http://127.0.0.1:8765/overview.html?theme=light&lang=ar&static=1';

const viewports = [
  { name: 'desktop-1024', width: 1024, height: 768 },
  { name: 'mobile-390', width: 390, height: 844 },
];

const runs = 3;
const results = [];

const browser = await chromium.launch({
  executablePath: EXE,
  headless: true,
  args: ['--disable-gpu', '--force-device-scale-factor=1'],
});

for (const vp of viewports) {
  for (const glass of ['on', 'off']) {
    for (let i = 0; i < runs; i += 1) {
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        deviceScaleFactor: 1,
        isMobile: vp.width < 768,
        hasTouch: vp.width < 768,
      });
      const page = await context.newPage();
      const client = await context.newCDPSession(page);
      await client.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      await page.goto(`${BASE}&glass=${glass}`, { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(400);
      await page.evaluate(() => window.scrollTo(0, 0));

      const data = await page.evaluate(async () => {
        const longTasks = [];
        try {
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) longTasks.push(entry.duration);
          }).observe({ type: 'longtask' });
        } catch (e) {}
        const frames = [];
        const start = performance.now();
        let last = start;
        const max = Math.max(0, document.documentElement.scrollHeight - innerHeight);
        await new Promise((resolve) => {
          function tick(now) {
            frames.push(now - last);
            last = now;
            const t = Math.min(1, (now - start) / 3000);
            window.scrollTo(0, Math.round((0.5 - 0.5 * Math.cos(t * Math.PI * 2)) * max));
            if (t < 1) requestAnimationFrame(tick);
            else setTimeout(resolve, 80);
          }
          requestAnimationFrame(tick);
        });
        return {
          frames,
          longTasks,
          scrollHeight: document.documentElement.scrollHeight,
          backdrop: getComputedStyle(document.querySelector('.topbar')).backdropFilter,
        };
      });

      const sorted = [...data.frames].sort((a, b) => a - b);
      const pct = (p) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] || 0;
      const dropped = data.frames.filter((f) => f > 25).length;
      results.push({
        viewport: vp.name,
        glass,
        run: i + 1,
        frames: data.frames.length,
        p50_ms: Number(pct(0.5).toFixed(2)),
        p95_ms: Number(pct(0.95).toFixed(2)),
        p99_ms: Number(pct(0.99).toFixed(2)),
        max_ms: Number(Math.max(0, ...data.frames).toFixed(2)),
        dropped_over_25ms: dropped,
        dropped_pct: Number(((dropped / data.frames.length) * 100).toFixed(1)),
        long_tasks: data.longTasks.length,
        long_task_max_ms: Number(Math.max(0, ...data.longTasks).toFixed(1)),
        long_task_total_ms: Number(data.longTasks.reduce((a, b) => a + b, 0).toFixed(1)),
        scroll_height: data.scrollHeight,
        backdrop: data.backdrop,
      });
      await context.close();
    }
  }
}

await browser.close();

const median = (arr) => {
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};
const summary = {};
for (const vp of viewports) {
  for (const glass of ['on', 'off']) {
    const set = results.filter((r) => r.viewport === vp.name && r.glass === glass);
    summary[`${vp.name}/${glass}`] = {
      runs: set.length,
      p50_ms: Number(median(set.map((r) => r.p50_ms)).toFixed(2)),
      p95_ms: Number(median(set.map((r) => r.p95_ms)).toFixed(2)),
      p99_ms: Number(median(set.map((r) => r.p99_ms)).toFixed(2)),
      dropped_pct: Number(median(set.map((r) => r.dropped_pct)).toFixed(1)),
      long_task_max_ms: Number(median(set.map((r) => r.long_task_max_ms)).toFixed(1)),
    };
  }
  const on = summary[`${vp.name}/on`];
  const off = summary[`${vp.name}/off`];
  summary[`${vp.name}/delta`] = {
    p95_delta_ms: Number((on.p95_ms - off.p95_ms).toFixed(2)),
    p95_delta_pct: Number((((on.p95_ms - off.p95_ms) / off.p95_ms) * 100).toFixed(1)),
    dropped_delta_points: Number((on.dropped_pct - off.dropped_pct).toFixed(1)),
  };
}

mkdirSync(join(here, 'receipts'), { recursive: true });
const receipt = {
  generated_at: new Date().toISOString(),
  environment: {
    host: 'myai',
    browser: 'Chromium headless (Playwright)',
    executable: EXE,
    gpu: 'disabled (software rasterisation; worst-case proxy)',
    cpu_throttle: '4x',
    route: 'design/d1/system/overview.html',
    note: 'Relative glass cost only. Phone proof is Increment 6.',
  },
  summary,
  runs: results,
};
writeFileSync(join(here, 'receipts', 'glass-cost-2026-12-12.json'), JSON.stringify(receipt, null, 2));
console.log(JSON.stringify(summary, null, 2));
