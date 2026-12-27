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
  await G(() => { const g = window.__game; g.introDone(); g.skipLineup(); }); await wait(300);
  for (let i = 0; i < 60 && !(await G(() => { const g = window.__game; if (g.screen === 'deploy') g.skipLineup(); g.breakoutSkip(); g.closeControls(); return g.screen === 'none' && !g.breakout && g.started; })); i++) await wait(250);
  await G(() => window.__game.skipTips());
  const tag = `${W}x${H}`;
  // Timed hacks running: they count down in the strip under the needs.
  await G(() => { const s = window.__game.s; s.ping.next = 1e9; for (const h of s.hunters) h.blindUntil = 1e9; s.buffs = { scanner: s.t + 230, focus: s.t + 95, gloves: s.t + 40 }; });
  await wait(600);
  await p.screenshot({ path: `${out}/${tag}-1-strip.png`, clip: { x: 0, y: 0, width: +W, height: 150 } });
  // A shard's draft of three new hacks above a hand of three, one selected.
  await G(() => { const g = window.__game, s = g.s; s.jokers = ['adrenaline', 'gift', 'implant']; s.draft = ['scanner', 'flashbang', 'binmap']; s.perks = []; g.dayCard = null; g.dayPending = null; g.openJokers(); g.selectJoker('draft', 1); });
  await wait(900);
  await p.screenshot({ path: `${out}/${tag}-2-draft.png` });
  await G(() => { const g = window.__game; g.toggleUpload(2); });
  await wait(500);
  await p.screenshot({ path: `${out}/${tag}-3-hand.png` });
  // The upload (decision 272): nothing picked, two picked in order, on its way, and the sheet opened again meanwhile.
  await G(() => { const g = window.__game, s = g.s; g.closeJokers(); s.draft = null; s.jokers = ['pills', 'coin', 'gloves']; s.buffs = {}; g.openJokers(); });
  await wait(700);
  await p.screenshot({ path: `${out}/${tag}-4-none.png` });
  const card = (n) => p.getByRole('button', { name: new RegExp(`^${n}`) }).last(), press = (l) => (+W < 600 ? l.tap() : l.click());
  await press(card('grip.exe')); await press(card('wake.exe')); await wait(400);
  await p.screenshot({ path: `${out}/${tag}-5-two.png` });
  await press(card('Upload 2 hacks')); await wait(2600);
  await p.screenshot({ path: `${out}/${tag}-6-way.png` });
  await G(() => window.__game.openJokers()); await wait(600);
  await p.screenshot({ path: `${out}/${tag}-7-again.png` });
  await press(card('grip.exe')); await press(card('wake.exe')); await wait(400);
  await p.screenshot({ path: `${out}/${tag}-8-stop.png` });
  console.log(tag, JSON.stringify(await G(() => window.__game.s.upload)));
  if (errs.length) console.log('errors', errs);
  await b.close(); srv.close();
})();
