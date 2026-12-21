// Gas mask proof shots (QA, Dec 2026): the threat line-up portraits, then the street close in with a hunter beside you.
// node masks.cjs <webDir> <outDir> [2d|3d] [w] [h]
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, gfx = '3d', W = 390, H = 844] = process.argv.slice(2);
(async () => {
  const srv = await serve(dir);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: 2, hasTouch: true, isMobile: +W < 600 });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.addInitScript((g) => { try { if (g === '2d') localStorage.setItem('stc_gfx', '2d'); } catch {} }, gfx);
  const G = (f, a) => p.evaluate(f, a);
  const wait = (ms) => p.waitForTimeout(ms);
  await p.goto(srv.url);
  await p.waitForFunction(() => window.__game, null, { timeout: 30000 });
  await wait(1500);
  // Play as Riot, the green hacker with the gas mask.
  await G(() => window.__game.setHood(3)); await wait(300);
  await G(() => window.__game.introDone()); await wait(4000);
  await p.screenshot({ path: `${out}/${gfx}-${W}-1-lineup.png` });
  await G(() => window.__game.skipLineup()); await wait(800);
  await G(() => window.__game.breakoutSkip());
  await p.waitForFunction(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; }, null, { timeout: 30000 });
  await wait(1500);
  await G(() => window.__game.skipTips());
  // Hunters lined up beside you, facing the camera's side; the clock stopped.
  await G(() => {
    const g = window.__game, s = g.s, r = s.runner;
    s.ping.next = 1e9; s.leads = [];
    s.t = Math.floor(s.t / 1440) * 1440 + 13 * 60;
    s.hunters.forEach((h, i) => { h.district = s.d; h.pos = i < 4 ? { x: r.pos.x + 1.5 + i * 1.2, y: r.pos.y - 1.5 - i * 1.2 } : { x: 2, y: 2 }; h.path = []; h.mode = 'patrol'; h.target = null; h.suspicion = 0; h.blindUntil = 1e9; });
    g.zoom = 2; g.setSpeed(0);
  });
  await wait(2500);
  await p.screenshot({ path: `${out}/${gfx}-${W}-2-street.png` });
  console.log('errors', JSON.stringify(errs));
  await b.close(); srv.close?.();
})();
