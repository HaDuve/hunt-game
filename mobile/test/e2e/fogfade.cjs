// Fade at the edge of sight (owner QA, Dec 2026): a car you lose sight of stays 0.5 s, then fades out over 0.5 s; one you see
// on and off in quick turns never blinks. The game is paused, so only the view changes.
// node fogfade.cjs <webDir> <outDir> [w] [h] [scale]
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, W = 390, H = 844, DPR = 2] = process.argv.slice(2);
(async () => {
  const srv = await serve(dir);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: +DPR, hasTouch: +W < 600, isMobile: +W < 600 });
  await ctx.addInitScript(() => { try { localStorage.setItem('survive.settings', JSON.stringify({ controls: 'tap' })); } catch {} });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  const shot = async (n) => { await p.screenshot({ path: `${out}/${n}.png` }); console.log('shot', n); };
  const G = (f, a) => p.evaluate(f, a);
  // A fake clock, so the fade is filmed frame by frame on game time, however slow the software GPU draws.
  await p.clock.install();
  await p.goto(srv.url);
  await p.waitForFunction(() => window.__game, null, { timeout: 30000 });
  await p.waitForTimeout(1500);
  await G(() => window.__game.introDone()); await p.waitForTimeout(800);
  await G(() => window.__game.skipLineup()); await p.waitForTimeout(800);
  await G(() => window.__game.breakoutSkip());
  await p.waitForFunction(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; }, null, { timeout: 30000 });
  await p.waitForTimeout(1500);
  await G(() => window.__game.skipTips());
  await G(() => { const s = window.__game.s; s.t = Math.floor(s.t / 1440) * 1440 + 8.5 * 60; s.ping.next = 1e12; for (const h of s.hunters) h.blindUntil = 1e12; });
  await p.waitForTimeout(5000);
  // Two spots a step or two apart: from one you see a car, from the other a building hides it.
  const spots = await G(() => {
    const g = window.__game, s = g.s, gr = window.__city[s.d].grid, R = (q) => ({ x: Math.round(q.x), y: Math.round(q.y) });
    const free = (c) => { const n = gr.nearestWalkable(c); return n.x === c.x && n.y === c.y; };
    for (const v of (s.traffic?.cars ?? []).filter((c) => c.kind !== 'bike')) {
      const vc = R(v.pos);
      for (let dx = -7; dx <= 7; dx++) for (let dy = -7; dy <= 7; dy++) {
        const a = { x: vc.x + dx, y: vc.y + dy };
        if (Math.hypot(dx, dy) < 3 || !free(a) || !gr.fov(a).has(gr.key(vc))) continue;
        for (const [ex, ey] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) {
          const c = { x: a.x + ex, y: a.y + ey };
          if (free(c) && !gr.fov(c).has(gr.key(vc))) { g.speed = 0; return { car: v.id, kind: v.kind, a, b: c }; }
        }
      }
    }
    return null;
  });
  console.log('spots', JSON.stringify(spots));
  if (!spots) { console.log('no spot found'); await b.close(); srv.close(); return; }
  const at = (c) => G((c) => { const s = window.__game.s; s.runner.pos = { ...c }; s.runner.path = []; }, c);
  await at(spots.a); await p.waitForTimeout(2000); await shot('0-seen');
  await p.clock.pauseAt((await G(() => Date.now())) + 100);
  const step = (ms) => p.clock.runFor(ms);
  await at(spots.b);
  let t = 0;
  for (const ms of [250, 450, 650, 800, 950, 1100]) { await step(ms - t); t = ms; await shot(`1-lost-${ms}`); }
  // In and out of sight every 50 ms of game time for 1.5 s: the car should hold steady, not blink.
  await at(spots.a); await step(1500); await shot('2-toggle-0');
  for (let k = 1; k <= 30; k++) { await at(k % 2 ? spots.b : spots.a); await step(50); if (k % 10 === 0) await shot(`2-toggle-${k * 50}`); }
  console.log('errors', JSON.stringify(errs.slice(0, 10)));
  await b.close(); srv.close();
})();
