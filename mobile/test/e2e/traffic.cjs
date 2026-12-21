// Traffic and crowds (decision 188): a street with vehicles by day and by night, and the hitch / alarm menu by a van.
// node traffic.cjs <webDir> <outDir> [w] [h] [scale]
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
  const shot = async (n) => { await p.screenshot({ path: `${out}/${n}.png` }); console.log('shot', n); };
  const G = (f, a) => p.evaluate(f, a);
  await p.goto(srv.url);
  await p.waitForFunction(() => window.__game, null, { timeout: 30000 });
  await p.waitForTimeout(1500);
  await G(() => window.__game.introDone()); await p.waitForTimeout(800);
  await G(() => window.__game.skipLineup()); await p.waitForTimeout(800);
  await G(() => window.__game.breakoutSkip());
  await p.waitForFunction(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; }, null, { timeout: 30000 });
  await p.waitForTimeout(1500);
  await G(() => window.__game.skipTips());
  // Rush hour: let the traffic fill up, keep hunters off you, then stand by a busy street.
  const busy = () => G(() => {
    const g = window.__game, s = g.s;
    s.ping.next = 1e12; for (const h of s.hunters) h.blindUntil = 1e12;
    const v = (s.traffic?.cars ?? []).filter((c) => c.kind !== 'bike').sort((a, b) => a.id - b.id)[0];
    if (v) { s.runner.pos = { x: Math.round(v.pos.x + 4), y: Math.round(v.pos.y + 4) }; s.runner.path = []; }
    return { cars: s.traffic?.cars.length ?? 0, walkers: (s.walkers ?? []).length, kinds: (s.traffic?.cars ?? []).map((c) => c.kind).join(',') };
  });
  await G(() => { const s = window.__game.s; s.t = Math.floor(s.t / 1440) * 1440 + 8.5 * 60; });
  await p.waitForTimeout(4000);
  console.log('day', JSON.stringify(await busy()));
  await p.waitForTimeout(1500); await shot('traffic-day');
  // A van alongside: its menu (hitch a ride, hack the alarm).
  const near = await G(() => {
    const g = window.__game, s = g.s, v = (s.traffic?.cars ?? []).find((c) => c.kind === 'van') ?? (s.traffic?.cars ?? [])[0];
    if (!v) return null;
    s.runner.pos = { x: Math.round(v.pos.x), y: Math.round(v.pos.y + 3) }; s.runner.path = [];
    return { kind: v.kind, id: v.id };
  });
  console.log('van', JSON.stringify(near));
  await p.waitForTimeout(600); await shot('traffic-van');
  // Night: headlights and taillights.
  await G(() => { const s = window.__game.s; s.t = Math.floor(s.t / 1440) * 1440 + 22 * 60; });
  await p.waitForTimeout(4000);
  console.log('night', JSON.stringify(await busy()));
  await p.waitForTimeout(1500); await shot('traffic-night');
  console.log('errors', JSON.stringify(errs.slice(0, 10)));
  await b.close(); srv.close();
})();
