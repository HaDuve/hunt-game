// Ladder proof shots (ladder.ts climbAt, dollhouse/actors.ts): you or a hunter on a ladder, frame by frame on a clock stepped by
// hand, pasted into one strip per run. `half`: a dozen frames of two steps in the middle of the wall instead of the whole climb.
// node climb.cjs <webDir> <outDir> <tag> [climb|descend] [storeys] [whole|half] [you|hunter] [S|E] [day|night] [zoom]
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, tag, verb = 'climb', storeys = 3, part = 'whole', who = 'you', face = 'S', when = 'day', zoom = 2] = process.argv.slice(2);
const W = 900, H = 900, N = 14;
(async () => {
  const srv = await serve(dir), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: +(process.env.DPR ?? 1) });
  await ctx.addInitScript(() => {
    const now = performance.now.bind(performance), date = Date.now, raf = window.requestAnimationFrame.bind(window); let held = null, q = [], d0 = 0;
    performance.now = () => held ?? now(); Date.now = () => (held === null ? date() : d0 + held); window.requestAnimationFrame = (f) => (held === null ? raf((t) => (held === null ? f(t) : q.push(f))) : q.push(f));
    window.__hold = () => { held = now(); d0 = date() - held; };
    window.__step = (ms, n) => { for (let i = 0; i < n; i++) { held += ms; const l = q; q = []; for (const f of l) f(held); } };
  });
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message));
  const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms);
  await p.goto(srv.url); await p.waitForFunction(() => window.__game, null, { timeout: 30000 }); await wait(1000);
  await G(() => window.__game.introDone()); await wait(500); await G(() => window.__game.skipLineup()); await wait(500); await G(() => window.__game.breakoutSkip());
  for (let i = 0; i < 40 && !(await G(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; })); i++) await wait(300);
  const l = await G(([verb, storeys, who, face, when, zoom]) => {
    const g = window.__game, s = g.s, r = s.runner; let best = null;
    for (let i = 0; i < window.__city.length; i++) { const R = window.__roofs({ ...s, d: i }); for (const l of R.ladders) { const h = R.h[l.cell.y * R.CW + l.cell.x], k = Math.abs(h - storeys) + (l.face === face ? 0 : 0.6) + (i === s.d ? 0 : 0.1); if (!best || k < best.k) best = { k, d: i, l, h }; } }
    s.d = best.d; const l = best.l;
    g.closeControls?.(); g.skipTips(); g.tip = null; s.ping.next = 1e9; s.leads = []; s.wanted = 0; s.rivals = []; g.cues.dayPending = 0; s.t = Math.floor(s.t / 1440) * 1440 + (when === 'night' ? 23 : 13) * 60;
    for (const n of s.npcs) if (n) { n.pos = { x: 2, y: 2 }; n.path = []; }
    s.hunters.forEach((h) => { h.pos = { x: 2, y: 2 }; h.path = []; h.mode = 'patrol'; h.blindUntil = 1e9; h.district = s.d; });
    const up = verb === 'climb', at = up ? l.foot : l.top, land = up ? l.top : l.foot;
    const me = who === 'you' ? at : window.__city[s.d].grid.nearestWalkable({ x: l.foot.x + 7, y: l.foot.y + 7 });
    Object.assign(r, { current: null, idle: null, queue: [], path: [], pos: { ...me }, z: who === 'you' && !up ? 1 : 0, needs: { hunger: 90, thirst: 90, energy: 90 } });
    if (who === 'hunter') { const h = s.hunters[0]; h.pos = { ...at }; h.z = up ? 0 : 1; }
    g.zoom = zoom; g.setSpeed(1); return { ...l, h: best.h, at, land };
  }, [verb, +storeys, who, face, when, +zoom]);
  await wait(1500); await G(() => window.__hold()); await wait(200);
  await G(() => window.__step(1000 / 30, 30));
  await G(([l, verb, who]) => {
    const s = window.__game.s;
    if (who === 'you') { s.runner.queue = [{ kind: 'spot', spot: 'ladder', verb, dest: l.id, at: l.at, land: l.land }]; return; }
    const h = s.hunters[0], up = verb === 'climb'; h.pos = { ...l.at }; h.z = up ? 0 : 1; h.path = []; h.climb = { from: { ...l.at }, to: { ...l.land }, z: up ? 1 : 0, t0: s.t, until: s.t + 10 * (l.h + 1) };
  }, [l, verb, who]);
  const on = () => G((who) => { const s = window.__game.s, c = s.runner.current, h = s.hunters[0].climb; return who === 'you' ? (c ? 1 - c.left / c.of : null) : h ? (s.t - h.t0) / (h.until - h.t0) : null; }, who);
  const step = (n) => G((n) => window.__step(1000 / 60, n), n);
  for (let i = 0; i < 40 && (await on()) === null; i++) await step(1);
  const total = await G((who) => { const s = window.__game.s, h = s.hunters[0].climb; return (who === 'you' ? s.runner.current.of : h.until - h.t0) / 4; }, who);
  let every = Math.max(1, Math.round((total * 60 + 18) / N));
  if (part === 'half') { while ((await on()) < 0.4) await step(6); every = 5; }
  // The camera stays with you; a hunter's picture is taken round the ladder instead.
  const mid = who === 'you' ? { x: W / 2, y: H / 2 - 40 } : await G((l) => {
    const v = window.__game.view, x = l.foot.x / 8, y = l.foot.y / 8;
    return { x: v.w / 2 + (x - y - (v.cam.x - v.cam.y)) * (v.tw / 2), y: v.cy + (x + y - (v.cam.x + v.cam.y)) * (v.tw / 4) - (l.h * 0.1 + 0.2) * v.tw };
  }, l);
  const clip = { x: Math.max(0, Math.min(W - 300, mid.x - 150)), y: Math.max(0, Math.min(H - 380, mid.y - 190)), width: 300, height: 380 }, shots = [], ks = [];
  for (let i = 0; i < N; i++) { ks.push(await on()); shots.push((await p.screenshot({ clip, type: 'jpeg', quality: 88 })).toString('base64')); await step(every); }
  const sheet = await ctx.newPage(); await sheet.setViewportSize({ width: 7 * 300, height: 760 });
  await sheet.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(7,300px)">${shots.map((s) => `<img width=300 src="data:image/jpeg;base64,${s}">`).join('')}`);
  await sheet.screenshot({ path: `${out}/${tag}.jpg`, type: 'jpeg', quality: 86 });
  console.log(tag, `${l.h} storeys, ${total.toFixed(2)} s, a frame every ${every} ticks`, ks.map((k) => (k === null ? '-' : k.toFixed(2))).join(' '));
  await b.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
