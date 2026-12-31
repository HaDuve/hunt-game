// Every movement at a van's back doors and its cab door, close up (decision 361): getting in, then out again on the same spot.
// node vanclose.cjs <webDir> <outDir> [ms between frames = 100] ; BAY=<n> which bay (they face different ways) ; QUICK=1: hunters after you ; ONLY=in|out ; HOUR=22
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, gap = '100'] = process.argv.slice(2), hour = +(process.env.HOUR ?? 13), W = 760, H = 620, quick = !!process.env.QUICK, only = process.env.ONLY;
require('fs').mkdirSync(out, { recursive: true });
(async () => {
  const srv = await serve(dir);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: +(process.env.DPR ?? 1) });
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  const G = (f, a) => p.evaluate(f, a);
  // Virtual frame time, as in followed.cjs: a shot lands where the script says however slow the drawing is.
  await p.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window), real = performance.now.bind(performance);
    let last = -1, was = real(); window.__vt = 0; window.__until = Infinity;
    performance.now = () => window.__vt;
    const on = (t) => { if (t !== last) { last = t; const n = real(); if (window.__until === Infinity) window.__vt += n - was; else if (window.__vt < window.__until - 1) window.__vt = Math.min(window.__until, window.__vt + 1000 / 30); was = n; } };
    window.requestAnimationFrame = (cb) => raf((t) => { on(t); cb(window.__vt); });
    const own = (t) => { on(t); raf(own); }; raf(own);
  });
  const vt = () => G(() => window.__vt);
  const wait = async (ms) => { const end = (await vt()) + ms; while ((await vt()) < end) await p.waitForTimeout(8); };
  const step = async (ms) => { await G((ms) => { window.__until = (window.__until === Infinity ? window.__vt : window.__until) + ms; }, ms); while (await G(() => window.__vt < window.__until - 1)) await p.waitForTimeout(5); await G(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); };
  const snap = async (n) => { await p.waitForTimeout(30); await p.screenshot({ path: `${out}/${n}.png` }); };
  const until = async (f, name, max = 30000) => { const end = (await vt()) + max; while (!(await G(f))) { if ((await vt()) > end) { throw new Error(`timeout ${name} ${JSON.stringify(await G(() => { const s = window.__game.s; return { ob: s.onboard, tr: s.travel, res: s.result, screen: window.__game.screen }; }))}`); } await p.waitForTimeout(6); } };
  await p.goto(srv.url);
  await p.waitForFunction(() => window.__game, null, { timeout: 30000 });
  await wait(1200); await G(() => { const g = window.__game; g.enter(); g.introDone(); }); await wait(600);
  await G(() => window.__game.deploy()); await wait(1500);
  await until(() => {
    const g = window.__game, up = g.breakout || g.screen === 'breakout';
    if (g.controlsOpen) g.closeControls(); if (g.screen === 'deploy') g.skipLineup(); else if (up) g.breakoutSkip();
    return g.screen === 'none' && !up && g.started;
  }, 'start', 60000);
  // The same city every time, with two districts that have van bays.
  await G(() => { const g = window.__game; g.clk.seed = () => 4242; g.runSeed = 4242; g.setup = { run: 1, keys: ['oldtown', 'downtown', 'harbor', 'riverside'], mirror: false, start: 1, perks: [], nemesis: null, nemesisAt: 1, contacts: [] }; g.loadRun(4242, g.setup); g.started = true; g.screen = 'none'; g.emit(); });
  await wait(500); await G(() => { const g = window.__game; g.introDone(); g.skipLineup(); g.breakoutSkip(); }); await wait(500);
  const at = await G(([hour, bay]) => {
    const g = window.__game, s = g.s, C = window.__city;
    g.skipTips(); g.tip = null; g.tipsOff = true; g.dayPending = null; g.closeControls();
    setInterval(() => { s.hunters.forEach((h) => { h.blindUntil = 1e12; }); s.ping.next = 1e9; s.rivals = []; s.leads = []; if (s.rpg) s.rpg.picks = 0; g.lvl = null; g.tip = null; }, 30);
    { const all = C.flatMap((x) => x.grid.cells('V').map(() => x.id)); s.d = all[bay % all.length]; }
    s.npcs = s.people[s.d]; s.traffic = null; s.t = Math.floor(s.t / 1440) * 1440 + hour * 60;
    const gr = C[s.d].grid, all = window.__city.flatMap((x) => x.grid.cells('V').map((q) => [x.id, q])), c = all[bay % all.length][1], at = { x: c.x * 8 + 4, y: c.y * 8 + 4 }, r = s.runner;
    r.pos = gr.nearestWalkable({ x: at.x + 6, y: at.y + 4 }); Object.assign(r, { path: [], queue: [], current: null, sleep: null, hiding: false, idle: null, needs: { hunger: 100, thirst: 100, energy: 100 } });
    g.emit(); return at;
  }, [hour, +(process.env.BAY ?? 0)]);
  try {
    await G(() => { const g = window.__game; g.settings.zoom = 1; g.zoom = 1; g.emit(); });
    await wait(1800);
    await G((p) => window.__game.take({ kind: 'spot', spot: 'van', p }), at);
    await until(() => window.__game.s.onboard, 'in');
    const film = async (phase) => {
      await G(([phase, quick]) => {
        const s = window.__game.s, o = s.onboard, v = s.traffic.cars.find((c) => c.id === o.car);
        window.__van = v; s.traffic.cars = s.traffic.cars.filter((c) => c === v || !(c.route && c.route.length));
        if (phase === 'out') { o.phase = 'out'; o.to = null; }
        o.since = s.t; o.quick = quick || undefined; v.crew = { way: phase, at: s.t, ...(quick ? { quick: true } : {}) };
      }, [phase, quick]);
      let i = 0;
      while (i < 400 && await G((phase) => window.__game.s.onboard?.phase === phase, phase)) { await snap(`${phase}-${String(Math.round(i * +gap)).padStart(4, '0')}`); i++; await step(+gap); }
      if (phase === 'out') for (let k = 0; k < 4; k++) { await snap(`${phase}-${String(Math.round(i++ * +gap)).padStart(4, '0')}`); await step(+gap * 2); }
    };
    await G(() => { window.__until = window.__vt; });
    if (only !== 'out') await film('in');
    // Out again where it stands: the same van, before it has gone anywhere.
    if (only !== 'in') { if (only !== 'out') await G(() => { const s = window.__game.s, v = window.__van; v.route = []; v.stopUntil = Infinity; v.v = 0; v.bay = true; }); await film('out'); }
  } catch (e) { errs.push(e.message); }
  console.log('errors', JSON.stringify([...new Set(errs)]));
  await b.close(); srv.close(); process.exit(errs.length ? 1 : 0);
})();
