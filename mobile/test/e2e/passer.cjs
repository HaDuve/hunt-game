// A passer-by gets the Chat mark, says no and walks on (decision 269).
// node passer.cjs <webDir> <outDir> [w] [h] [lang]
const { chromium } = require('playwright');
const fs = require('fs');
const serve = require('./serve.cjs');
const [dir, out, W = 390, H = 844, lang = 'en'] = process.argv.slice(2);
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const srv = await serve(dir);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const phone = +W < 600, ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: phone ? 2 : 1, hasTouch: phone, isMobile: phone });
  // Software rendering is slow, so a picture is taken with the page held.
  await ctx.addInitScript((l) => {
    const raf = window.requestAnimationFrame.bind(window), q = [];
    window.requestAnimationFrame = (f) => (window.__held ? (q.push(f), 0) : raf(f));
    window.__hold = (on) => { window.__held = on; if (!on) for (const f of q.splice(0)) raf(f); };
    try { localStorage.setItem('survive.settings', JSON.stringify({ controls: 'tap', lang: l })); } catch { /* private mode */ }
  }, lang);
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms);
  const shot = async (n) => { await G(() => window.__hold(true)); await p.screenshot({ path: `${out}/${n}.png`, animations: 'allow' }); await G(() => window.__hold(false)); };
  await p.goto(srv.url);
  await p.waitForFunction(() => window.__game, null, { timeout: 30000 });
  await wait(1000);
  await G(() => window.__game.introDone()); await wait(400); await G(() => window.__game.skipLineup()); await wait(400); await G(() => window.__game.breakoutSkip());
  for (let i = 0; i < 60 && !(await G(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; })); i++) await wait(300);
  // Late morning, an open street and one passer-by walking past.
  await G(() => {
    const g = window.__game, s = g.s, grid = window.__city[s.d].grid, r = s.runner;
    g.skipTips(); g.closeControls(); g.tipsOff = true; g.dayCard = null; g.dayPending = null;
    s.t = Math.floor(s.t / 1440) * 1440 + 11 * 60; s.ping.next = s.t + 5000; s.hunters.forEach((h) => { h.district = (s.d + 3) % window.__city.length; }); s.rivals = []; s.traffic = null;
    s.npcs.forEach((n) => { n.pos = { x: 2, y: 2 }; n.path = []; n.idleUntil = 1e9; });
    r.needs = { thirst: 95, hunger: 95, energy: 95 }; s.walkerAt = 1e9;
    let best = null;
    for (const q of grid.FLOOR) {
      let n = 0;
      for (const [dx, dy] of [[-1, 0], [0, -1], [1, 0], [0, 1]]) { let k = 0; while (k < 18 && grid.walkable({ x: q.x + dx * k, y: q.y + dy * k })) k++; n += k; }
      if (!best || n > best.n) best = { q, n };
    }
    r.pos = { ...best.q }; r.path = []; r.queue = [];
    const from = grid.nearestWalkable({ x: best.q.x - 5, y: best.q.y + 1 }), exit = grid.nearestWalkable({ x: best.q.x + 40, y: best.q.y + 2 });
    s.walkers = [{ kind: 'npc', id: 900, pos: from, path: [], progress: 0, exit, to: 1, speed: 0.3, look: 'worker', app: { skin: 1, hair: 1, len: 1, beard: false }, waited: 0 }];
    g.view.cam = { x: r.pos.x / 8, y: r.pos.y / 8 }; g.setSpeed(1); g.emit();
  });
  await wait(2500); await shot('0-street');
  // The mouse points at them; a finger just taps them.
  const body = () => G(() => { const g = window.__game, at = g.markAt({ on: { kind: 'walker', id: 900 }, step: { id: 'hail' } }); return at && { x: at.x, y: at.y + 20 * g.view.tw / 64 }; });
  let m = null;
  if (!phone) {
    for (let i = 0; i < 12 && m?.kind !== 'walker'; i++) { const q = await body(); if (q) await p.mouse.move(q.x, q.y); await wait(200); m = await G(() => window.__game.shown()?.on ?? null); }
    await wait(500); await shot('1-mark');
  }
  const state = () => G(() => { const s = window.__game.s, w = s.walkers.find((x) => x.id === 900), t = [...s.toasts].reverse().find((x) => x.who?.kind === 'walker'); return { t: s.t, paused: window.__game.paused(), at: w && { ...w.pos }, said: t?.say ?? null, talk: s.talk, queue: s.runner.queue.length }; });
  const before = await state();
  for (let i = 0; i < 8 && !(await state()).said; i++) { const q = await body(); if (q) { if (phone) await p.touchscreen.tap(q.x, q.y); else await p.mouse.click(q.x, q.y, { button: 'right' }); } await wait(300); }
  await wait(300); await shot('2-brushed-off');
  await wait(2500);
  const after = await state();
  console.log(JSON.stringify({ mark: m, before, after, errs }));
  const ok = !errs.length && after.said && after.at && (after.at.x !== before.at.x || after.at.y !== before.at.y) && (phone || m?.kind === 'walker');
  await b.close(); srv.close?.();
  process.exit(ok ? 0 : 1);
})();
