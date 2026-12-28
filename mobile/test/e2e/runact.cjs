// An action taken on the run is run to (decision 324), in a real browser: Shift held on a walk, a right click on a thing, Shift
// let go, and he sprints on until he is there. The same from a walk stays a walk.
// node runact.cjs <webDir> <outDir>
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out] = process.argv.slice(2);

(async () => {
  const srv = await serve(dir), b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 })).newPage();
  const errs = [], fails = [], wait = (ms) => p.waitForTimeout(ms), G = (f, a) => p.evaluate(f, a);
  const check = (ok, what) => { console.log(ok ? 'ok  ' : 'FAIL', what); if (!ok) fails.push(what); };
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(srv.url);
  await p.waitForFunction(() => window.__game, null, { timeout: 30000 });
  await wait(1500);
  await G(() => { const g = window.__game; g.enter(); g.introDone(); }); await wait(2000);
  await G(() => window.__game.deploy()); await wait(4200);
  await G(() => { const g = window.__game; if (g.screen === 'deploy') g.skipLineup(); }); await wait(600);
  await G(() => { const g = window.__game; if (g.breakout || g.screen === 'breakout') g.breakoutSkip(); g.closeControls(); }); await wait(2500);
  const box = await G(() => { const c = [...document.querySelectorAll('canvas')].pop().getBoundingClientRect(); return { x: c.left, y: c.top, w: c.width, h: c.height }; });
  for (const shift of [true, false]) {
    // On the street, some way from a dumpster, with the clock stopped: software 3D draws a few frames a second.
    await G(() => {
      const g = window.__game, gr = window.__city[g.s.d].grid, r = g.s.runner;
      g.skipTips(); g.tip = null; g.s.hunters = []; g.s.npcs = []; g.hover(null);
      const bin = g.objectsHere().filter((o) => o.spot === 'bin').map((o) => o.p).find((q) => q.x > 20 && q.y > 20 && q.x < gr.W - 20 && q.y < gr.H - 20), d = (q) => Math.hypot(q.x - bin.x, q.y - bin.y);
      const at = gr.FLOOR.filter((q) => gr.cellAt(q) === '.' && d(q) > 11 && d(q) < 14).sort((a, c) => gr.path(a, gr.nearestWalkable(bin)).length - gr.path(c, gr.nearestWalkable(bin)).length)[0];
      Object.assign(r, { pos: { ...at }, path: [], queue: [], current: null, idle: null, breath: undefined, winded: false, hiding: false }); g.s.flow = null; g.speed = 0;
    });
    await wait(3000);
    const q = await G((b) => { const g = window.__game; for (let y = 120; y < b.h - 160; y += 6) for (let x = 160; x < b.w - 160; x += 6) { g.hover({ x, y }); const m = g.shown(); if (m?.hover && m.on.kind === 'spot' && m.on.spot === 'bin') { g.hover(null); return { x, y }; } } return null; }, box);
    if (!q) { check(false, 'a dumpster is on screen'); continue; }
    await p.mouse.move(box.x + q.x, box.y + q.y); await wait(500);
    if (shift) await p.keyboard.down('Shift');
    // He is on his way already when the right click comes.
    // The first click after a jump across the district can miss while the picture catches up: then once more.
    for (let i = 0; i < 3; i++) {
      await p.mouse.down(); await p.mouse.up();
      // Stopped as soon as he is off, or he would be there before the slow picture lets the mouse aim again.
      if (await p.waitForFunction(() => { const g = window.__game, on = g.s.runner.path.length > 0; if (on) g.speed = 0; return on; }, null, { timeout: 6000 }).catch(() => null)) break;
    }
    await wait(400);
    check(await G(() => !!window.__game.s.runner.sprint) === shift, shift ? 'Shift: he sprints' : 'no Shift: he walks');
    const took = await G(() => {
      const g = window.__game, m = g.meOnScreen(); // Where the dumpster is by now.
      const o = g.objectsHere().filter((x) => x.spot === 'bin'); for (let y = 90; y < 700; y += 6) for (let x = 100; x < 1180; x += 6) { g.hover({ x, y }); const k = g.shown(); if (k?.hover && k.on.spot === 'bin') { g.hover(null); return { x, y, n: o.length, m }; } } return null;
    });
    await p.mouse.move(box.x + took.x, box.y + took.y);
    await p.mouse.down({ button: 'right' }); await p.mouse.up({ button: 'right' });
    if (shift) await p.keyboard.up('Shift');
    await G(() => { window.__on = []; const f = () => { const r = window.__game.s.runner, a = r.queue[0]; window.__on.push({ way: r.path.length, act: a?.kind === 'spot', busy: !!r.current, sprint: !!r.sprint }); if (window.__on) requestAnimationFrame(f); }; f(); });
    await wait(900);
    await p.screenshot({ path: `${out}/runact-${shift ? 'sprint' : 'walk'}.png` });
    await p.waitForFunction(() => { const r = window.__game.s.runner; return r.current || r.hiding || !r.queue.length; }, null, { timeout: 30000 });
    const l = (await G(() => window.__on)).filter((x) => x.act && x.way && !x.busy).slice(1);
    check(l.length > 1 && l.every((x) => x.sprint === shift), `${shift ? 'Shift let go: he sprints on' : 'he walks on'} to the action (${l.filter((x) => x.sprint).length} of ${l.length} frames at a sprint)`);
    await wait(400);
    check(!(await G(() => window.__game.s.runner.sprint)), 'there, the sprint is over');
  }
  check(!errs.length, `no errors ${errs.join(' | ')}`);
  await b.close(); srv.close();
  process.exit(fails.length ? 1 : 0);
})();
