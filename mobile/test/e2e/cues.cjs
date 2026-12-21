// World cues proof shots (QA round, Dec 2026: log overlays removed): a few log lines land at once, and what matters floats
// up off the runner instead of a toast over the street.
// node cues.cjs <webDir> <outDir> [2d|3d] [w] [h] [prefix]
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, gfx = '3d', W = 390, H = 844, pre = ''] = process.argv.slice(2);
(async () => {
  const srv = await serve(dir);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: 2, hasTouch: +W < 600, isMobile: +W < 600 });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.addInitScript((g) => { try { if (g === '2d') localStorage.setItem('stc_gfx', '2d'); } catch {} }, gfx);
  const G = (f, a) => p.evaluate(f, a);
  const wait = (ms) => p.waitForTimeout(ms);
  await p.goto(srv.url);
  await p.waitForFunction(() => window.__game, null, { timeout: 30000 });
  await wait(1500);
  await G(() => window.__game.introDone()); await wait(800);
  await G(() => window.__game.skipLineup()); await wait(800);
  await G(() => window.__game.breakoutSkip());
  await p.waitForFunction(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; }, null, { timeout: 30000 });
  await wait(1500);
  await G(() => { const g = window.__game, s = g.s; g.skipTips(); s.ping.next = 1e9; s.t = Math.floor(s.t / 1440) * 1440 + 13 * 60; for (const h of s.hunters) h.blindUntil = 1e9; });
  await wait(500);
  const push = (text) => G((t) => { const s = window.__game.s; s.toasts.push({ t: s.t, text: t }); }, text);
  await push('🛏️ Beds open at 20:00.');
  await push('👣 Followed! A camera saw you. A hunter gets here in 4 min: move away now.');
  await wait(260);
  await p.screenshot({ path: `${out}/${pre}1-street.png` });
  await G(() => window.__game.toggleLog()); await wait(700);
  await p.screenshot({ path: `${out}/${pre}2-log.png` });
  if (errs.length) console.error(errs);
  await b.close(); srv.close();
})();
