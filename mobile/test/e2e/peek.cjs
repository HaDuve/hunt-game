// Dumpster peek proof shots (decision 172): climb into the nearest dumpster, then the lid-down view, a peek each way
// (keyboard nudge), a search from inside, and a long push that climbs out.
// node peek.cjs <webDir> <outDir> [2d|3d] [w] [h] [day|night]
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, gfx = '3d', W = 390, H = 844, when = 'day'] = process.argv.slice(2);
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
  // Straight to the street: intro, threat and the hideout walk-out skipped.
  await G(() => window.__game.introDone()); await wait(800);
  await G(() => window.__game.skipLineup()); await wait(800);
  await G(() => window.__game.breakoutSkip());
  await p.waitForFunction(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; }, null, { timeout: 30000 });
  await wait(1500);
  await G(() => window.__game.skipTips());
  // The nearest dumpster with open street on its far side; you stand next to it and climb in.
  const bin = await G((when) => {
    const g = window.__game, s = g.s, rows = window.__city[s.d].grid.rows, r = s.runner;
    s.ping.next = 1e9; s.leads = [];
    s.t = Math.floor(s.t / 1440) * 1440 + (when === 'night' ? 23 * 60 : 13 * 60);
    let best = null;
    for (let y = 1; y < rows.length - 1; y++) for (let x = 1; x < rows[0].length - 1; x++) {
      if (rows[y][x] !== 'b') continue;
      const open = [[1, 0], [0, 1], [-1, 0], [0, -1]].filter(([dx, dy]) => rows[y + dy][x + dx] === '.').length;
      const d = Math.hypot((x + 0.5) * 8 - r.pos.x, (y + 0.5) * 8 - r.pos.y);
      if (open >= 2 && (!best || d < best.d)) best = { x, y, d };
    }
    const at = { x: best.x * 8 + 4, y: best.y * 8 + 4 };
    r.pos = { x: at.x + 1, y: at.y + 6 }; r.path = []; r.queue = [{ kind: 'spot', spot: 'bin', verb: 'hide', at }];
    // Hunters out of the way; one is placed for each shot.
    for (const h of s.hunters) { h.pos = { x: 2, y: 2 }; h.path = []; h.mode = 'patrol'; h.target = null; h.blindUntil = 1e9; }
    g.zoom = 0; g.setSpeed(1);
    return at;
  }, when);
  await p.waitForFunction(() => window.__game.s.runner.hiding, null, { timeout: 20000 });
  // A hunter and a local a few steps out, so what each view shows can be compared.
  const stage = (dx, dy) => G(([at, dx, dy]) => {
    const s = window.__game.s, h = s.hunters.find((x) => x.district === s.d) ?? s.hunters[0];
    if (h) { h.district = s.d; h.pos = { x: at.x + dx, y: at.y + dy }; h.path = []; h.mode = 'patrol'; h.target = null; h.suspicion = 0; h.blindUntil = 1e9; }
    s.hunters.forEach((x) => { if (x !== h) x.pos = { x: 2, y: 2 }; });
  }, [bin, dx, dy]);
  const shot = async (name) => { await p.screenshot({ path: `${out}/${gfx}-${when}-${name}.png` }); console.log('shot', name, JSON.stringify(await G(() => { const r = window.__game.s.runner; const g = window.__game; return { hiding: r.hiding, peek: r.peek ?? null, cur: r.current?.action.verb ?? null, q: r.queue.map((a) => a.verb ?? a.kind), menu: g.curMenu()?.items.map((i) => i.label + (i.locked ? '(x)' : '')) ?? null, paused: g.paused(), res: !!window.__game.s.result, hunger: Math.round(r.needs.hunger), toast: window.__game.s.toasts.slice(-2).map((t) => t.text) }; }))); };
  await stage(20, 0); await wait(1500);
  await shot('1-hidden');
  const nudge = async (key, ms = 120) => { await p.keyboard.down(key); await wait(ms); await p.keyboard.up(key); };
  // Screen right (D) peeks over the edge that faces down-right on screen; screen up (W) the one up-right.
  await nudge('KeyD'); await stage(20, 0); await wait(900);
  await shot('2-peek-right');
  await nudge('KeyW'); await stage(0, -20); await wait(900);
  await shot('3-peek-up');
  // Close up: the head over the rim and the lid lifted on that edge.
  await G(() => { window.__game.zoom = 2; }); await wait(900);
  await p.screenshot({ path: `${out}/${gfx}-${when}-3b-close.png`, clip: { x: +W / 2 - 110, y: +H / 2 - 130, width: 220, height: 170 } });
  await G(() => { window.__game.zoom = 0; }); await wait(600);
  // Search for scraps without leaving: open the dumpster's menu with Act and confirm.
  await G(() => { window.__game.s.runner.needs.hunger = 30; });
  await p.keyboard.press('KeyE'); await wait(400);
  await shot('4-menu');
  await p.keyboard.press('KeyE'); await wait(1200);
  await shot('5-searching');
  await p.waitForFunction(() => !window.__game.s.runner.current, null, { timeout: 20000 });
  await wait(300); await p.keyboard.press('Escape'); await wait(300);
  await shot('5b-done');
  // A long push the same way climbs out.
  await p.keyboard.down('KeyD'); await wait(1400); await p.keyboard.up('KeyD'); await wait(400);
  await shot('6-out');
  if (errs.length) console.log('errors', errs);
  await b.close(); srv.close();
})();
