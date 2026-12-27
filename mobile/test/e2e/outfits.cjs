// Proof shots of you in every outfit: your own head stays on whatever you wear. The hacker gear first, then the four outfits, on the same
// spot by day, one at night and one behind a wall.
// node outfits.cjs <webDir> <outDir> [label] [w] [h] [hacker 0..8] [seed]   (the same seed gives the same street on two builds)
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, label = 'phone', W = 390, H = 844, WHO = 0, SEED = 7] = process.argv.slice(2);
(async () => {
  const srv = await serve(dir), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: 2, hasTouch: +W < 600, isMobile: +W < 600 }), p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms), shot = (n) => p.screenshot({ path: `${out}/${label}-${n}.jpg`, type: 'jpeg', quality: 90 });
  await p.goto(srv.url); await p.waitForFunction(() => window.__game, null, { timeout: 30000 }); await wait(1200);
  await G(([q, who]) => { const g = window.__game; g.setHood(who); g.runSeed = q; g.loadRun(q, g.setup); }, [+SEED, +WHO]);
  await G(() => window.__game.introDone()); await wait(600); await G(() => window.__game.skipLineup()); await wait(800); await G(() => window.__game.breakoutSkip());
  for (let i = 0; i < 40 && !(await G(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; })); i++) await wait(300);
  await G(() => { const g = window.__game; g.closeControls(); g.skipTips(); g.tip = null; });
  // Open ground, away from the walls.
  await G(() => {
    const s = window.__game.s, grid = window.__city[s.d].grid, free = (x, y) => grid.walkable({ x, y }); let best = -1, at = s.runner.pos;
    for (let y = 8; y < grid.H - 8; y++) for (let x = 8; x < grid.W - 8; x++) { if (!free(x, y)) continue; let n = 0; for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) n += free(x + i, y + j) ? 1 : 0; if (n > best) { best = n; at = { x, y }; } }
    s.runner.pos = { ...at }; s.runner.queue = []; s.runner.current = null;
    s.hunters.forEach((h) => { h.pos = { x: 2, y: 2 }; h.path = []; h.mode = 'patrol'; h.target = null; h.suspicion = 0; h.blindUntil = 1e9; });
  });
  const set = (look, hour) => G(([look, hour]) => {
    const g = window.__game, s = g.s; s.runner.look = look; s.ping.next = 1e9; s.leads = []; s.t = Math.floor(s.t / 1440) * 1440 + hour * 60; g.setSpeed(0); g.zoom = 2;
    s.hunters.forEach((h) => { h.district = s.d; h.pos = { x: 2, y: 2 }; h.path = []; h.mode = 'patrol'; h.target = null; h.suspicion = 0; h.blindUntil = 1e9; });
  }, [look, hour]);
  await set('hacker', 12); await G(() => window.__game.setSpeed(1)); await wait(5000); // the day's goals have come and gone; no hunter is near
  for (const look of ['hacker', 'worker', 'cleaner', 'visitor', 'local']) { await set(look, 12); await wait(1500); await shot(`day-${look}`); }
  await set('worker', 23); await wait(1500); await shot('night-worker');
  // Behind a building: your outline shows through it in every outfit.
  await G(() => { const g = window.__game, s = g.s, grid = window.__city[s.d].grid, r = s.runner.pos; let d = 1e9, at = r; for (let y = 8; y < grid.H - 8; y++) for (let x = 8; x < grid.W - 8; x++) if (grid.walkable({ x, y }) && [3, 4, 5].every((k) => !grid.walkable({ x: x + k, y: y + k }))) { const q = Math.hypot(x - r.x, y - r.y); if (q < d) { d = q; at = { x, y }; } } s.runner.pos = { ...at }; });
  await set('worker', 12); await wait(1500); await shot('behind-worker');
  console.log(JSON.stringify({ label, errs, hood: await G(() => window.__game.meta.you.hood) })); await b.close(); srv.close?.();
})();
