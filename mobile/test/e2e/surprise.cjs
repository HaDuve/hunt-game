// The surprise New Game+ (decision 181): every screen that frames the leak as the goal, the apparent ending, and the
// twist. Runs on builds with or without the twist stage. node surprise.cjs <webDir> <outDir> [w] [h]
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, W = 390, H = 844] = process.argv.slice(2);
const app = { skin: 1, hair: 3, len: 1, beard: false };
const meta = (o) => JSON.stringify({
  v: 1, runs: 9, wins: 2, unlocked: ['oldtown', 'downtown', 'harbor', 'riverside', 'market', 'campus'], perks: ['bottle', 'burner', 'safehouse', 'jammer'], slots: 3, loadout: ['bottle', 'jammer'],
  starts: [], fresh: null, nemesis: { name: 'Vex', app, rank: 2, traits: ['eagle', 'bloodhound'], caught: 3, since: 2 },
  contacts: [{ name: 'Rosa', role: 'local', app, key: 'harbor', since: 4 }], offer: null, you: { alias: 'Moth', hood: 2 }, best: { days: 4, shards: 3 },
  crew: [{ alias: 'Wren', hood: 4, run: 4 }, { alias: 'Moth', hood: 2, run: 7 }], lastCrew: [], ng: 0, ...o,
});
(async () => {
  const srv = await serve(dir);
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: 2, hasTouch: +W < 600, isMobile: +W < 600 });
  await ctx.addInitScript(([m1, m2]) => {
    if (localStorage.getItem('seeded')) return;
    localStorage.setItem('seeded', '1'); localStorage.setItem('survive.intro', '1'); localStorage.setItem('stc-tips-v1', '["you","hunter"]');
    localStorage.setItem('survive.meta', m1); localStorage.setItem('survive.meta.2', m2);
  }, [meta({}), meta({ runs: 31, wins: 7, crew: [{ alias: 'Nyx', hood: 1, run: 30 }], ng: 2, you: { alias: 'Nyx', hood: 1 }, nemesis: null })]);
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  const shot = async (n) => { await p.screenshot({ path: `${out}/${n}.png` }); console.log('shot', n); };
  const G = (f, a) => p.evaluate(f, a);
  await p.goto(srv.url);
  await p.waitForFunction(() => window.__game, null, { timeout: 30000 });
  await p.waitForTimeout(2200); await shot('1-title');
  await G(() => window.__game.openSlots()); await p.waitForTimeout(1200); await shot('2-slots');
  await G(() => window.__game.closeSlots());
  // An escape: the third copy out (two on the save).
  await G(() => { const g = window.__game; g.enter(); g.deploy(); g.skipLineup(); });
  await p.waitForTimeout(2500);
  await G(() => { const g = window.__game; g.skipTips(); g.tip = null; g.s.result = { kind: 'win' }; });
  await p.waitForFunction(() => window.__game.screen === 'result', null, { timeout: 20000 });
  await p.waitForTimeout(2500); await shot('3-escaped');
  await G(() => window.__game.afterResult()); await p.waitForTimeout(3800); await shot('4-finale');
  if (+W < 600) await p.evaluate(() => { const el = [...document.querySelectorAll('div')].filter((d) => d.scrollHeight > d.clientHeight + 20 && getComputedStyle(d).overflowY !== 'visible').pop(); if (el) el.scrollTop = 1e5; });
  await p.waitForTimeout(500); await shot('5-finale-bottom');
  const twist = await G(() => typeof window.__game.finaleTwist === 'function');
  if (twist) {
    await G(() => window.__game.finaleTwist()); await p.waitForTimeout(600); await shot('6-twist-glitch');
    await p.waitForTimeout(3500); await p.evaluate(() => document.querySelectorAll('div').forEach((d) => { d.scrollTop = 0; })); await p.waitForTimeout(300); await shot('7-twist');
    if (+W < 600) await p.evaluate(() => { const el = [...document.querySelectorAll('div')].filter((d) => d.scrollHeight > d.clientHeight + 20 && getComputedStyle(d).overflowY !== 'visible').pop(); if (el) el.scrollTop = 1e5; });
    await p.waitForTimeout(500); await shot('8-twist-bottom');
  }
  await G(() => window.__game.startNewGamePlus()); await p.waitForTimeout(1500); await shot('9-spoils-after');
  await p.reload(); await p.waitForFunction(() => window.__game, null, { timeout: 30000 }); await p.waitForTimeout(2200); await shot('10-title-ng');
  console.log('errors', JSON.stringify(errs.slice(0, 10)));
  await b.close(); srv.close();
})();
