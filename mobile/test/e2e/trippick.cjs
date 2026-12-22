// One-tap metro (QA round 7): a station's "Take the metro" row opens the map with the metro's districts lit; pressing a
// lit district sets off. Saves a screenshot of each step. node trippick.cjs <webDir> <outDir> [w] [h]
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, W = 390, H = 844, DPR = 2] = process.argv.slice(2);
(async () => {
  const srv = await serve(dir);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: +DPR, hasTouch: true, isMobile: +W < 600 });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  const G = (f, a) => p.evaluate(f, a);
  // Virtual frame time: every display frame moves the game 1/60 s however slow headless Chrome draws, and the
  // clock holds while a screenshot is taken (performance.now reads the same clock, so timers set from it agree), so each shot lands where the script says.
  await p.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window);
    let last = -1; window.__vt = 0; window.__hold = false;
    performance.now = () => window.__vt;
    window.requestAnimationFrame = (cb) => raf((t) => { if (t !== last) { last = t; if (!window.__hold) window.__vt += 1000 / 60; } cb(window.__vt); });
  });
  const vt = () => G(() => window.__vt);
  const wait = async (ms) => { const end = (await vt()) + ms; while ((await vt()) < end) await p.waitForTimeout(10); };
  /** Run until `f` holds. */
  const until = async (f, max = 20000) => { const end = (await vt()) + max; while (!(await G(f))) { if ((await vt()) > end) { await p.screenshot({ path: `${out}/fail.png` }); console.log('state', JSON.stringify(await G(() => { const g = window.__game, s = g.s; return { cine: !!g.cine, ov: !!g.overview, ts: g.timeScale, fz: g.spotFreezeUntil, now: g.frameNow, started: g.started, flags: g.flags, t: s.t, screen: g.screen, tip: g.tip && g.tip.key, menu: !!g.menu, pos: s.runner.pos, q: s.runner.queue.length, path: s.runner.path.length, travel: !!s.travel, speed: g.speed, paused: g.paused() }; }))); throw new Error('timeout ' + f); } await p.waitForTimeout(5); } };
  const snap = async (path) => { await G(() => { window.__hold = true; }); await p.waitForTimeout(60); await p.screenshot({ path }); await G(() => { window.__hold = false; }); };
  await p.goto(srv.url);
  await p.waitForFunction(() => window.__game, null, { timeout: 30000 });
  await wait(1500);
  await G(() => window.__game.introDone()); await wait(800);
  await G(() => window.__game.skipLineup()); await wait(800);
  await G(() => window.__game.breakoutSkip());
  await until(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; }, 30000);
  await wait(1500);
  await G(() => window.__game.skipTips());
  const quiet = () => G(() => { const g = window.__game, s = g.s; s.hunters = []; s.ping.next = 1e9; s.leads = []; g.tip = null; g.menu = null; if (s.rpg) s.rpg.picks = 0; g.lvl = null; g.jOpen = false; g.emit(); });
  /** Set off: G walks out through a road sign, S boards the metro, V hides in a van. */
  const board = (c) => G((c) => {
    const g = window.__game, s = g.s, gr = window.__city[s.d].grid;
    if (c === 'G') {
      const rows = gr.rows, Wd = rows[0].length, Hd = rows.length;
      const open = (q) => { const side = q.y === 0 ? 'N' : q.y === Hd - 1 ? 'S' : q.x === 0 ? 'W' : q.x === Wd - 1 ? 'E' : null; const to = side && window.__city[s.d].gates[side]; return to !== undefined && to !== null && side; };
      const cell = gr.cells('G').find(open);
      if (!cell) return 'no gate';
      // Step into the pocket under the road sign: deep enough and you head out (as when you walk there yourself).
      s.runner.pos = { x: cell.x * 8 + 4, y: cell.y * 8 + 4 }; s.runner.path = []; s.runner.queue = []; s.runner.current = null; s.runner.sleep = null; s.runner.hiding = false; s.runner.idle = null; s.escort = null;
      return 'ok';
    }
    const cells = gr.cells(c);
    if (!cells.length) return 'none here';
    const cell = cells[0], at = { x: cell.x * 8 + 4, y: cell.y * 8 + 4 };
    s.runner.pos = gr.nearestWalkable(at); s.runner.path = []; s.runner.queue = [];
    if (!g.spotMenu(at, false)) return 'no menu';
    const m = g.curMenu(), it = m && m.items.find((i) => !i.locked);
    if (!it) return 'no item';
    g.pickItem(it);
    // The metro opens the map to pick a line (QA round 7): take the first lit district.
    if (g.trip) g.pickTrip([...g.trip.dests.keys()][0]);
    return 'ok';
  }, c);
  const has = (c) => G((c) => window.__city[window.__game.s.d].grid.cells(c).length > 0, c);
  const reach = async (c) => {
    for (let i = 0; i < 6 && !(await has(c)); i++) {
      await quiet(); await board('G');
      await until(() => window.__game.arriveFx, 20000);
      await until(() => !window.__game.arriveFx, 5000);
      await until(() => !window.__game.s.onboard, 20000);
    }
  };
  await reach('S');
  await quiet();
  console.log('station', await G(() => {
    const g = window.__game, s = g.s, gr = window.__city[s.d].grid;
    s.t = Math.floor(s.t / 1440) * 1440 + 12 * 60;
    const cell = gr.cells('S')[0];
    if (!cell) return 'none here';
    const at = { x: cell.x * 8 + 4, y: cell.y * 8 + 4 };
    s.runner.pos = gr.nearestWalkable(at); s.runner.path = []; s.runner.queue = [];
    return g.spotMenu(at, false) ? 'ok' : 'no menu';
  }));
  await wait(800); await snap(`${out}/1-station-menu.png`);
  await G(() => { const g = window.__game, m = g.curMenu(); const it = m && m.items.find((i) => /metro/i.test(i.label)); if (it) g.pickItem(it); });
  await wait(900); await snap(`${out}/2-map-pick.png`);
  const lit = await G(() => { const g = window.__game; return g.trip ? [...g.trip.dests.keys()] : []; });
  console.log('lit', lit);
  console.log('picked', await G((id) => window.__game.pickTrip(id), lit[0]));
  await wait(2500); await snap(`${out}/3-set-off.png`);
  console.log('errors', errs.length ? errs : 'none');
  await b.close(); srv.close();
})();
