// Rendering budget run: every tier on a phone and a desktop viewport, plus auto mode. Needs `vite preview` on :4173
// (npm run bench starts it). Writes bench/results.json, bench/results.md and screenshots to bench/shots/.
// Draw calls and GPU memory are exact for the renderer and do not depend on the machine. Frame times here come from
// the machine running the script (headless Chrome on SwiftShader in CI is a CPU rasteriser, far slower than any
// phone GPU), so they are reported but only the device runs of thread 5 judge the 16 ms budget.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const BASE = process.env.BASE ?? 'http://localhost:4173/';
const SECS = +(process.env.SECS ?? 6);
const GPU = process.env.GPU === '1';
const args = GPU ? ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=default'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const VIEWS = {
  phone: { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true },
  desktop: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 },
};
mkdirSync('bench/shots', { recursive: true });
const browser = await chromium.launch({ args });
const rows = [];
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))] ?? 0; };
for (const [vname, view] of Object.entries(VIEWS)) for (const q of ['low', 'mid', 'high', 'auto']) {
  const ctx = await browser.newContext(view);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${BASE}?q=${q}&bench=${SECS}&cam=hero`);
  await page.waitForFunction(() => window.__bench?.done, null, { timeout: (SECS + 60) * 1000 });
  const b = await page.evaluate(() => window.__bench);
  const last = b.stats[b.stats.length - 1];
  const fps = b.frames.length / (b.frames.reduce((a, x) => a + x, 0) / 1000);
  const maxCalls = Math.max(...b.stats.map((s) => s.calls)), maxMB = Math.max(...b.stats.map((s) => s.gpuMB));
  await page.goto(`${BASE}?q=${q === 'auto' ? last.tier : q}&t=12&cam=hero&hud=0`);
  await page.waitForTimeout(2500);
  if (q !== 'auto') await page.screenshot({ path: `bench/shots/${vname}-${q}.jpg`, type: 'jpeg', quality: 80 });
  rows.push({ view: vname, quality: q, endTier: last.tier, fmt: last.fmt, shadow: last.shadow, targetsMB: +last.targetsMB.toFixed(1), res: `${last.width}x${last.height}`, msaa: last.samples, fps: +fps.toFixed(1), p50: +pct(b.frames, 0.5).toFixed(1), p95: +pct(b.frames, 0.95).toFixed(1), cpuMs: +pct(b.cpu, 0.5).toFixed(2), calls: maxCalls, gpuMB: +maxMB.toFixed(1), gl: b.gl, errors });
  console.log(rows.at(-1));
  await ctx.close();
}
await browser.close();
const B = { calls: 150, gpuMB: 50 };
const md = [
  `| View | Quality | Ends on | Buffer | Format | MSAA | Shadow | Draw calls (≤${B.calls}) | Render targets MB | GPU MB (≤${B.gpuMB}) | JS ms/frame | Frame p50 / p95 ms* |`,
  '|---|---|---|---|---|---|---|---|---|---|---|---|',
  ...rows.map((r) => `| ${r.view} | ${r.quality} | ${r.endTier} | ${r.res} | ${r.fmt} | ${r.msaa} | ${r.shadow || 'off'} | ${r.calls} ${r.calls <= B.calls ? '✅' : '❌'} | ${r.targetsMB} | ${r.gpuMB} ${r.gpuMB <= B.gpuMB ? '✅' : '❌'} | ${r.cpuMs} | ${r.p50} / ${r.p95} |`),
  '',
  `\\* Measured on \`${rows[0]?.gl}\`${GPU ? '' : ' (software rasteriser, no GPU): not a device number'}.`,
].join('\n');
writeFileSync('bench/results.json', JSON.stringify(rows, null, 2));
writeFileSync('bench/results.md', md + '\n');
console.log(md);
const bad = rows.filter((r) => r.calls > B.calls || r.gpuMB > B.gpuMB || r.errors.length);
if (bad.length) { console.error('BUDGET OR ERROR FAIL', bad); process.exit(1); }
