// A chase that goes on in the next district (follow.ts), on screen: their car behind your van and out of it, a hunter with a flashlight on
// your train, the group that comes up the metro stairs a train later, and the ones who come after you on foot.
// node followed.cjs <webDir> <outDir> <desktop|phone> [de] ; ONLY=van|train|stairs|foot
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, mode = 'desktop', lang] = process.argv.slice(2);
const [W, H] = { desktop: [1280, 800], phone: [390, 844] }[mode], phone = mode === 'phone', only = process.env.ONLY;
(async () => {
  const srv = await serve(dir);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: +(process.env.DPR ?? 2), hasTouch: phone, isMobile: phone, locale: lang === 'de' ? 'de-DE' : 'en-US' });
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  const G = (f, a) => p.evaluate(f, a);
  // Virtual frame time, as in rides.cjs: a shot lands where the script says however slow the drawing is.
  await p.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window);
    const real = performance.now.bind(performance); let last = -1, was = real(); window.__vt = 0; // Real time until the run has started: the screens before it draw slowly.
    window.__fine = false; window.__hold = false;
    performance.now = () => window.__vt;
    const on = (t) => { if (t !== last) { last = t; const n = real(); if (!window.__hold) window.__vt += window.__fine ? 1000 / 30 : n - was; was = n; } };
    window.requestAnimationFrame = (cb) => raf((t) => { on(t); cb(window.__vt); });
    // Also while the game itself asks for no frame.
    const own = (t) => { on(t); raf(own); }; raf(own);
  });
  const vt = () => G(() => window.__vt);
  const wait = async (ms) => { const end = (await vt()) + ms; while ((await vt()) < end) await p.waitForTimeout(10); };
  const snap = async (n) => { await step(n); await G(() => { window.__hold = true; }); await p.waitForTimeout(80); await p.screenshot({ path: `${out}/${mode}${lang ? `-${lang}` : ''}-${n}.png` }); await G(() => { window.__hold = false; }); };
  const step = async (n) => { if (process.env.LOG) console.log(n, Math.round(await vt())); };
  const until = async (f, name, max = 30000) => { const end = (await vt()) + max; while (!(await G(f))) { if ((await vt()) > end) { await snap(`fail-${name}`); throw new Error(`timeout ${name} ${JSON.stringify(await G(() => { const s = window.__game.s; return { follow: s.follow, ob: s.onboard, tr: s.travel, res: s.result, screen: window.__game.screen }; }))}`); } await p.waitForTimeout(8); } };
  const start = async () => {
    await p.goto(srv.url);
    await p.waitForFunction(() => window.__game, null, { timeout: 30000 });
    await step('loaded'); await wait(1200); await G(() => { const g = window.__game; g.enter(); g.introDone(); }); await wait(600); await step('intro done');
    await G(() => window.__game.deploy()); await wait(1500);
    // Through the lineup and the breakout, whichever is up by now.
    await until(() => {
      const g = window.__game, up = g.breakout || g.screen === 'breakout';
      if (g.controlsOpen) g.closeControls(); if (g.screen === 'deploy') g.skipLineup(); else if (up) g.breakoutSkip();
      return g.screen === 'none' && !up && g.started;
    }, 'start', 60000);
    await step('started'); await wait(1000); await G(() => { window.__fine = true; });
    await G(() => {
      const g = window.__game, s = g.s;
      g.skipTips(); g.tip = null; g.tipsOff = true; g.dayPending = null; g.closeControls();
      // Nothing that gets in the way of the scene: no pings, no other hackers.
      setInterval(() => { s.ping.next = 1e9; s.rivals = []; s.leads = []; if (s.rpg) s.rpg.picks = 0; g.lvl = null; g.tip = null; }, 30);
    });
  };
  /** At the spot, `n` hunters `gap` tiles behind, chasing. */
  const setup = (cell, n, gap) => G(([cell, n, gap]) => {
    const g = window.__game, s = g.s, C = window.__city;
    if (cell !== 'G' && !C[s.d].grid.cells(cell).length) { s.d = C.findIndex((c) => c.grid.cells(cell).length && c.grid.cells('S').length); }
    s.npcs = s.people[s.d]; s.t = Math.floor(s.t / 1440) * 1440 + 17 * 60 + 30;
    const gr = C[s.d].grid, W = gr.rows[0].length, HH = gr.rows.length;
    const gate = (q) => { const k = q.y === 0 ? 'N' : q.y === HH - 1 ? 'S' : q.x === 0 ? 'W' : q.x === W - 1 ? 'E' : null; const to = k && C[s.d].gates[k]; return typeof to === 'number'; };
    const c = cell === 'G' ? gr.cells('G').find(gate) : gr.cells(cell)[0], at = { x: c.x * 8 + 4, y: c.y * 8 + 4 }, r = s.runner;
    r.pos = gr.nearestWalkable(at); Object.assign(r, { path: [], queue: [], current: null, sleep: null, hiding: false, idle: null, needs: { hunger: 100, thirst: 100, energy: 100 } });
    const D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), reach = gr.FLOOR.filter((q) => { const d = D(q, r.pos); return d > gap && d < gap + 3 && gr.path(q, r.pos).length < gap * 2 + 4; });
    if (s.corp) { s.corp.brief = undefined; s.corp.breakAt = 1e12; }
    s.hunters.filter((h) => !h.op).forEach((h, i) => {
      h.base = undefined; h.road = undefined;
      if (i < n) Object.assign(h, { district: s.d, post: s.d, mode: 'chase', pos: { ...reach[(i * 5) % reach.length] }, path: [], z: 0, suspicion: 100, chaseStart: s.t, chaseUntil: s.t + 90, giveUpAt: s.t + 60, blindUntil: 0, target: { ...r.pos } });
      else Object.assign(h, { district: (s.d + 3) % C.length, post: (s.d + 3) % C.length, mode: 'patrol', path: [] });
    });
    s.chase = { since: s.t, near: 10, why: [] };
    g.emit();
    return { d: s.d, reach: reach.length, at };
  }, [cell, n, gap]);
  const take = (spot, at) => G(([spot, p]) => window.__game.take({ kind: 'spot', spot, p }), [spot, at]);
  const chase = () => G(() => { const s = window.__game.s; return { follow: s.follow && { mode: s.follow.mode, train: s.follow.train, by: s.follow.by.length, car: !!s.follow.car, d: s.follow.d }, chase: !!s.chase, res: s.result?.text, log: s.log.slice(-2).map((l) => l.text), live: s.hunters.filter((h) => h.district === s.d && h.mode === 'chase').length, bars: window.__game.flags.cinebars }; });
  const free = () => G(() => { const s = window.__game.s; s.result = null; });
  /** Every throw of the run's dice comes up between `lo` and `hi`, until `unpin`. */
  const pin = (lo, hi) => G(([lo, hi]) => {
    // rand() (simCore.ts) reads its state back after a step: a state that never moves throws the same number every time.
    const s = window.__game.s, thrown = (v) => { let t = Math.imul(v ^ (v >>> 15), v | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    let i = 1; while (thrown(i) < lo || thrown(i) >= hi) i++;
    let v = i; window.__pinned = true;
    Object.defineProperty(s, 'rng', { configurable: true, enumerable: true, get: () => v, set: (n) => { v = window.__pinned ? i : n; } });
  }, [lo, hi]);
  const unpin = () => G(() => { window.__pinned = false; });

  const runs = {
    async van() {
      const at = (await setup('V', 3, 13)).at;
      await pin(0, 0.2); console.log('van', await take('van', at));
      await until(() => window.__game.s.onboard?.phase === 'in', 'in'); await wait(200); await snap('van-1-in');
      await until(() => window.__game.s.follow || !window.__game.s.chase, 'pull'); await unpin(); console.log(JSON.stringify(await chase()));
      await wait(250); await snap('van-2-they-run-to-the-car');
      await wait(700); await snap('van-3-after-the-van'); await wait(700); await snap('van-4-after-the-van');
      await until(() => window.__game.s.travel, 'road'); await until(() => !window.__game.s.travel && !window.__game.arriveFx, 'there');
      for (let i = 0; i < 3; i++) { await wait(700); await snap(`van-5-in-town-${i}`); }
      await until(() => window.__game.s.follow?.car?.parked !== undefined || !window.__game.s.follow, 'parked'); await snap('van-6-parked');
      console.log(JSON.stringify(await chase()));
      await until(() => !window.__game.s.onboard, 'out'); await wait(500); await snap('van-7-out'); console.log(JSON.stringify(await chase()));
      await until(() => !window.__game.s.follow || window.__game.s.result, 'all out'); await wait(300); await snap('van-8-all-out'); console.log(JSON.stringify(await chase()));
    },
    async train() {
      const at = (await setup('S', 2, 11)).at;
      await pin(0, 0.05); await take('subway', at);
      await until(() => window.__game.s.travel, 'ride'); await unpin(); console.log(JSON.stringify(await chase()));
      await until(() => !window.__game.departFx, 'fx'); await snap('train-1-on-board');
      await wait(900); await snap('train-2-first-leg');
      await pin(0.99, 1);
      await until(() => window.__game.s.travel?.loop?.passed === 1, 'stop 1'); await wait(500); await snap('train-3-second-leg'); await wait(900); await snap('train-4-second-leg');
      await unpin(); await pin(0, 0.01);
      await until(() => window.__game.s.travel?.loop?.caught, 'caught'); await unpin(); await wait(1200); await snap('train-5-caught');
      await until(() => window.__game.s.result, 'end'); await wait(300); await snap('train-6-end'); await wait(1600); await snap('train-7-end'); console.log(JSON.stringify(await chase()));
      await wait(4000); await snap('train-8-end');
    },
    async stairs() {
      const at = (await setup('S', 4, 14)).at;
      await pin(0.68, 0.72); await take('subway', at);
      await until(() => window.__game.s.travel, 'ride'); await unpin(); console.log(JSON.stringify(await chase()));
      await until(() => !window.__game.departFx, 'fx'); await snap('stairs-1-left-behind'); await wait(350); await snap('stairs-2-left-behind'); await wait(500); await snap('stairs-2b-left-behind');
      await G(() => window.__game.act());
      await until(() => !window.__game.s.travel && !window.__game.arriveFx, 'up'); await wait(300); await snap('stairs-3-out');
      await until(() => window.__game.s.hunters.some((h) => h.rise), 'rise'); await wait(250); await snap('stairs-4-coming-up'); await wait(400); await snap('stairs-5-coming-up'); await wait(500); await snap('stairs-6-look-round');
      await wait(1200); await snap('stairs-7-on'); console.log(JSON.stringify(await chase()));
    },
    async foot() {
      await setup('G', 2, 14);
      await until(() => window.__game.s.travel, 'road'); await until(() => !window.__game.s.travel && !window.__game.arriveFx, 'there'); await wait(400); await snap('foot-1-countdown'); console.log(JSON.stringify(await chase()));
      await until(() => !window.__game.s.follow || window.__game.s.result, 'in', 60000); await wait(200); await snap('foot-2-in'); console.log(JSON.stringify(await chase()));
    },
  };
  for (const [k, f] of Object.entries(runs)) if (!only || only === k) { await start(); await free(); try { await f(); } catch (e) { errs.push(e.message); console.log('FAIL', k, e.message); } }
  console.log('errors', JSON.stringify(errs));
  await b.close(); srv.close?.(); process.exit(errs.length ? 1 : 0);
})();
