// Using a thing from each of its sides (around.ts): you come from the east, south, west and north, take its step, and one strip shows
// the four, frame by frame on a clock stepped by hand. Prints on which tile of the cell you ended up, and which way you were turned.
// node sides.cjs <webDir> <outDir> <cell letter> <verb> [day|night] [w] [h] [zoom] [frames] [ms between frames]
//   e.g. sides.cjs web out F drink    sides.cjs web out b search    sides.cjs web out b hide    sides.cjs web out K swap
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, cell = 'F', verb = 'drink', when = 'day', W = 390, H = 844, zoom = 2, frames = 8, gap = 260] = process.argv.slice(2);
const SPOT = { F: 'fountain', b: 'bin', K: 'clothes', N: 'board', V: 'van', B: 'bench', C: 'cafe' };
(async () => {
  const srv = await serve(dir), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const phone = +W < 600, ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: 2, hasTouch: phone, isMobile: phone });
  await ctx.addInitScript((c) => {
    try { localStorage.setItem('survive.settings', JSON.stringify({ controls: c })); } catch { /* private mode */ }
    const now = performance.now.bind(performance), date = Date.now, raf = window.requestAnimationFrame.bind(window); let held = null, q = [], d0 = 0;
    performance.now = () => held ?? now(); Date.now = () => (held === null ? date() : d0 + held); window.requestAnimationFrame = (f) => (held === null ? raf((t) => (held === null ? f(t) : q.push(f))) : q.push(f));
    window.__hold = () => { held = now(); d0 = date() - held; };
    window.__step = (ms, n) => { for (let i = 0; i < n; i++) { held += ms; const l = q; q = []; for (const f of l) f(held); } };
  }, phone ? 'thumbs' : 'mouse');
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message));
  const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms);
  await p.goto(srv.url); await p.waitForFunction(() => window.__game, null, { timeout: 30000 }); await wait(1000);
  await G(() => window.__game.introDone()); await wait(500); await G(() => window.__game.skipLineup()); await wait(500); await G(() => window.__game.breakoutSkip());
  for (let i = 0; i < 40 && !(await G(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; })); i++) await wait(300);
  // The thing with the most open ground round it, so you can come from everywhere.
  const c = await G(([cell, when, zoom]) => {
    const g = window.__game, s = g.s, C = window.__city; let best = null;
    C.forEach((d, i) => { for (const q of d.grid.cells(cell)) { let n = 0; for (let y = -8; y < 16; y++) for (let x = -8; x < 16; x++) if (d.grid.walkable({ x: q.x * 8 + x, y: q.y * 8 + y })) n++; if (!best || n > best.n) best = { d: i, x: q.x, y: q.y, n }; } });
    if (!best) return null;
    s.d = best.d; g.closeControls(); g.skipTips(); g.tip = null; s.ping.next = 1e9; s.leads = []; s.wanted = 0; g.cues.dayPending = 0; s.t = Math.floor(s.t / 1440) * 1440 + (when === 'night' ? 23 : 13) * 60;
    s.hunters.forEach((h) => { h.pos = { x: 2, y: 2 }; h.path = []; h.mode = 'patrol'; h.blindUntil = 1e9; h.district = (best.d + 1) % C.length; });
    g.zoom = zoom; g.setSpeed(1); return best;
  }, [cell, when, +zoom]);
  if (!c) { console.log(`no ${cell} in this city`); await b.close(); srv.close(); return; }
  await wait(2500);
  // Only the city: no buttons, no plates.
  await p.addStyleTag({ content: 'body.bare *:not(:has(canvas)):not(canvas) { visibility: hidden !important; }' }); await G(() => document.body.classList.add('bare'));
  await G(() => window.__hold());
  const shots = [], clip = { x: W / 2 - 100, y: H / 2 - 190, width: 200, height: 200 }, name = `${out}/sides-${SPOT[cell]}-${verb}-${when}-${W}${process.env.SIDES ? `-${process.env.SIDES}` : ''}`;
  // SIDES=west,north: only those, for a van, which is gone once you are in it.
  const only = process.env.SIDES?.split(',');
  for (const [sd, dx, dy] of [['east', 1, 0], ['south', 0, 1], ['west', -1, 0], ['north', 0, -1]].filter((q) => !only || only.includes(q[0]))) {
    const took = await G(([c, dx, dy, spot, verb]) => {
      const g = window.__game, s = g.s, r = s.runner, gr = window.__city[c.d].grid, mid = { x: c.x * 8 + 4, y: c.y * 8 + 4 };
      for (const n of s.npcs) if (n) { n.pos = { x: 2, y: 2 }; n.path = []; } s.walkers = []; if (s.traffic) s.traffic.cars = [];
      g.cues.dayCard = null; s.used = {}; s.flow = null; s.toasts = []; s.draft = null; r.hiding = false; r.bin = null; r.peek = null; r.sleep = null;
      Object.assign(r, { current: null, idle: null, drive: null, queue: [], path: [], progress: 0, pos: gr.nearestWalkable({ x: mid.x + dx * 8, y: mid.y + dy * 8 }), needs: { hunger: 40, thirst: 40, energy: 40 } });
      window.__step(100, 8);
      // Its steps one after the other, as you would press them, till it is the one asked for.
      for (let i = 0; i < 4; i++) { r.queue = []; g.take({ kind: 'spot', spot, p: mid }); if (r.queue[0]?.verb === verb) return true; }
      return false;
    }, [c, dx, dy, SPOT[cell], verb]);
    if (!took) console.log(`${sd}: no step`);
    // On until your hands are on it.
    for (let i = 0; i < 60 && !(await G(() => { const r = window.__game.s.runner; return !!r.current || !!r.idle || !!r.sleep || r.hiding; })); i++) await G(() => window.__step(80, 1));
    const at = await G(([c]) => { const r = window.__game.s.runner; return { x: r.pos.x - c.x * 8, y: r.pos.y - c.y * 8, doing: r.current?.action.verb ?? r.idle?.verb ?? (r.hiding ? 'hidden' : r.sleep ? 'asleep' : null) }; }, [c]);
    console.log(`${SPOT[cell]} ${verb} from the ${sd}: stands on tile ${at.x},${at.y} of its cell, ${at.doing}`);
    for (let i = 0; i < +frames; i++) { shots.push((await p.screenshot({ clip, type: 'jpeg', quality: 88 })).toString('base64')); await G((n) => window.__step(65, n), Math.round(+gap / 65)); }
  }
  const sheet = await ctx.newPage(); await sheet.setViewportSize({ width: 200 * frames, height: 200 * (shots.length / frames) });
  await sheet.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(${frames},200px)">${shots.map((s) => `<img width=200 src="data:image/jpeg;base64,${s}">`).join('')}`);
  await sheet.screenshot({ path: `${name}.jpg`, type: 'jpeg', quality: 86 });
  console.log(`${name}.jpg`); await b.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
