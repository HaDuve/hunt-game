// Front doors (homes.ts), posed: everybody coming out in the morning, somebody going in at night, and a passer-by out of a house.
// node homes.cjs <webDir> <outDir> [label] [w] [h] [seed]   One picture per moment, cropped by nobody: <label>-<scene>-<step>.jpg
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, label = 'phone', W = 390, H = 844, SEED = 7] = process.argv.slice(2);
(async () => {
  const srv = await serve(dir), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: 2, hasTouch: +W < 600, isMobile: +W < 600 }), p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms), shot = (n) => p.screenshot({ path: `${out}/${label}-${n}.jpg`, type: 'jpeg', quality: 88 });
  await p.goto(srv.url); await p.waitForFunction(() => window.__game, null, { timeout: 30000 }); await wait(1000);
  await G((q) => { const g = window.__game; g.runSeed = q; g.loadRun(q, g.setup); }, +SEED);
  await G(() => window.__game.introDone()); await wait(500); await G(() => window.__game.skipLineup()); await wait(500); await G(() => window.__game.breakoutSkip());
  for (let i = 0; i < 40 && !(await G(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; })); i++) await wait(300);
  await G(() => { const g = window.__game; g.closeControls(); g.skipTips(); g.tip = null; g.tipsOff = true; }); await wait(5000);
  // Beside the door of somebody who lives where most others do, so more than one is in the picture.
  const pose = (hour, way) => G(([hour, way]) => {
    const g = window.__game, s = g.s, r = s.runner, grid = window.__city[s.d].grid, near = (a, q) => Math.hypot(a.x - q.x, a.y - q.y);
    s.ping.next = 1e9; s.leads = []; s.hunters.forEach((h) => { h.district = (s.d + 1) % window.__city.length; }); s.rivals = []; s.walkers = []; s.traffic && (s.traffic.cars = []);
    const folk = s.npcs.filter((n) => !n.staff && !n.fixer), n = folk.map((n) => ({ n, k: folk.filter((o) => near(o.home, n.home) < 34).length })).sort((a, c) => c.k - a.k)[0].n;
    s.t = 1440 + hour * 60; r.pos = grid.nearestWalkable({ x: n.home.x + 9, y: n.home.y + 2 }); r.queue = []; r.path = []; r.current = null; r.needs = { hunger: 90, thirst: 90, energy: 90 }; s.talk = null;
    g.cues.dayCard = null; g.cues.dayPending = null; s.walkerAt = 1e9; g.lvl = null; s.draft = null;
    for (const o of folk) { o.path = []; o.through = undefined; o.indoors = true; o.pos = { ...o.home }; }
    for (const o of folk) if (near(o.home, r.pos) < 40) {
      if (way === 'out') { o.indoors = false; o.through = { t: s.t, way, at: { ...o.home } }; o.idleUntil = 1e9; }
      else { o.indoors = true; o.through = { t: s.t, way, at: { ...o.home } }; }
    }
    window.__t0 = s.t; g.setSpeed(0);
  }, [hour, way]);
  const at = (u) => G((u) => { window.__game.s.t = window.__t0 + u * 7; }, u);
  for (const [name, hour, way] of [['out-day', 9, 'out'], ['in-night', 23, 'in']]) {
    await pose(hour, way); await at(0); await wait(2500);
    for (const [i, u] of [0, 0.3, 0.45, 0.6, 0.78, 1.02].entries()) { await at(u); await wait(700); await shot(`${name}-${i}`); }
  }
  console.log(JSON.stringify({ label, errs })); await b.close(); srv.close?.();
})().catch((e) => { console.error(e); process.exit(1); });
