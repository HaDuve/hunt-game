// A brand new save (decision 271): no perks on the first run, the pick after it, the loadout with that one perk, and the
// list of those still locked. node firstperk.cjs <webDir> <outDir> [w] [h] [lang=en|de]
const { chromium } = require('playwright');
const fs = require('fs');
const serve = require('./serve.cjs');
const [dir, out, W = 390, H = 844, lang = 'en'] = process.argv.slice(2);
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const srv = await serve(dir), errs = [];
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, hasTouch: +W < 600, isMobile: +W < 600 });
  // Drawn in software: a few frames a second are plenty for stills.
  await ctx.addInitScript(() => { window.requestAnimationFrame = (f) => setTimeout(() => f(performance.now()), 150); window.cancelAnimationFrame = clearTimeout; });
  await ctx.addInitScript((lang) => {
    if (localStorage.getItem('seeded')) return;
    localStorage.setItem('seeded', '1'); localStorage.setItem('survive.intro', '1'); localStorage.setItem('stc-tips-v1', '["you","hunter"]');
    localStorage.setItem('survive.settings', JSON.stringify({ controls: 'tap', lang }));
  }, lang);
  await ctx.route((x) => x.protocol.startsWith('http') && x.hostname !== 'localhost', (r) => { errs.push(`blocked ${r.request().url()}`); return r.abort(); });
  const p = await ctx.newPage();
  p.setDefaultTimeout(40000);
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(srv.url); await p.waitForFunction(() => window.__game);
  const G = (f, a) => p.evaluate(f, a), shot = async (n, ms = 900) => { await p.waitForTimeout(ms); await p.screenshot({ path: `${out}/${n}.png` }); };
  const perks = () => G(() => { const g = window.__game; return { screen: g.screen, own: g.meta.perks, on: g.meta.loadout, run: g.s.perks, offer: g.meta.offer?.cards.map((c) => c.key) }; });
  await G(() => { const g = window.__game; g.tipsOff = true; g.enter(); if (g.screen === 'brief') g.deploy(); g.skipLineup(); }); await p.waitForTimeout(600);
  // `tipsOff` keeps a new player's controls card away. The opening can start late on a slow renderer: skip until the run is on.
  await p.waitForFunction(() => { const g = window.__game; if (g.breakout || g.screen === 'breakout') g.breakoutSkip(); return g.screen === 'none' && !g.breakout && g.started; }, null, { polling: 300 });
  console.log('first run', JSON.stringify(await perks()));
  await G(() => { const g = window.__game; g.s.result = { kind: 'caught', by: g.s.hunters.find((h) => h.district === g.s.d)?.id ?? 0 }; });
  await p.waitForFunction(() => window.__game.screen === 'result'); await p.waitForTimeout(1500);
  await G(() => window.__game.afterResult()); await shot('1-pick', 2200);
  console.log('after it ', JSON.stringify(await perks()));
  await G(() => window.__game.claimCard(0)); await shot('2-taken', 1200);
  await G(() => { const g = window.__game; g.nextRun(); if (g.screen === 'title') g.enter(); }); await shot('3-loadout', 1800);
  console.log('next run ', JSON.stringify(await perks()));
  await G(() => window.__game.showLocks(true)); await shot('4-locked');
  // The feat that unlocks Hobo is at the end of the list.
  await p.getByText('Hobo', { exact: true }).last().scrollIntoViewIfNeeded(); await shot('5-feat');
  console.log('errors', JSON.stringify(errs.slice(0, 10)));
  await b.close(); srv.close();
})();
