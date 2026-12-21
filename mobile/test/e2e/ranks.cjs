// Chain of command proof shots (owner QA, Dec 2026): the deploy screen shows the boss and the elites; on the street the
// boss (white kit, crown plate) and an elite (heavy kit, chevron plate) stand near you among rookies.
// node ranks.cjs <webDir> <outDir> [2d|3d] [w] [h]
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
  await G(() => window.__game.introDone());
  await wait(4500);
  await p.screenshot({ path: `${out}/${gfx}-1-deploy.png` });
  console.log('lineup', JSON.stringify(await G(() => window.__game.lineup?.cast.map((c) => [c.name, c.rank, c.squad, c.where]))));
  await G(() => window.__game.skipLineup()); await wait(800);
  await G(() => window.__game.breakoutSkip());
  await p.waitForFunction(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; }, null, { timeout: 30000 });
  await G(() => window.__game.skipTips());
  await G(() => window.__game.setSpeed(2));
  await wait(9000);
  await G(() => window.__game.skipTips());
  // Midday, no pings; bring the boss into your district and stand the officers and a rookie a few steps from you.
  const who = await G(() => {
    const g = window.__game, s = g.s, grid = window.__city[s.d].grid, r = s.runner;
    s.ping.next = 1e9; s.leads = [];
    s.t = Math.floor(s.t / 1440) * 1440 + 13 * 60;
    const here = s.hunters.filter((h) => h.district === s.d);
    const boss = s.hunters.find((h) => h.rank === 2) ?? here[0];
    const elite = here.find((h) => h.rank === 1) ?? here[1];
    const rookie = here.find((h) => !h.rank && h !== boss) ?? here[2];
    const spots = [[-5, 3], [6, -2], [1, 7]];
    [boss, elite, rookie].forEach((h, i) => {
      if (!h) return;
      h.district = s.d;
      h.pos = grid.nearestWalkable({ x: r.pos.x + spots[i][0], y: r.pos.y + spots[i][1] });
      h.path = []; h.mode = 'patrol'; h.target = null; h.suspicion = 0; h.blindUntil = s.t + 999;
    });
    for (const h of s.hunters) if (h.district === s.d && ![boss, elite, rookie].includes(h)) h.district = (s.d + 1) % window.__city.length;
    r.look = 'local'; r.oocUntil = 0; g.setSpeed(1); g.zoom = 2;
    return [boss, elite, rookie].map((h) => h && [h.name, h.rank, h.app.kit]);
  });
  console.log('street', JSON.stringify(who));
  await wait(1200);
  await G(() => window.__game.setSpeed(0));
  await wait(2500);
  console.log('dist', JSON.stringify(await G(() => { const s = window.__game.s; return s.hunters.filter((h) => h.district === s.d).map((h) => [h.name, h.rank, Math.round(Math.hypot(h.pos.x - s.runner.pos.x, h.pos.y - s.runner.pos.y)), h.mode]); })));
  await p.screenshot({ path: `${out}/${gfx}-2-street.png` });
  console.log('errors', JSON.stringify(errs));
  await b.close(); srv.close();
})();
