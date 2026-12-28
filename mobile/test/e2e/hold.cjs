// Holding the left mouse button (decision 323) in a real browser: the hero walks to the floor under the cursor, picked anew
// all the time, also while the mouse stands still and the city moves; let go, he walks on to the last spot. A slow click is a click.
// node hold.cjs <webDir> <outDir>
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
  await G(() => { const g = window.__game; g.skipTips(); g.tip = null; g.s.hunters = []; g.s.npcs = []; g.speed = 0;
    // On the street nearest to the district's middle: far from its outer walls, and not in a room, where the camera stands still.
    const gr = window.__city[g.s.d].grid, far = (q) => Math.hypot(q.x - gr.W / 2, q.y - gr.H / 2); Object.assign(g.s.runner, { pos: { ...gr.FLOOR.filter((q) => gr.cellAt(q) === '.').sort((a, c) => far(a) - far(c))[0] }, path: [], queue: [] }); });
  await wait(4000);
  const box = await G(() => { const c = [...document.querySelectorAll('canvas')].pop().getBoundingClientRect(); return { x: c.left, y: c.top, w: c.width, h: c.height }; });
  // Every frame: where he is, where he is going, and which floor is under the cursor.
  await G(() => {
    window.__log = []; let at = null;
    window.addEventListener('pointermove', (e) => { at = { x: e.clientX, y: e.clientY }; }, true);
    const tick = () => { const g = window.__game, r = g.s.runner, a = r.queue[0]; window.__log.push({ pos: { ...r.pos }, to: a?.kind === 'walk' ? { ...a.to } : null, cur: at && g.tileAt(at.x, at.y), floor: !!at && window.__city[g.s.d].grid.walkable(g.tileAt(at.x, at.y)), drive: !!r.drive }); requestAnimationFrame(tick); };
    tick();
  });
  const log = () => G(() => window.__log.splice(0)), far = (a, c) => Math.hypot(a.x - c.x, a.y - c.y);
  const goals = (l) => new Set(l.filter((x) => x.to).map((x) => `${x.to.x},${x.to.y}`)).size;
  /** Bare floor on screen, `lo` to `hi` pixels from the middle, with nothing usable on it. */
  const floor = (lo, hi, not) => G(([b, lo, hi, not]) => {
    const g = window.__game, gr = window.__city[g.s.d].grid;
    for (let y = 120; y < b.h - 160; y += 10) for (let x = 160; x < b.w - 160; x += 10) {
      const d = Math.hypot(x - b.w / 2, y - b.h / 2), q = g.tileAt(x, y);
      if (d < lo || d > hi || (not && Math.hypot(x - not.x, y - not.y) < 200) || !gr.inBounds(q) || !gr.walkable(q) || !gr.path(g.s.runner.pos, q).length) continue;
      if (!g.hover({ x, y }).pointer) { g.hover(null); return { x, y }; }
    }
    return null;
  }, [box, lo, hi, not]);
  const move = (q) => p.mouse.move(box.x + q.x, box.y + q.y, { steps: 6 });

  const one = await floor(160, 380);
  await move(one); await log();
  const from = await G(() => ({ ...window.__game.s.runner.pos }));
  await p.mouse.down();
  // Until the city has moved under the mouse, not by the clock: software 3D draws a few frames a second.
  await p.waitForFunction(() => new Set(window.__log.filter((x) => x.to).map((x) => `${x.to.x},${x.to.y}`)).size > 2, null, { timeout: 30000 }).catch(() => {});
  const still = await log();
  check(goals(still) > 2, `the mouse stands still, the spot moves on with the city (${goals(still)} spots)`);
  check(!still.some((x) => x.drive), 'he is never pushed in a direction');
  await p.screenshot({ path: `${out}/holding.png` });
  // Chosen now: the city has moved, and what was floor may be a roof.
  await move(await floor(160, 380, one)); await log();
  await p.waitForFunction(() => window.__log.some((x) => x.to && x.floor && Math.hypot(x.to.x - x.cur.x, x.to.y - x.cur.y) < 2), null, { timeout: 15000 }).catch(() => {});
  // Over a roof he takes the floor beside it, so only floor under the cursor counts.
  const l = await log(), off = l.filter((x) => x.to && x.floor).map((x) => far(x.to, x.cur));
  check(off.length && Math.min(...off) < 2, `the mouse moves, and he heads for the floor under it (${off.length ? Math.min(...off).toFixed(1) : '-'} tiles off)`);
  await p.mouse.up(); await wait(100);
  const last = await G(() => window.__game.s.runner.queue[0]?.to ?? null);
  await p.waitForFunction(() => !window.__game.s.runner.queue.length, null, { timeout: 60000 }); await wait(400);
  const end = await G(() => ({ ...window.__game.s.runner.pos }));
  check(!last || far(end, last) < 1.5, 'let go, he walks on to the last spot');
  check(far(from, end) > 2, `he got somewhere (${far(from, end).toFixed(1)} tiles)`);
  // A click held for 400 ms.
  await wait(4000); // The camera comes to rest first, or the floor chosen here is a roof by the time of the click.
  const three = await floor(120, 300);
  await move(three); await p.mouse.down(); await wait(400); await p.mouse.up(); await wait(60);
  check(await G(() => window.__game.s.runner.queue[0]?.kind === 'walk'), 'a slow click still walks there');
  check(!errs.length, `no errors ${errs.join(' | ')}`);
  await b.close(); srv.close();
  process.exit(fails.length ? 1 : 0);
})();
