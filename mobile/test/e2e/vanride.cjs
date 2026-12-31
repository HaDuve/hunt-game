// The van ride (decision 359): the van at its bay, you sneak in at the back, it drives off, the same van pulls up in the next district,
// the driver gets out and walks off, and a second later you slip out. Prints which van it is at every step.
// node vanride.cjs <webDir> <outDir> [desktop|phone] [de] ; EVERY=<ms> also saves a frame every so often ; HOUR=22 for night ; TO=bay|street: where it goes ; QUICK=1: as with hunters after you
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, mode = 'desktop', lang] = process.argv.slice(2);
const [W, H] = { desktop: [1280, 800], phone: [390, 844] }[mode], phone = mode === 'phone', every = +(process.env.EVERY ?? 0), hour = +(process.env.HOUR ?? 13);
require('fs').mkdirSync(out, { recursive: true });
(async () => {
  const srv = await serve(dir);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: +(process.env.DPR ?? 1), hasTouch: phone, isMobile: phone, locale: lang === 'de' ? 'de-DE' : 'en-US' });
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  const G = (f, a) => p.evaluate(f, a);
  // Virtual frame time, as in followed.cjs: a shot lands where the script says however slow the drawing is.
  await p.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window), real = performance.now.bind(performance);
    let last = -1, was = real(); window.__vt = 0; window.__fine = 0; window.__hold = false;
    performance.now = () => window.__vt;
    const on = (t) => { if (t !== last) { last = t; const n = real(); if (!window.__hold) window.__vt += window.__fine || n - was; was = n; } };
    window.requestAnimationFrame = (cb) => raf((t) => { on(t); cb(window.__vt); });
    const own = (t) => { on(t); raf(own); }; raf(own);
  });
  const vt = () => G(() => window.__vt);
  const wait = async (ms) => { const end = (await vt()) + ms; while ((await vt()) < end) await p.waitForTimeout(8); };
  const pre = `${out}/${mode}${lang ? `-${lang}` : ''}`;
  const snap = async (n) => { await G(() => { window.__hold = true; }); await p.waitForTimeout(80); await p.screenshot({ path: `${pre}-${n}.png` }); await G(() => { window.__hold = false; }); };
  const until = async (f, name, max = 30000) => { const end = (await vt()) + max; while (!(await G(f))) { if ((await vt()) > end) { await snap(`fail-${name}`); throw new Error(`timeout ${name} ${JSON.stringify(await G(() => { const s = window.__game.s; return { ob: s.onboard, tr: s.travel, res: s.result, screen: window.__game.screen }; }))}`); } await p.waitForTimeout(6); } };
  /** The van you are in, or the one nearest to you: its id, paint and place. */
  const van = (n) => G((n) => { const s = window.__game.s, r = s.runner.pos, v = (s.traffic?.cars ?? []).filter((c) => c.kind === 'van').sort((a, b) => (b.id === s.onboard?.car) - (a.id === s.onboard?.car) || Math.hypot(a.pos.x - r.x, a.pos.y - r.y) - Math.hypot(b.pos.x - r.x, b.pos.y - r.y))[0]; return `${n}: ${v ? `van ${v.id} paint ${v.paint} at ${v.pos.x.toFixed(1)},${v.pos.y.toFixed(1)}` : 'no van'} phase ${s.onboard?.phase} t ${s.t.toFixed(1)}`; }, n).then((x) => console.log(x));
  /** Frames every `every` ms until `f` holds. */
  const film = async (name, f, max = 12000) => { await fine(1000 / 30); const end = (await vt()) + max; let i = 0; while (!(await G(f)) && (await vt()) < end) { await snap(`${name}-${String(i++).padStart(2, '0')}`); await wait(every || 250); } await snap(`${name}-${String(i).padStart(2, '0')}`); await fine(0); };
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
  const fine = (on) => G((on) => { window.__fine = on; }, on);
  const at = await G((hour) => {
    const g = window.__game, s = g.s, C = window.__city;
    g.skipTips(); g.tip = null; g.tipsOff = true; g.dayPending = null; g.closeControls();
    setInterval(() => { s.hunters.forEach((h) => { h.blindUntil = 1e12; }); s.ping.next = 1e9; s.rivals = []; s.leads = []; if (s.rpg) s.rpg.picks = 0; g.lvl = null; g.tip = null; }, 30);
    if (!C[s.d].grid.cells('V').length) s.d = C.findIndex((c) => c.grid.cells('V').length);
    s.npcs = s.people[s.d]; s.traffic = null; s.t = Math.floor(s.t / 1440) * 1440 + hour * 60;
    const gr = C[s.d].grid, c = gr.cells('V')[0], at = { x: c.x * 8 + 4, y: c.y * 8 + 4 }, r = s.runner;
    r.pos = gr.nearestWalkable({ x: at.x + 6, y: at.y + 4 }); Object.assign(r, { path: [], queue: [], current: null, sleep: null, hiding: false, idle: null, needs: { hunger: 100, thirst: 100, energy: 100 } });
    g.emit(); return at;
  }, hour);
  try {
    await wait(1500); await van('parked'); await snap('0-parked');
    console.log('take', await G((p) => window.__game.take({ kind: 'spot', spot: 'van', p }), at));
    await until(() => window.__game.s.onboard, 'in');
    // To a district with a van bay, or one where it stops at any curb.
    if (process.env.TO) await G((bay) => { const s = window.__game.s; s.onboard.to = window.__city.findIndex((c) => c.id !== s.d && c.hasVans === bay); }, process.env.TO === 'bay');
    const rush = () => (process.env.QUICK ? G(() => { const s = window.__game.s, o = s.onboard, v = s.traffic.cars.find((c) => c.id === o.car); o.quick = true; o.since = s.t; if (v.crew) v.crew.at = s.t - (o.phase === 'in' ? 5 : 0); }) : null);
    await rush(); await van('getting in'); await film('1-in', () => window.__game.s.onboard?.phase !== 'in');
    await van('pulls out'); await wait(450); await snap('2-drive-0'); await wait(500); await snap('2-drive-1');
    await fine(100); await until(() => window.__game.s.travel, 'road'); await fine(0); await until(() => !window.__game.s.travel && !window.__game.arriveFx, 'there');
    await van('next district'); await wait(300); await snap('3-arrives-0'); await fine(100);
    await until(() => { const s = window.__game.s; return s.onboard?.phase === 'out' || !s.onboard; }, 'stops', 60000);
    await rush(); await van('stops'); await film('4-out', () => !window.__game.s.onboard);
    await van('free'); await wait(700); await snap('5-after-0'); await wait(900); await snap('5-after-1');
  } catch (e) { errs.push(e.message); }
  console.log('errors', JSON.stringify([...new Set(errs)]));
  await b.close(); srv.close(); process.exit(errs.length ? 1 : 0);
})();
