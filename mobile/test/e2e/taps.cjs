// Nothing asks for a hold: skip, deploy, erase and give up are one tap, and a double tap never runs the button that comes up
// under it. node taps.cjs <webDir> <outDir> [w] [h] [lang]
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, W = 390, H = 844, lang = 'en'] = process.argv.slice(2);
const NAMES = { en: { skip: 'Skip', map: 'See the map', deploy: 'Deploy', ask: 'Give up run', give: 'Give up for good', trash: 'Erase slot 1', erase: 'Erase for good', keep: 'Keep this run' },
  de: { skip: 'Überspringen', map: 'Zur Karte', deploy: 'Absetzen', ask: 'Run aufgeben', give: 'Endgültig aufgeben', trash: 'Slot 1 löschen', erase: 'Endgültig löschen', keep: 'Diesen Run behalten' } }[lang];
(async () => {
  const srv = await serve(dir), b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: +W < 600 ? 2 : 1, hasTouch: +W < 600, isMobile: +W < 600, locale: lang });
  const p = await ctx.newPage(), errs = [], bad = [];
  p.on('pageerror', (e) => errs.push(e.message));
  const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms);
  const btn = (n) => p.getByRole('button', { name: n, exact: true });
  const shot = (n) => p.screenshot({ path: `${out}/${W}-${lang}-${n}.png` });
  const ok = (what, yes) => { console.log(yes ? 'ok  ' : 'FAIL', what); if (!yes) bad.push(what); };
  /** Two presses in the same place, 120 ms apart. */
  const twice = async (n) => { const r = await btn(n).boundingBox(), x = r.x + r.width / 2, y = r.y + r.height / 2; await p.mouse.click(x, y); await wait(120); await p.mouse.click(x, y); };
  const state = () => G(() => { const g = window.__game; return { screen: g.screen, map: g.dropMap, run: g.savedRun, ask: g.giveUpAsk, erasing: g.erasing, runs: g.meta.runs }; });

  await p.goto(srv.url); await p.waitForFunction(() => window.__game, null, { timeout: 30000 }); await wait(1500);
  await G(() => window.__game.enter()); await btn(NAMES.skip).waitFor(); await wait(1200); await shot('1-skip');
  await btn(NAMES.skip).click(); await wait(300);
  ok('a tap skips the intro', (await state()).screen === 'deploy');
  await wait(3200);
  await twice(NAMES.map); await wait(500);
  ok('a double tap on "See the map" stops at the map', (await state()).screen === 'deploy' && (await state()).map);
  await wait(500); await shot('2-deploy');
  await btn(NAMES.deploy).click(); await wait(300);
  ok('a tap deploys', (await state()).screen !== 'deploy');

  // Leave the run, back to the title.
  await G(() => { const g = window.__game; g.breakoutSkip(); g.closeControls(); g.skipTips(); g.tip = null; g.tipsOff = true; g.dayPending = null; }); await wait(2500);
  await G(() => { const g = window.__game; g.setSpeed(0); g.askLeave(); g.leaveRun(); }); await wait(1500);
  ok('the run is saved', (await state()).run !== null);
  await twice(NAMES.ask); await wait(500);
  ok('a double tap on "Give up run" only asks', (await state()).ask && (await state()).run !== null);
  await shot('3-give-up');
  await btn(NAMES.keep).click(); await wait(200); ok('✕ keeps the run', !(await state()).ask && (await state()).run !== null);
  await btn(NAMES.ask).click(); await wait(600); await btn(NAMES.give).click(); await wait(300);
  ok('a tap gives the run up', (await state()).run === null);

  await G(() => { const g = window.__game; g.meta.runs = 3; g.openSlots(); }); await wait(900);
  await btn(NAMES.trash).click(); await wait(700); await shot('4-erase');
  await btn(NAMES.erase).click(); await wait(400);
  ok('a tap erases the save', (await state()).runs === 0 && (await state()).erasing === null);
  console.log('errors', JSON.stringify(errs.slice(0, 10)));
  await b.close(); srv.close(); process.exit(bad.length || errs.length ? 1 : 0);
})();
