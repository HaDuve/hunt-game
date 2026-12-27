// Every mod behind a feat (decision 282), on a brand new save: the pick after a run with two feats, the loadout and the
// list of goals with no mod yet, one mod that needs no pick, one with new districts, and the toast in the run.
// node feats.cjs <webDir> <outDir> [w] [h] [lang=en|de]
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
  const say = async (n) => console.log(n.padEnd(12), JSON.stringify(await G(() => { const g = window.__game, m = g.meta; return { screen: g.screen, runs: m.runs, own: m.perks, on: g.s.perks, offer: m.offer?.cards.map((c) => c.key) ?? null }; })));
  /** Into the street, then caught (by a hunter, or collapsed: nothing else to tell) with these feats done; up to the screen after the case file. */
  const play = async (stats, kind = 'caught', live) => {
    await G(() => { const g = window.__game; g.tipsOff = true; if (g.screen === 'title') g.enter(); if (g.screen === 'brief') g.deploy(); g.skipLineup(); }); await p.waitForTimeout(600);
    await p.waitForFunction(() => { const g = window.__game; if (g.breakout || g.screen === 'breakout') g.breakoutSkip(); return g.screen === 'none' && !g.breakout && g.started; }, null, { polling: 300 });
    if (live) await live();
    await G(([stats, kind]) => { const g = window.__game; Object.assign(g.s.rpg.stats, stats); g.s.result = kind === 'caught' ? { kind, by: g.s.hunters.find((h) => h.district === g.s.d)?.id ?? 0 } : { kind }; }, [stats, kind]);
    await p.waitForFunction(() => window.__game.screen === 'result' && window.__game.resultReady());
    await G(() => window.__game.afterResult());
  };
  // Nothing done, nobody to tell of: straight back to the title.
  await play({ chases: 2 }, 'collapsed'); await say('none');
  await G(() => window.__game.enter()); await shot('1-loadout-none', 1800);
  await G(() => window.__game.showLocks(true)); await shot('2-goals'); await G(() => window.__game.showLocks(false));
  // One feat, in the run that brings districts.
  await play({ looks: 3 }, 'collapsed', async () => {
    await G(() => { const s = window.__game.s; s.jokers = ['scanner']; s.setup.feats = ['pockets']; s.rpg.stats.hacks = 4; window.__game.s.hunters.forEach((h) => { h.blindUntil = 1e9; }); });
    await G(() => { const g = window.__game; g.s.jokers = ['scanner']; g.openJokers(); g.toggleUpload(0); g.confirmJoker(); g.uploadFrame(5); });
    await p.waitForFunction(() => window.__game.s.rpg.stats.hacks >= 5);
    await shot('3-toast', 300);
    await G(() => { window.__game.s.rpg.stats.looks = 2; window.__game.toggleLog(); }); await shot('3b-today'); await G(() => window.__game.closeLog());
    await G(() => { window.__game.s.rpg.stats.hacks = 0; });
  });
  await shot('4-one', 2200); await say('one+turf');
  await G(() => { const g = window.__game; g.claimCard(1); g.nextRun(); });
  await play({ chases: 4, pings: 9, jacks: 3 }); await shot('5-pick', 2200); await say('three');
  await G(() => window.__game.claimCard(2)); await shot('6-kept', 1200); await say('kept');
  await G(() => { const g = window.__game; g.nextRun(); g.enter(); }); await shot('7-loadout', 1800);
  await G(() => window.__game.showLocks(true)); await shot('8-goals-later'); await say('next');
  console.log('errors', JSON.stringify(errs.slice(0, 10)));
  await b.close(); srv.close();
})();
