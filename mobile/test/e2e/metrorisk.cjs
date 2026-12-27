// The metro's risk as you see it (metro audit 1, 2 and 8): the entrance pill with nobody about, with a boss after you and
// back too soon, then a ticket check on board and the street after it.
// node metrorisk.cjs <webDir> <outDir> <desktop|phone|side> [de]
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, mode = 'desktop', lang] = process.argv.slice(2);
const [W, H] = { desktop: [1280, 800], phone: [390, 844], side: [844, 390] }[mode], phone = mode !== 'desktop';
(async () => {
  const srv = await serve(dir);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: phone ? 2 : 1, hasTouch: phone, isMobile: phone, locale: lang === 'de' ? 'de-DE' : 'en-US' });
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms);
  const shot = (n) => p.screenshot({ path: `${out}/${mode}${lang ? `-${lang}` : ''}-${n}.png` });
  await p.goto(srv.url);
  await p.waitForFunction(() => window.__game, null, { timeout: 30000 });
  await wait(1000);
  await G(() => { const g = window.__game; g.enter(); g.introDone(); }); await wait(2000);
  await G(() => window.__game.deploy()); await wait(4200);
  await G(() => { const g = window.__game; if (g.screen === 'deploy') g.skipLineup(); }); await wait(600);
  await G(() => { const g = window.__game; if (g.breakout || g.screen === 'breakout') g.breakoutSkip(); g.closeControls(); }); await wait(2500);
  // To a station, nobody about.
  const place = () => G(() => {
    const g = window.__game, s = g.s, C = window.__city;
    g.skipTips(); g.tip = null; g.tipsOff = true; g.dayPending = null;
    if (!C[s.d].hasSubway) { s.d = C.findIndex((c) => c.hasSubway); s.npcs = s.people[s.d]; }
    window.__hunters ??= s.hunters.slice();
    s.ping.next = 1e9; s.leads = []; s.npcs = []; s.hunters = []; s.wanted = 0; s.t = Math.floor(s.t / 1440) * 1440 + 13 * 60;
    const grid = C[s.d].grid, st = grid.spots('S')[0];
    Object.assign(s.runner, { pos: grid.nearestWalkable(st), path: [], queue: [], needs: { hunger: 100, thirst: 100, energy: 100 } });
    return { d: s.d };
  });
  const pill = () => G(() => { const m = window.__game.shown(); return m && { word: m.step.word, gain: m.step.gain, loss: m.step.loss, notes: m.step.notes }; });
  await place(); await wait(1500); console.log('alone', JSON.stringify(await pill())); await shot('1-alone');
  await G(() => {
    const g = window.__game, s = g.s, h = window.__hunters[0], grid = window.__city[s.d].grid;
    Object.assign(h, { district: s.d, rank: 2, name: 'Holt', mode: 'patrol', suspicion: 0, path: [], target: null, blindUntil: 0, z: 0, pos: grid.nearestWalkable({ x: s.runner.pos.x + 7, y: s.runner.pos.y + 5 }) });
    s.hunters = [h]; g.timeScale = 0;
  });
  await wait(900); console.log('boss', JSON.stringify(await pill())); await shot('2-boss');
  await G(() => { const g = window.__game, s = g.s; s.hunters = []; s.stops = { n: 3, at: s.t }; });
  await wait(900); console.log('again', JSON.stringify(await pill())); await shot('3-again');
  await G(() => { const g = window.__game, s = g.s; s.stops = undefined; g.timeScale = 1; g.act(); });
  await p.waitForFunction(() => window.__game.s.travel && !window.__game.departFx, null, { timeout: 30000 });
  await G(() => { const g = window.__game, s = g.s; g.timeScale = 0; window.__hunters[0].district = s.travel.to; s.hunters = [window.__hunters[0]]; });
  await wait(500); await shot('4-riding');
  // An inspector for certain, through the game's own check.
  await G(() => { const g = window.__game, s = g.s; s.stops = undefined; s.travel.loop.carried = 5; s.travel.arrive = s.t; g.timeScale = 1; });
  await p.waitForFunction(() => window.__game.s.travel?.loop?.caught || !window.__game.s.travel || window.__game.s.travel.loop.passed > 6, null, { timeout: 60000 });
  await wait(200); console.log('caught', JSON.stringify(await G(() => ({ caught: window.__game.s.travel?.loop?.caught, alert: [...document.querySelectorAll('[role=alert]')].map((e) => e.getAttribute('aria-label')) }))));
  await G(() => { window.__game.timeScale = 0; }); await wait(300); await shot('5-caught');
  await G(() => { const g = window.__game; g.act(); g.timeScale = 1; });
  await p.waitForFunction(() => !window.__game.s.travel && !window.__game.arriveFx, null, { timeout: 60000 });
  await wait(500); await shot('6-street');
  console.log('errors', JSON.stringify(errs));
  await b.close(); srv.close?.(); process.exit(errs.length ? 1 : 0);
})();
