// The slice under the perf harness (thread 5): each profile x tier in a fresh headless Chrome context (cold cache),
// playing a real run (autopilot walking the streets at night), measured by perf/src/gltrack.ts and judged by
// perf/budgets.json. Results land in results/chrome/*.json; perf/runners/report.mjs turns them into the table
// (docs/poc/slice/RESULTS.md) and exits 1 when a gated run breaks a budget.
//   node bench/bench.mjs [--profiles desktop,phone] [--tiers low,mid,high,auto] [--secs 8] [--gpu]
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { serve } from '../../../perf/runners/serve.mjs';

// Playwright from perf/ (pinned there, CI installs it), else from this folder or the environment.
const req = (from) => { try { return createRequire(from)('playwright'); } catch { return null; } };
const { chromium } = req(new URL('../../../perf/package.json', import.meta.url)) ?? req(import.meta.url);
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true); };
const PROFILES = {
  desktop: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, cpu: 1 },
  phone: { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true, cpu: 4,
    userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 6a) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' },
};
const profiles = String(arg('profiles', 'desktop,phone')).split(',');
const tiers = String(arg('tiers', 'low,mid,high,auto')).split(',');
const secs = +arg('secs', 8);
const gpu = !!arg('gpu', false);
const out = path.join(root, 'results/chrome');
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
if (!fs.existsSync(path.join(root, 'dist/index.html'))) throw new Error('run `npm run build` first');
const srv = await serve(path.join(root, 'dist'), 0, '127.0.0.1');
const browser = await chromium.launch({ args: gpu ? ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=default'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failed = false;
for (const p of profiles) for (const tier of tiers) {
  const { cpu, ...ctxOpts } = PROFILES[p];
  const ctx = await browser.newContext(ctxOpts);
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  if (cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  await page.goto(`${srv.url}?bench=${secs}&q=${tier}&seed=11&hour=23&go=run`);
  await page.waitForFunction(() => window.__perf, null, { timeout: (secs + 180) * 1000 });
  const r = await page.evaluate(() => window.__perf);
  if (r.error) { console.error(`${p}/${tier}: ${r.error}`); failed = true; await ctx.close(); continue; }
  Object.assign(r, { profile: p, runner: `headless-chrome${gpu ? '-gpu' : ''}`, cpuThrottle: cpu, pageErrors: errs });
  fs.writeFileSync(path.join(out, `${p}-${tier}.json`), JSON.stringify(r, null, 2));
  const m = r.metrics;
  console.log(`${`${p}-${tier}`.padEnd(13)} tier=${r.tierFinal.padEnd(4)} fps=${m.fps} cpu95=${m.cpuMsP95}ms draws=${m.drawCalls} gpu=${m.gpuMB}MB load=${m.firstLoadMB}MB people=${r.slice?.people} ${r.slice?.clock}`);
  await ctx.close();
}
await browser.close(); srv.close();
const rep = spawnSync('node', [path.join(root, '../../perf/runners/report.mjs'), out, '--md', path.join(root, '../../docs/poc/slice/RESULTS.md')], { stdio: 'inherit' });
process.exit(failed ? 2 : rep.status ?? 1);
