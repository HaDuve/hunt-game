// Hunt proof shots (decision 174): you duck into a dumpster mid-chase; the chaser runs on to where it expects you and
// radios for backup, then searches a widening circle while a second hunter holds the gap behind.
// node hunt.cjs <webDir> <outDir> [2d|3d] [w] [h]
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, gfx = '3d', W = 390, H = 844] = process.argv.slice(2);
(async () => {
  const srv = await serve(dir);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: 2, hasTouch: true, isMobile: +W < 600 });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.addInitScript((g) => { try { if (g === '2d') localStorage.setItem('stc_gfx', '2d'); } catch {} }, gfx);
  const G = (f, a) => p.evaluate(f, a);
  const wait = (ms) => p.waitForTimeout(ms);
  await p.goto(srv.url);
  await p.waitForFunction(() => window.__game, null, { timeout: 30000 });
  await wait(1500);
  await G(() => window.__game.introDone()); await wait(800);
  await G(() => window.__game.skipLineup()); await wait(800);
  await G(() => window.__game.breakoutSkip());
  await p.waitForFunction(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; }, null, { timeout: 30000 });
  await wait(1500);
  await G(() => window.__game.skipTips());
  // The dumpster nearest you with the longest open street running past it; climb in.
  const plan = await G(() => {
    const g = window.__game, s = g.s, grid = window.__city[s.d].grid, rows = grid.rows, r = s.runner;
    s.ping.next = 1e9; s.leads = [];
    s.t = Math.floor(s.t / 1440) * 1440 + 13 * 60;
    let best = null;
    for (let y = 1; y < rows.length - 1; y++) for (let x = 1; x < rows[0].length - 1; x++) {
      if (rows[y][x] !== 'b') continue;
      const at = { x: x * 8 + 4, y: y * 8 + 4 };
      for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
        const side = { x: at.x + dx * 6, y: at.y + dy * 6 };
        if (!grid.walkable(side)) continue;
        // Run along the street past the bin (perpendicular to the side it opens on), both ways.
        const ux = dy ? 1 : 0, uy = dx ? 1 : 0;
        let fw = 0, bw = 0;
        while (fw < 60 && grid.walkable({ x: side.x + ux * fw, y: side.y + uy * fw })) fw++;
        while (bw < 30 && grid.walkable({ x: side.x - ux * bw, y: side.y - uy * bw })) bw++;
        const score = Math.min(fw, 45) + Math.min(bw, 20) - Math.hypot(at.x - r.pos.x, at.y - r.pos.y) / 20;
        if (fw >= 30 && bw >= 16 && (!best || score > best.score)) best = { at, side, ux, uy, score };
      }
    }
    r.pos = { ...best.side }; r.path = []; r.queue = [{ kind: 'spot', spot: 'bin', verb: 'hide', at: best.at }];
    for (const h of s.hunters) { h.pos = { x: 2, y: 2 }; h.path = []; h.mode = 'patrol'; h.target = null; h.blindUntil = 1e9; }
    g.zoom = 0; g.setSpeed(1);
    return best;
  });
  await p.waitForFunction(() => window.__game.s.runner.hiding, null, { timeout: 20000 });
  // Mid-chase: one hunter on your heels down the street, you were running on along it; another walks a beat nearby.
  await G((pl) => {
    const s = window.__game.s, grid = window.__city[s.d].grid, here = s.hunters.filter((x) => x.district === s.d);
    const [h, o] = here.length >= 2 ? here : [s.hunters[0], s.hunters[1]];
    for (const x of s.hunters) if (x !== h && x !== o) { x.pos = { x: 2, y: 2 }; x.district = (s.d + 1) % 7; }
    h.district = s.d; o.district = s.d;
    h.pos = grid.nearestWalkable({ x: pl.side.x - pl.ux * 13, y: pl.side.y - pl.uy * 13 }); h.path = [];
    h.mode = 'chase'; h.suspicion = 100; h.chaseStart = s.t - 4; h.chaseUntil = s.t + 90; h.giveUpAt = s.t + 60; h.saw = true;
    h.target = { ...pl.side }; h.blindUntil = 0; h.lead = null;
    o.pos = grid.nearestWalkable({ x: pl.side.x - pl.ux * 4 + pl.uy * 26, y: pl.side.y - pl.uy * 4 + pl.ux * 26 }); o.path = [];
    o.mode = 'patrol'; o.target = null; o.suspicion = 0; o.blindUntil = s.t + 30;
    s.track = { d: s.d, at: { ...pl.side }, t: s.t, vx: pl.ux * 1.5, vy: pl.uy * 1.5 };
    s.rVel = { x: pl.ux * 1.5, y: pl.uy * 1.5 };
    s.chase = { since: s.t - 4, near: 10, why: [] };
    s.wanted = 1;
    window.__game.zoom = 0;
  }, plan);
  const info = () => G(() => { const s = window.__game.s; return { t: s.t, hunt: s.hunt ? { phase: s.hunt.phase } : null, hunters: s.hunters.filter((h) => h.district === s.d).map((h) => ({ id: h.id, mode: h.mode, role: h.role ?? null, run: s.t < (h.runUntil ?? 0) || h.mode === 'chase' })), say: s.toasts.slice(-4).map((t) => t.say || t.text) }; });
  const shot = async (name) => { await p.screenshot({ path: `${out}/${gfx}-${name}.png` }); console.log('shot', name, JSON.stringify(await info())); };
  await wait(500); await shot('1-lost-sight');
  await wait(900); await shot('2-closing-in');
  await p.waitForFunction(() => { const s = window.__game.s; return !s.hunters.some((h) => h.district === s.d && h.mode === 'chase'); }, null, { timeout: 20000 }).catch(() => {});
  await wait(1200); await shot('3-search');
  await wait(3000); await shot('4-search-wider');
  if (errs.length) console.log('errors', errs);
  await b.close(); srv.close();
})();
