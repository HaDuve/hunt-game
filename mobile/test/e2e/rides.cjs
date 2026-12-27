// Rides on screen (owner QA, Dec 2026): hide in a van and it drives you out along the streets, one drives you in at the
// other end and you get out; the metro: down the stairs and up them. Saves frames of each.
// node rides.cjs <webDir> <outDir> [w] [h] [scale]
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
  const until = async (f, max = 20000) => { const end = (await vt()) + max; while (!(await G(f))) { if ((await vt()) > end) { await p.screenshot({ path: `${out}/fail.png` }); console.log('state', JSON.stringify(await G(() => { const g = window.__game, s = g.s; return { cine: !!g.cine, ov: !!g.overview, ts: g.timeScale, fz: g.spotFreezeUntil, now: g.frameNow, started: g.started, flags: g.flags, t: s.t, screen: g.screen, tip: g.tip && g.tip.key, pos: s.runner.pos, q: s.runner.queue.length, path: s.runner.path.length, travel: !!s.travel, speed: g.speed, paused: g.paused() }; }))); throw new Error('timeout ' + f); } await p.waitForTimeout(5); } };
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
  const quiet = () => G(() => { const g = window.__game, s = g.s; s.hunters = []; s.ping.next = 1e9; s.leads = []; g.tip = null; if (s.rpg) s.rpg.picks = 0; g.lvl = null; g.jOpen = false; g.emit(); });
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
    if (!g.take({ kind: 'spot', spot: { S: 'subway', V: 'van' }[c], p: at })) return 'no step';
    // The metro runs in a circle: off again at the first station.
    if (c === 'S') { const off = setInterval(() => { if (g.s.travel?.loop) { g.act(); clearInterval(off); } }, 50); }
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
  const phase = () => G(() => { const o = window.__game.s.onboard; return o ? `${o.mode}:${o.phase}:${o.to === null ? 'in' : 'out'}` : window.__game.s.travel ? 'travel' : 'free'; });
  const midday = () => G(() => { const s = window.__game.s; s.t = Math.floor(s.t / 1440) * 1440 + 12 * 60; });
  // The van.
  await midday();
  if (process.env.ONLY !== 'metro') {
  await quiet(); await wait(600);
  await reach('V');
  await quiet(); await wait(2500);
  console.log('van board', await board('V'));
  await until(() => window.__game.s.onboard && window.__game.s.onboard.phase === 'in', 15000);
  await wait(250); await snap(`${out}/van-1-getting-in.png`); console.log(await phase());
  await until(() => window.__game.s.onboard && window.__game.s.onboard.phase === 'drive', 5000);
  await wait(500); await snap(`${out}/van-2-pulls-out.png`); console.log(await phase());
  await wait(900); await snap(`${out}/van-3-driving.png`); console.log(await phase());
  await until(() => { const g = window.__game, s = g.s, o = s.onboard; if (!o) return true; const v = s.traffic && s.traffic.cars.find((c) => c.id === o.car); const gr = window.__city[s.d].grid; return v && gr.rows[Math.floor(v.pos.y / 8)][Math.floor(v.pos.x / 8)] === 'G'; }, 20000);
  await wait(150); await snap(`${out}/van-4-down-the-road-out.png`); console.log(await phase());
  await until(() => window.__game.arriveFx, 20000);
  await until(() => !window.__game.arriveFx, 5000);
  await wait(300); await snap(`${out}/van-5-driving-in.png`); console.log(await phase());
  await until(() => !window.__game.s.onboard || window.__game.s.onboard.phase === 'out', 20000);
  await wait(200); await snap(`${out}/van-6-getting-out.png`); console.log(await phase());
  await until(() => !window.__game.s.onboard, 5000);
  }
  // The metro.
  await quiet(); await wait(600);
  await reach('S');
  await quiet(); await wait(1500);
  console.log('metro board', await board('S'));
  await until(() => window.__game.s.onboard && window.__game.s.onboard.phase === 'in', 15000);
  await wait(280); await snap(`${out}/metro-1-down-the-stairs.png`); console.log(await phase());
  await until(() => { const c = document.querySelector('[role=img][aria-label] > canvas'); return c && getComputedStyle(c.parentElement).opacity === '1'; }, 8000);
  await snap(`${out}/metro-1b-in-the-carriage.png`); console.log(await phase());
  await until(() => window.__game.arriveFx, 20000);
  await until(() => !window.__game.arriveFx || !window.__game.s.onboard, 5000);
  await snap(`${out}/metro-2-up-the-stairs.png`); console.log(await phase());
  console.log('errors', JSON.stringify(errs.slice(0, 10)));
  await b.close(); srv.close();
})();
