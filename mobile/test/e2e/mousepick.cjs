// What the mouse chooses (owner, Dec 2026): over a grid of points on screen, outdoors and in rooms, the mark is on what the cursor is
// on or on the usable thing nearest to where it lands on the ground; and the chat circle beside what you can ask for.
// node mousepick.cjs <webDir> <outDir>
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out] = process.argv.slice(2);
(async () => {
  const srv = await serve(dir), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await (await b.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 })).newPage(); p.on('pageerror', (e) => console.log('ERR', e.message));
  const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms);
  await p.goto(srv.url); await p.waitForFunction(() => window.__game, null, { timeout: 30000 }); await wait(1000);
  await G(() => window.__game.introDone()); await wait(500); await G(() => window.__game.skipLineup()); await wait(500); await G(() => window.__game.breakoutSkip());
  for (let i = 0; i < 40 && !(await G(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; })); i++) await wait(300);
  await G(() => { const g = window.__game, s = g.s; g.closeControls(); g.skipTips(); g.tip = null; s.hunters = []; s.runner.needs = { hunger: 30, thirst: 30, energy: 30 }; s.t = Math.floor(s.t / 1440) * 1440 + 780; });
  /** Moves the mouse to a point of the screen, waits for the mark, and shoots it with a cross where the mouse is. */
  const at = async (name, x, y) => {
    await p.mouse.move(x - 3, y); await p.mouse.move(x, y); await wait(500);
    const m = await G(() => { const m = window.__game.shown(); return m && `${m.step.word} on ${m.on?.spot ?? m.on?.kind}${m.on?.ref?.piece ? `/${m.on.ref.piece}` : ''} ${m.hover ? '(on it)' : m.near ? '(nearest)' : '(near you)'}`; });
    await G(([x, y]) => { const e = document.getElementById('cross') ?? document.body.appendChild(Object.assign(document.createElement('div'), { id: 'cross' })); e.style.cssText = `position:fixed;left:${x - 9}px;top:${y - 9}px;width:18px;height:18px;border:3px solid #f0f;border-radius:50%;pointer-events:none;z-index:9999;box-sizing:border-box`; }, [x, y]);
    await p.screenshot({ path: `${out}/${name}.png` }); console.log(name, '·', m);
  };
  const still = () => G(() => { const g = window.__game, r = g.s.runner; g.tip = null; g.lvl = null; if (g.s.rpg) g.s.rpg.picks = 0; Object.assign(r, { queue: [], path: [], current: null }); g.s.flow = null; g.setSpeed(0); });
  await still(); await wait(2500);
  for (const [i, [x, y]] of [[400, 300], [860, 300], [900, 560], [420, 560]].entries()) await at(`out-${i}`, x, y);
  // Onto the pill of what the mouse chose: it stays put, and a left click takes its step.
  const box = await G(() => window.__game.view.pill), was = await G(() => window.__game.shown()?.near && window.__game.shown().step.id);
  if (was) {
    await p.mouse.move(box.x + box.w / 2, box.y + box.h / 2, { steps: 6 }); await wait(300);
    const now = await G(() => window.__game.shown()?.step.id); await p.mouse.click(box.x + box.w / 2, box.y + box.h / 2); await wait(100);
    console.log('pill ·', was, '->', now, '· did', await G(() => { const r = window.__game.s.runner; return (r.queue[0] ?? r.current?.action)?.verb ?? null; })); await still();
  }
  for (const kind of ['i', 'l']) {
    const ok = await G((kind) => { const g = window.__game, gr = window.__city[g.s.d].grid, q = gr.spots(kind)[0]; if (!q) return false; g.s.runner.pos = gr.nearestWalkable(q); g.look(); return true; }, kind);
    if (!ok) { console.log('no room', kind); continue; }
    await wait(3500);
    const c = await G(() => { const g = window.__game; return g.objectsHere().filter((o) => o.piece).map((o) => { const q = o.parts[0], m = (k) => q.reduce((a, v) => a + v[k], 0) / q.length, v = g.view, X = m('x'), Y = m('y'); return { piece: o.piece, x: v.w / 2 + (X - Y - (v.cam.x - v.cam.y)) * v.tw / 2, y: v.cy + (X + Y - (v.cam.x + v.cam.y)) * v.tw / 4 - m('z') * v.tw * 0.2 }; }); });
    for (const o of c) await at(`room-${kind}-${o.piece}`, o.x, o.y);
    await at(`room-${kind}-corner`, 420, 420);
  }
  await b.close(); srv.close();
})();
