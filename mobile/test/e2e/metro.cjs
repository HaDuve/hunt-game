// The metro ride: the closed ring, the next stops over the pill, and "Getting off". Poses a run in a big city, rides,
// says how long a stop lasts, and saves the first leg, the leg that closes the ring, and Get off pressed on it.
// node metro.cjs <webDir> <outDir> [w=390] [h=844] [lang=en|de] [districts=8] [dpr=2]
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, W = 390, H = 844, lang = 'en', N = 8, dpr = 2] = process.argv.slice(2);
(async () => {
  const phone = +W < 900, srv = await serve(dir), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: +dpr, hasTouch: phone, isMobile: phone });
  await ctx.addInitScript((l) => { try { localStorage.setItem('survive.settings', JSON.stringify({ controls: 'tap', lang: l })); } catch { /* private mode */ } }, lang);
  // Virtual frame time (as in rides.cjs): every display frame moves the game a fixed step however slowly it draws, and the clock
  // holds while a picture is taken.
  await ctx.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window);
    let last = -1; window.__vt = 0; window.__hold = false; window.__step = 50; // coarse until the ride
    performance.now = () => window.__vt;
    window.requestAnimationFrame = (cb) => raf((t) => { if (t !== last) { last = t; if (!window.__hold) window.__vt += window.__step; } cb(window.__vt); });
  });
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message));
  const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms), hold = (on) => G((x) => { window.__hold = x; }, on);
  const shot = async (n) => { await hold(true); await wait(150); await p.screenshot({ path: `${out}/metro-${W}x${H}-${lang}-${N}-${n}.png` }); await hold(false); };
  await p.goto(srv.url); await p.waitForFunction(() => window.__game, null, { timeout: 30000 }); await wait(500);
  await G(() => { const g = window.__game; g.enter(); g.introDone(); });
  // Deal runs until one has the wanted number of districts and stations in most of them.
  console.log('districts, stations', JSON.stringify(await G((n) => {
    const g = window.__game;
    g.meta.runs = 12; g.meta.perks = ['bottle'];
    g.meta.unlocked = ['oldtown', 'downtown', 'harbor', 'riverside', 'market', 'campus', 'station', 'yards', 'suburbs'];
    for (let i = 0; i < 200; i++) {
      g.nextRun(); const c = window.__city, k = c.filter((d) => d.hasSubway).length;
      if ((n > 3 ? c.length >= Math.min(n, 6) && k >= Math.min(n - 3, 5) : k === n) && c[g.setup.start].hasSubway) { g.screen = 'brief'; g.deploy(); return [c.length, k]; }
    }
    return 'none found';
  }, +N)));
  await wait(400); await G(() => window.__game.skipLineup()); await wait(300); await G(() => window.__game.breakoutSkip());
  for (let i = 0; i < 80 && !(await G(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; })); i++) await wait(250);
  await G(() => { const g = window.__game, s = g.s, gr = window.__city[s.d].grid, st = gr.spots('S')[0];
    g.skipTips(); g.closeControls(); g.tipsOff = true; g.tip = null; s.hunters = []; s.npcs = []; s.ping.next = 1e9; s.ticket = true;
    s.leads = []; if (s.rpg) s.rpg.picks = 0;
    s.runner.pos = gr.nearestWalkable(st); s.runner.path = []; s.runner.queue = []; g.take({ kind: 'spot', spot: 'subway', p: st }); });
  await G(() => { window.__game.worldDue = () => false; }); // the street behind the sheet stands still: it draws slowly here
  const on = (f, a, ms = 60000) => p.waitForFunction(f, a, { timeout: ms, polling: 30 }).catch(async (e) => { await shot('stuck'); console.log('stuck', JSON.stringify(await G(() => { const g = window.__game, s = g.s; return { screen: g.screen, started: g.started, held: g.onHold(), departFx: !!g.departFx, over: !!g.overview, lvl: !!g.lvl, travel: !!s.travel, onboard: s.onboard?.phase, q: s.runner.queue, t: s.t, result: s.result, ts: g.timeScale, vt: window.__vt }; }))); throw e; });
  /** On the map, `k` of the way to the next stop. */
  const at = (k) => on((k) => { const g = window.__game, tr = g.s.travel; g.tip = null; return tr && !g.departFx && (g.s.t - tr.depart) / (tr.arrive - tr.depart) >= k; }, k);
  await at(0); await G(() => { window.__step = 1000 / 60; }); await at(0.45); await shot('riding');
  const order = await G(() => window.__game.s.travel.loop.order), names = await G(() => window.__city.map((c) => c.name));
  // How long is a stop? Then the leg that closes the ring.
  const turn = () => G(() => { const g = window.__game, from = g.s.travel.from; return new Promise((ok) => { const f = () => (g.s.travel.from !== from ? ok(window.__vt) : requestAnimationFrame(f)); f(); }); });
  const t0 = await turn(); console.log('a stop lasts', (((await turn()) - t0) / 1000).toFixed(1), 's');
  await G(() => { const s = window.__game.s, tr = s.travel, l = tr.loop, st = (d) => { const gr = window.__city[d].grid; return gr.nearestWalkable(gr.spots('S')[0]); };
    l.i = l.order.length - 1; l.passed = Math.max(1, l.i); tr.from = l.order[l.i - 1] ?? l.start; tr.to = l.order[l.i]; tr.at = st(tr.to); tr.depart = s.t; tr.arrive = s.t + 12; });
  await at(0.3); await shot('last-to-first');
  await G(() => { window.__hold = true; window.__game.act(); }); await hold(false); await wait(250); await shot('getting-off');
  console.log('line', order.map((d) => names[d]).join(' > '));
  await b.close(); srv.close();
})();
