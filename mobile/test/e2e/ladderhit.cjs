// Ladder pointing proof (QA, Dec 2026): point at a ladder's rails halfway up the wall, hover then press.
// node ladderhit.cjs <webDir> <outDir> <tag> [w] [h]
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, tag, W = 1280, H = 800] = process.argv.slice(2);
(async () => {
  const srv = await serve(dir);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const phone = +W < 600;
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: 2, hasTouch: phone, isMobile: phone });
  const p = await ctx.newPage();
  const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms);
  await p.goto(srv.url);
  await p.waitForFunction(() => window.__game, null, { timeout: 30000 });
  await wait(1500);
  await G(() => window.__game.introDone()); await wait(800);
  await G(() => window.__game.skipLineup()); await wait(800);
  await G(() => window.__game.breakoutSkip());
  await p.waitForFunction(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; }, null, { timeout: 30000 });
  await wait(1500);
  await G(() => window.__game.skipTips());
  const lad = await G(() => {
    const g = window.__game, s = g.s;
    s.ping.next = 1e9; s.leads = []; s.t = Math.floor(s.t / 1440) * 1440 + 13 * 60;
    // The lowest ladder in the city (it fits on screen), in this district if it has one.
    let best = null;
    for (let i = 0; i < window.__city.length; i++) {
      const R = window.__roofs({ ...s, d: i });
      for (const l of R.ladders) { const st = R.h[l.cell.y * R.CW + l.cell.x], k = Math.abs(st - 4) + (i === s.d ? 0 : 0.5); if (!best || k < best.k) best = { k, d: i, l }; }
    }
    const d = best.d; s.d = d;
    const R = window.__roofs(s), l = best.l;
    for (const n of s.npcs) if (n) { n.pos = { x: 2, y: 2 }; n.path = []; }
    for (const h of s.hunters) { h.pos = { x: 2, y: 2 }; h.path = []; h.mode = 'patrol'; h.target = null; h.blindUntil = 1e9; }
    const r = s.runner; r.z = 0; r.path = []; r.queue = []; r.current = null;
    const grid = window.__city[d].grid;
    r.pos = grid.nearestWalkable({ x: l.foot.x + 12, y: l.foot.y + 14 });
    g.zoom = 0; g.setSpeed(0);
    return { l, st: R.h[l.cell.y * R.CW + l.cell.x] };
  });
  await wait(2500);
  const pt = await G(({ l, st }) => {
    const v = window.__game.view, u = (l.face === 'S' ? l.foot.x : l.foot.y) / 8, wall = (l.face === 'S' ? l.cell.y : l.cell.x) + 1.03;
    const cx = l.face === 'S' ? u : wall, cy = l.face === 'S' ? wall : u;
    const x = v.w / 2 + (cx - cy - (v.cam.x - v.cam.y)) * (v.tw / 2), y = v.cy + (cx + cy - (v.cam.x + v.cam.y)) * (v.tw / 4);
    return { x, y: y - (st / 2) * v.tw * 0.2 };
  }, lad);
  const state = () => G(() => { const g = window.__game; return { menu: g.curMenu()?.title ?? null, items: g.curMenu()?.items.map((i) => i.label) ?? null, q: g.s.runner.queue.map((a) => a.verb ?? a.kind) }; });
  if (!phone) { await p.mouse.move(pt.x, pt.y); await wait(700); await p.screenshot({ path: `${out}/${tag}-1-hover.png` }); }
  // A ring where the pointer presses, so the shot shows where it was (drawn before the camera starts to follow the walk).
  await G((pt) => { const d = document.createElement('div'); Object.assign(d.style, { position: 'fixed', left: `${pt.x - 7}px`, top: `${pt.y - 7}px`, width: '14px', height: '14px', borderRadius: '50%', border: '2px solid #ff3bd4', zIndex: 99999, pointerEvents: 'none' }); document.body.appendChild(d); }, pt);
  await wait(100); await p.screenshot({ path: `${out}/${tag}-0-aim.png` });
  await G(() => document.querySelectorAll('div[style*="ff3bd4"]').forEach((e) => e.remove()));
  if (phone) await p.touchscreen.tap(pt.x, pt.y); else await p.mouse.click(pt.x, pt.y);
  await G(() => window.__game.setSpeed(0));
  await wait(250);
  await p.screenshot({ path: `${out}/${tag}-2-pressed.png` });
  console.log(tag, JSON.stringify(pt), JSON.stringify(await state()));
  await b.close(); srv.close();
})();
