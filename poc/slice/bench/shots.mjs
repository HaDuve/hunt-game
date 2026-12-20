// Screenshots of the full loop (title, loadout, run day and night, caught, escaped) on desktop and phone viewports.
// node bench/shots.mjs [--only name] -> docs/poc/slice/*.png. Needs `npm run build` first. Software GL (SwiftShader).
import { createRequire } from 'node:module';
// Playwright from perf/ (pinned there, CI installs it), else from this folder or the environment.
const req = (from) => { try { return createRequire(from)('playwright'); } catch { return null; } };
const { chromium } = req(new URL('../../../perf/package.json', import.meta.url)) ?? req(import.meta.url);
import fs from 'node:fs';
import path from 'node:path';
import { serve } from '../../../perf/runners/serve.mjs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const out = path.resolve(root, '../../docs/poc/slice');
fs.mkdirSync(out, { recursive: true });
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : null;
const srv = await serve(path.join(root, 'dist'), 0, '127.0.0.1');
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const DESK = { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 };
const PHONE = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 6a) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' };
const SHOTS = [
  { name: 'title', ctx: DESK, url: '?q=high&still=1', wait: 2500 },
  { name: 'loadout', ctx: DESK, url: '?q=high&still=1&go=loadout&seed=11', wait: 2500 },
  { name: 'run-night', ctx: DESK, url: '?q=high&go=run&seed=11&hour=23&auto=1', wait: 9000 },
  { name: 'run-day', ctx: DESK, url: '?q=high&go=run&seed=11&auto=1', wait: 9000 },
  { name: 'run-phone', ctx: PHONE, url: '?q=mid&go=run&seed=11&hour=22&auto=1', wait: 9000 },
  { name: 'menu-phone', ctx: PHONE, url: '?q=mid&go=run&seed=11&hour=22', wait: 6000, act: async (p) => { await p.locator('#act').tap(); await p.waitForTimeout(600); } },
  { name: 'caught', ctx: DESK, url: '?q=high&end=caught&still=1', wait: 5000 },
  { name: 'escaped', ctx: DESK, url: '?q=high&end=win&still=1', wait: 7000 },
  { name: 'escaped-phone', ctx: PHONE, url: '?q=mid&end=win&still=1', wait: 7000 },
];
let bad = 0;
for (const s of SHOTS) {
  if (only && s.name !== only) continue;
  const ctx = await browser.newContext(s.ctx);
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto(srv.url + s.url);
  await page.waitForTimeout(s.wait);
  if (s.act) await s.act(page);
  await page.screenshot({ path: path.join(out, `${s.name}.jpg`), type: 'jpeg', quality: 86 });
  const info = await page.evaluate(() => { const st = window.__slice?.stage?.neon?.stats; return st ? `${st.tier} ${st.width}x${st.height} draws=${st.calls} gpu=${st.gpuMB.toFixed(1)}MB` : 'no stats'; });
  console.log(`${s.name.padEnd(14)} ${info}${errs.length ? '  ERRORS: ' + errs.slice(0, 3).join(' | ') : ''}`);
  if (errs.length) bad++;
  await ctx.close();
}
await browser.close(); srv.close();
process.exit(bad ? 1 : 0);
