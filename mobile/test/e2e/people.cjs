// Proof shots of the people (decision 230): the line-up portraits, then a street with one of every kind of staff and a few passers-by
// standing round you, by day and by night. Also says whether everybody arrived and how long that took.
// node people.cjs <webDir> <outDir> [label] [w] [h] [seed]   (the same seed gives the same street on two builds)
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, label = 'phone', W = 390, H = 844, SEED = 7] = process.argv.slice(2);
const JOBS = ['cafe', 'server', 'bakery', 'foodHall', 'shop', 'ticketHall', 'arcade', 'library', 'courthouse', 'lectureHall', 'laundromat', 'shelter'];
(async () => {
  const srv = await serve(dir), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: 2, hasTouch: +W < 600, isMobile: +W < 600 }), p = await ctx.newPage(), errs = [], got = [];
  p.on('pageerror', (e) => errs.push(e.message)); p.on('response', (r) => { if (/static\/js/.test(r.url())) got.push(r.url().split('/').pop().split('-')[0]); });
  const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms), shot = (n) => p.screenshot({ path: `${out}/${label}-${n}.jpg`, type: 'jpeg', quality: 88 });
  const t0 = Date.now();
  await p.goto(srv.url); await p.waitForFunction(() => window.__game, null, { timeout: 30000 }); await wait(1200);
  await G((q) => { const g = window.__game; g.runSeed = q; g.loadRun(q, g.setup); }, +SEED);
  await G(() => window.__game.introDone()); await wait(3500); await shot('1-lineup');
  await G(() => window.__game.skipLineup()); await wait(800); await G(() => window.__game.breakoutSkip());
  for (let i = 0; i < 40 && !(await G(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; })); i++) await wait(300);
  await G(() => { const g = window.__game; g.closeControls(); g.skipTips(); g.tip = null; });
  // Two rows across the screen, one behind you and one in front, where most of them stand on open ground.
  const SPOTS = JOBS.map((_, i) => { const c = ((i % 6) - 2.5) * 1.75, r = i < 6 ? -2.1 : 2.3; return [r + c, r - c]; });
  const open = await G((spots) => {
    const g = window.__game, s = g.s, grid = window.__city[s.d].grid, free = (x, y) => grid.walkable({ x: Math.round(x), y: Math.round(y) }); let best = -1, at = s.runner.pos;
    for (let y = 8; y < grid.H - 8; y++) for (let x = 8; x < grid.W - 8; x++) { if (!free(x, y)) continue; const n = spots.reduce((k, [a, b]) => k + [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]].filter(([i, j]) => free(x + a + i, y + b + j)).length, 0); if (n > best) { best = n; at = { x, y }; } }
    s.runner.pos = { ...at }; s.runner.queue = []; s.runner.current = null; return best;
  }, SPOTS);
  await wait(5500); // the day's goals have come and gone
  for (const [name, hour, set] of [['2-staff-day', 13, 0], ['3-staff-night', 22, 0], ['4-citizens-day', 11, 1], ['5-hunters-night', 23, 2]]) {
    await G(([hour, set, JOBS, SPOTS]) => {
      const g = window.__game, s = g.s, r = s.runner; s.ping.next = 1e9; s.leads = []; s.t = Math.floor(s.t / 1440) * 1440 + hour * 60; g.setSpeed(0); g.zoom = 2;
      s.hunters.forEach((h, i) => { h.district = s.d; h.pos = set === 2 && i < 6 ? { x: r.pos.x + SPOTS[i][0], y: r.pos.y + SPOTS[i][1] } : { x: 2, y: 2 }; h.path = []; h.mode = 'patrol'; h.target = null; h.suspicion = 0; h.blindUntil = 1e9; });
      s.rivals?.forEach?.((q, i) => { q.pos = { x: 1, y: 3 + i }; });
      s.npcs.filter((n) => n.district === s.d && n.role !== 'cleaner').forEach((n, i) => {
        n.path = []; n.moving = false;
        if (set === 2 || i >= 12) { n.pos = { x: 1, y: 1 + (i % 9) }; return; }
        n.app.work = set === 0 ? JOBS[i] : undefined; n.app.fem = i % 2 === (set === 0 ? hour === 13 ? 0 : 1 : 0); if (n.app.fem) n.app.beard = false;
        n.pos = { x: r.pos.x + SPOTS[i][0], y: r.pos.y + SPOTS[i][1] };
      });
    }, [hour, set, JOBS, SPOTS]);
    await wait(2500); await shot(name);
  }
  console.log(JSON.stringify({ label, open, errs, files: got.length, ms: Date.now() - t0 })); await b.close(); srv.close?.();
})();
