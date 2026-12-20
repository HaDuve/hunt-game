// Headless Chrome runs: each profile x tier in a fresh context (cold cache, so first load is real).
// node runners/chrome.mjs [--profiles desktop,phone] [--tiers low,mid,high,auto] [--secs 10] [--gpu] [--scene neon-render] [--query chars=0] [--out results/chrome]
// Without --gpu, Chrome renders with SwiftShader (CPU): draw calls, memory and load are exact; fps is reported, not gated.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { serve } from './serve.mjs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true); };
const PROFILES = {
  desktop: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, cpu: 1 },
  // A 3-year-old mid-range Android (Pixel 6a / Galaxy A54 class): 412x915 CSS px at 2.625, CPU ~4x slower than a CI core.
  phone: { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true, cpu: 4,
    userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 6a) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' },
};
const profiles = String(arg('profiles', 'desktop,phone')).split(',');
const tiers = String(arg('tiers', 'low,mid,high,auto')).split(',');
const secs = +arg('secs', 10);
const scene = arg('scene', 'neon-render');
const out = path.resolve(root, arg('out', 'results/chrome'));
const gpu = !!arg('gpu', false);
const extra = arg('query', '') ? `&${arg('query', '')}` : '';
fs.mkdirSync(out, { recursive: true });

if (!fs.existsSync(path.join(root, 'dist/index.html'))) throw new Error('run `npm run build` first');
const srv = await serve(path.join(root, 'dist'), 0, '127.0.0.1');
const args = gpu ? ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=default']
  : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args });
let failed = false;
for (const p of profiles) for (const tier of tiers) {
  const { cpu, ...ctxOpts } = PROFILES[p];
  const ctx = await browser.newContext(ctxOpts);
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  if (cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  const t0 = Date.now();
  await page.goto(`${srv.url}?scene=${scene}&tier=${tier}&secs=${secs}&overlay=0${extra}`);
  await page.waitForFunction(() => window.__perf, null, { timeout: (secs + 120) * 1000 });
  const r = await page.evaluate(() => window.__perf);
  if (r.error) { console.error(`${p}/${tier}: ${r.error}`); failed = true; await ctx.close(); continue; }
  r.profile = p; r.runner = `headless-chrome${gpu ? '-gpu' : ''}`; r.cpuThrottle = cpu; r.pageErrors = errs; r.wallMs = Date.now() - t0;
  const name = `${p}-${tier}`;
  await page.evaluate(() => { const h = document.getElementById('hud'); if (h) h.style.display = 'none'; });
  // A screenshot needs a fresh compositor frame; on a 2-core CI runner with SwiftShader that can take long. Proof only, never fatal.
  await page.screenshot({ path: path.join(out, `${name}.png`), timeout: 120000 }).catch((e) => console.warn(`${name}: no screenshot (${e.message.split('\n')[0]})`));
  fs.writeFileSync(path.join(out, `${name}.json`), JSON.stringify(r, null, 2));
  const m = r.metrics, bad = r.checks.filter((c) => c.status === 'fail').map((c) => c.key);
  console.log(`${name.padEnd(13)} tier=${r.tierFinal.padEnd(4)} fps=${m.fps} p95=${m.frameMsP95}ms cpu95=${m.cpuMsP95}ms draws=${m.drawCalls} gpu=${m.gpuMB}MB load=${m.firstLoadMB}MB ${bad.length ? 'FAIL ' + bad.join(',') : 'ok'}  [${r.gpu}]`);
  await ctx.close();
}
await browser.close(); srv.close();
process.exit(failed ? 2 : 0);
