// What two mods look like in a run (decision 276): Alibi chip talks a hunter out of a chase, Signal jammer sends the first
// ping of the day astray, and Nutri-stims takes the hunger gauge off. node perkfx.cjs <webDir> <outDir> [w] [h] [lang=en|de]
const { chromium } = require('playwright');
const fs = require('fs');
const serve = require('./serve.cjs');
const [dir, out, W = 390, H = 844, lang = 'en'] = process.argv.slice(2);
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const srv = await serve(dir), errs = [];
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, hasTouch: +W < 600, isMobile: +W < 600 });
  await ctx.addInitScript(() => { window.requestAnimationFrame = (f) => setTimeout(() => f(performance.now()), 150); window.cancelAnimationFrame = clearTimeout; });
  await ctx.addInitScript((lang) => {
    localStorage.setItem('survive.intro', '1'); localStorage.setItem('stc-tips-v1', '["you","hunter"]');
    localStorage.setItem('survive.settings', JSON.stringify({ controls: 'tap', lang }));
  }, lang);
  await ctx.route((x) => x.protocol.startsWith('http') && x.hostname !== 'localhost', (r) => r.abort());
  const p = await ctx.newPage();
  p.setDefaultTimeout(40000);
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(srv.url); await p.waitForFunction(() => window.__game);
  const G = (f, a) => p.evaluate(f, a), shot = async (n, ms) => { await p.waitForTimeout(ms); await p.screenshot({ path: `${out}/${n}.png` }); };
  await G(() => { const g = window.__game; g.tipsOff = true; g.enter(); if (g.screen === 'brief') g.deploy(); g.skipLineup(); }); await p.waitForTimeout(600);
  await p.waitForFunction(() => { const g = window.__game; if (g.breakout || g.screen === 'breakout') g.breakoutSkip(); return g.screen === 'none' && !g.breakout && g.started; }, null, { polling: 300 });
  await p.waitForTimeout(4000);
  await G(() => {
    const s = window.__game.s, r = s.runner, g = window.__city[s.d].grid, h = s.hunters[0];
    s.perks = ['bottle', 'streetsmarts', 'jammer']; s.ping.next = 1e9; s.leads = [];
    for (const x of s.hunters) { x.district = s.d; x.pos = { x: 2, y: 2 }; x.blindUntil = 1e9; }
    const at = [[6, 0], [0, 6], [-6, 0], [0, -6]].map(([x, y]) => g.nearestWalkable({ x: r.pos.x + x, y: r.pos.y + y })).find((q) => g.lineOfSight(q, r.pos));
    Object.assign(h, { pos: { ...at }, path: [], mode: 'patrol', blindUntil: 0, suspicion: 100 });
  });
  await p.waitForFunction(() => window.__game.s.alibiDay !== undefined);
  await shot('1-alibi', 700);
  console.log('alibi', JSON.stringify(await G(() => { const s = window.__game.s; return { wanted: s.wanted, chase: !!s.chase, mode: s.hunters[0].mode }; })));
  await p.waitForTimeout(2500);
  await G(() => { const s = window.__game.s; s.ping.next = s.t; });
  await p.waitForFunction(() => window.__game.s.ping.last?.jammed);
  await shot('2-jammed', 700);
  console.log('ping ', JSON.stringify(await G(() => { const s = window.__game.s, q = s.ping.last; return { off: Math.round(Math.hypot(q.at.x - s.runner.pos.x, q.at.y - s.runner.pos.y)), r: q.r }; })));
  console.log('errors', JSON.stringify(errs.slice(0, 10)));
  await b.close(); srv.close();
})();
