// The hunters' HQ (decision 338), one shot each: from the street by day and by night, the car in its parking spot (and the spot without it), the hall, the operator's room,
// the cells with somebody in them, the canteen, the empty shelf, the block from behind, and the city map. Prints page errors.
// ONLY=street,hall plays some of them. node hq.cjs <webDir> <outDir> [lang=en|de] [w=390] [h=844] [seed=7]
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, lang = 'en', W = 390, H = 844, SEED = 7] = process.argv.slice(2), ONLY = (process.env.ONLY ?? '').split(',').filter(Boolean);
(async () => {
  const srv = await serve(dir), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), phone = +W < 600 || +H < 500;
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: phone ? 2 : +(process.env.DSF ?? 1), hasTouch: phone, isMobile: phone });
  await ctx.addInitScript((a) => { try { localStorage.setItem('survive.settings', JSON.stringify({ ...(a.phone ? { controls: 'thumbs' } : {}), lang: a.lang })); } catch { /* private mode */ } }, { lang, phone });
  const p = await ctx.newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms), tag = `${lang}-${W}`;
  await p.goto(srv.url); await p.waitForFunction(() => window.__game, null, { timeout: 30000 }); await wait(800);
  await G((q) => { const g = window.__game; g.runSeed = q; g.loadRun(q, g.setup); g.introDone(); }, +SEED); await wait(400); await G(() => window.__game.skipLineup()); await wait(400); await G(() => window.__game.breakoutSkip());
  for (let i = 0; i < 60 && !(await G(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; })); i++) await wait(200);
  await G(() => { const g = window.__game; g.skipTips(); g.closeControls(); g.tipsOff = true; });
  /** You at (x, y) tiles from the HQ's corner, at `hour`. Nobody is after you. */
  const at = (x, y, hour, more) => G((a) => {
    const g = window.__game, s = g.s, r = s.runner, c = window.__city, hq = c[s.corp.d].hq, gr = c[s.corp.d].grid;
    if (s.d !== s.corp.d) { s.d = s.corp.d; s.npcs = s.people[s.d]; }
    s.t = Math.floor(s.t / 1440) * 1440 + a.hour * 60; s.ping.next = 1e9; s.leads = []; s.wanted = 0; s.corp.brief = undefined; s.corp.breakAt = 1e9; s.corp.round = 1e9; s.corp.room = undefined;
    Object.assign(r, { look: 'worker', current: null, queue: [], path: [], idle: null, sleep: null, hiding: false }); r.pos = gr.nearestWalkable({ x: hq.x * 8 + a.x, y: hq.y * 8 + a.y });
    for (const h of s.hunters) if (!h.op) { h.base = undefined; h.road = undefined; h.holds = undefined; h.mode = 'patrol'; h.suspicion = 0; h.district = (s.d + 1) % 3; h.needs = { hunger: 90, energy: 90 }; }
    Object.assign(s.corp.car, { leg: 'idle', until: Infinity, d: s.corp.d, job: null, aboard: [], at: { pos: { x: hq.x * 8 + 19.5, y: hq.y * 8 + 19.5 }, dir: Math.PI / 2, cell: { x: hq.x + 2, y: hq.y + 3 } } }); if (s.traffic) s.traffic.cars = s.traffic.cars.filter((v) => v.kind !== 'corp'); s.corp.jobs = []; s.corp.cells = [];
    if (a.more === 'cells') s.corp.cells = s.rivals.slice(0, 3).map((x) => { x.body = null; x.d = s.d; return x.id; });
    if (a.more === 'rest') s.hunters.filter((h) => !h.op).slice(0, 3).forEach((h, i) => { h.district = s.d; h.base = { why: 'rest', until: 1e9 }; h.pos = { x: hq.x * 8 + [3, 3, 5][i], y: hq.y * 8 + 16 + [2, 4, 5][i] }; h.path = []; });
    if (a.more === 'gone') s.corp.tapes = s.t;
    if (a.more === 'out') { Object.assign(s.corp.car, { leg: 'road', until: Infinity, d: (s.d + 1) % 3 }); if (s.traffic) s.traffic.cars = s.traffic.cars.filter((v) => v.kind !== 'corp'); }
    window.__calm ??= setInterval(() => { r.needs = { hunger: 90, thirst: 90, energy: 90 }; s.wanted = 0; s.draft = null; if (s.rpg) { s.rpg.picks = 0; s.rpg.offer = null; } s.speed = { day: Math.floor(s.t / 1440) + 1, calls: 99, ready: 1e9, plan: null, hunt: null, judged: {} }; s.ping.speed = undefined; s.ping.last = null; s.ping.trail = []; s.ping.skipped = s.t; s.ping.warned = false; s.ping.next = 1e9; g.dayPending = null; g.cues.dayCard = null; for (const h of s.hunters) if (h.op) { h.suspicion = 0; h.blindUntil = 1e9; } }, 50);
    g.look(); g.setSpeed(1);
  }, { x, y, hour, more });
  const SHOTS = { street: [7, 29, 13], night: [30, 30, 22], car: [28, 28, 22], bay: [28, 28, 13, 'out'], hall: [12, 12, 22], desk: [4, 5, 22], cells: [20, 5, 22, 'cells'], canteen: [10, 20, 22, 'rest'], archive: [12, 4, 22], empty: [12, 4, 22, 'gone'], behind: [-3, 10, 13] };
  for (const [n, a] of Object.entries(SHOTS)) {
    if (ONLY.length && !ONLY.includes(n)) continue;
    await at(...a); await wait(n === 'street' ? 4600 : 2600); await p.screenshot({ path: `${out}/${tag}-${n}.png` });
    console.log(tag, n, JSON.stringify(await G(() => { const g = window.__game, s = g.s; return { d: s.d, pos: s.runner.pos, result: s.result, car: s.traffic?.cars.find((v) => v.kind === 'corp')?.pos }; })));
  }
  // The city map while a hunter brings somebody in, and somebody sits there already.
  if (!ONLY.length || ONLY.includes('map')) {
    await at(-50, 80, 13); await G(() => { const g = window.__game, s = g.s, h = s.hunters.find((q) => !q.op), [a, b] = s.rivals; h.holds = a.id; h.district = -1; h.road = { from: (s.d + 1) % 3, to: s.corp.d, at: Infinity, why: 'fetch', car: true }; b.body = null; b.d = s.d; s.corp.cells = [b.id]; g.toggleMap(); });
    await wait(1500); await p.screenshot({ path: `${out}/${tag}-map.png` }); console.log(tag, 'map');
  }
  if (errs.length) console.log('ERRORS', errs.slice(0, 5).join('\n'));
  await b.close(); srv.close();
})();
