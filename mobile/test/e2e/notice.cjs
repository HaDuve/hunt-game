// Reading a notice board opens the city map on what it says (decision 328).
// node notice.cjs <webDir> <outDir> [w] [h] [scale] [prefix] [lang]
// Saves <prefix>note-new-1/2.png (a shard next door, while and after it lands), <prefix>note-narrowed.png, <prefix>map-after.png.
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, W = 390, H = 844, DPR = 2, pre = '', lang = 'en'] = process.argv.slice(2);
(async () => {
  const srv = await serve(dir);
  const b = await chromium.launch();
  const mobile = +W < 600 || +H < 500;
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: +DPR, hasTouch: mobile, isMobile: mobile });
  await ctx.addInitScript(([c, l]) => { try { localStorage.setItem('survive.settings', JSON.stringify({ controls: c, lang: l })); } catch {} }, [mobile ? 'tap' : 'mouse', lang]);
  const p = await ctx.newPage();
  const errs = [], bad = [];
  p.on('pageerror', (e) => errs.push(e.message));
  const G = (f, a) => p.evaluate(f, a);
  const wait = (ms) => p.waitForTimeout(ms);
  const ok = (what, v) => { console.log(v ? 'ok  ' : 'FAIL', what); if (!v) bad.push(what); };
  const shot = (n) => p.screenshot({ path: `${out}/${pre}${n}.png` });
  await p.goto(srv.url);
  await p.waitForFunction(() => window.__game, null, { timeout: 30000 });
  await wait(1500);
  await G(() => { const g = window.__game; g.enter(); g.introDone(); }); await wait(800);
  await G(() => { const g = window.__game; g.deploy(); }); await wait(500);
  await G(() => { const g = window.__game; if (g.screen === 'deploy') g.skipLineup(); }); await wait(500);
  await G(() => { const g = window.__game; if (g.breakout || g.screen === 'breakout') g.breakoutSkip(); }); await wait(2500);
  await G(() => { const g = window.__game; if (g.controlsOpen) g.closeControls(); g.skipTips(); }); await wait(800);
  // Stand at a board and press the button that reads it. `rough`: a shard here you know of roughly, else one you don't know.
  const read = async (rough) => {
    await G((rough) => {
      const g = window.__game, s = g.s, o = g.objectsHere().find((q) => q.spot === 'board');
      s.hunters = []; s.used = {}; if (s.rpg) s.rpg.picks = 0; // a level-up would take its turn first s.exit.known = false; s.npcs.forEach((n) => { n.path = []; });
      const c = s.clues[0]; s.clues = [c]; c.known = rough;
      if (rough) { c.d = s.d; c.at = { x: 30, y: 60 }; c.hint = { x: 44, y: 72 }; c.r = 48; }
      s.runner.pos = { x: o.p.x, y: o.p.y + 2 }; s.runner.path = []; s.runner.queue = [];
      g.setSpeed(1);
    }, rough);
    await wait(900);
    // The game's own step for the board, whatever else stands near.
    await G(() => { const g = window.__game, s = g.s, r = s.runner, o = g.objectsHere().find((q) => q.spot === 'board'); r.queue.push({ kind: 'spot', at: { ...r.pos }, spot: 'board', verb: 'read' }); });
    await p.waitForFunction(() => window.__game.mapOpen, null, { timeout: 20000 });
  };
  await read(false);
  ok('the map opens by itself', await G(() => window.__game.mapOpen && window.__game.paused()));
  await wait(450); await shot('note-new-1'); await wait(1600); await shot('note-new-2');
  ok('it says where the note points', await p.getByText(lang === 'de' ? /Der Zettel verrät einen Shard/ : /The note points to a shard/).count() === 1);
  ok("no other hacker's ping on it", await p.getByLabel(/last ping|letzter Ping/).count() === 0);
  await G(() => window.__game.closeMap()); await wait(700);
  await G(() => window.__game.toggleMap()); await wait(700); await shot('map-after');
  ok('opened again it is the plain city map', await p.getByText(lang === 'de' ? /Der Zettel/ : /The note/).count() === 0);
  await G(() => window.__game.closeMap()); await wait(700);
  await read(true); await wait(2200); await shot('note-narrowed');
  ok('it says that the circle is smaller', await p.getByText(lang === 'de' ? /im kleineren Kreis/ : /inside the smaller circle/).count() === 1);
  ok('no errors', !errs.length); if (errs.length) console.log(errs.slice(0, 5));
  await b.close(); srv.close();
  process.exit(bad.length ? 1 : 0);
})();
