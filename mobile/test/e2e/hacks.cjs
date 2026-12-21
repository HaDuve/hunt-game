// Hack sheet proof shots (owner's QA round): a draft of the new hacks, a hand of them with one selected, and the timed
// ones counting down in the HUD strip. node hacks.cjs <webDir> <outDir> [w] [h]
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, W = 390, H = 844] = process.argv.slice(2);
(async () => {
  const srv = await serve(dir);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: 2, hasTouch: +W < 600, isMobile: +W < 600 });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  const G = (f, a) => p.evaluate(f, a);
  const wait = (ms) => p.waitForTimeout(ms);
  await p.goto(srv.url);
  await p.waitForFunction(() => window.__game, null, { timeout: 30000 });
  await wait(1500);
  await G(() => window.__game.introDone()); await wait(800);
  await G(() => window.__game.skipLineup()); await wait(800);
  await G(() => window.__game.breakoutSkip());
  await p.waitForFunction(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; }, null, { timeout: 30000 });
  await wait(1500);
  await G(() => window.__game.skipTips());
  const tag = `${W}x${H}`;
  // Timed hacks running: they count down in the strip under the needs.
  await G(() => { const s = window.__game.s; s.ping.next = 1e9; for (const h of s.hunters) h.blindUntil = 1e9; s.buffs = { scanner: s.t + 230, focus: s.t + 95, gloves: s.t + 40 }; });
  await wait(600);
  await p.screenshot({ path: `${out}/${tag}-1-strip.png`, clip: { x: 0, y: 0, width: +W, height: 150 } });
  // A shard's draft of three new hacks above a hand of three, one selected.
  await G(() => { const g = window.__game, s = g.s; s.jokers = ['adrenaline', 'gift', 'implant']; s.draft = ['scanner', 'flashbang', 'binmap']; g.openJokers(); g.selectJoker('draft', 1); });
  await wait(900);
  await p.screenshot({ path: `${out}/${tag}-2-draft.png` });
  await G(() => { const g = window.__game; g.selectJoker('hand', 2); });
  await wait(500);
  await p.screenshot({ path: `${out}/${tag}-3-hand.png` });
  if (errs.length) console.log('errors', errs);
  await b.close(); srv.close();
})();
