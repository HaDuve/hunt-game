// Which thing the action button takes without a mouse: the one right before the hero's face. On a lawn the grass, walked up
// to its fountain the fountain; at a bench the bench, with your back to it not; up a ladder nothing until you walk to the
// cable. node actpick.cjs <webDir> <outDir>
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out] = process.argv.slice(2);
(async () => {
  const srv = await serve(dir), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true })).newPage(); p.on('pageerror', (e) => console.log('ERR', e.message));
  const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms);
  await p.goto(srv.url); await p.waitForFunction(() => window.__game, null, { timeout: 30000 }); await wait(1000);
  await G(() => window.__game.introDone()); await wait(500); await G(() => window.__game.skipLineup()); await wait(500); await G(() => window.__game.breakoutSkip());
  for (let i = 0; i < 40 && !(await G(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; })); i++) await wait(300);
  /** Alone on the street at one in the afternoon, `at` a tile, thirsty. */
  const stand = (at) => G((at) => { const g = window.__game, s = g.s, r = s.runner; g.closeControls(); g.skipTips(); g.tip = null; g.lvl = null; if (s.rpg) s.rpg.picks = 0; s.hunters = []; s.npcs = []; s.clues = []; s.flow = null; s.ping.next = 1e9;
    s.t = Math.floor(s.t / 1440) * 1440 + 780; Object.assign(r, { z: 0, queue: [], path: [], current: null, idle: null, needs: { hunger: 90, thirst: 30, energy: 30 } }); if (at) r.pos = window.__city[s.d].grid.nearestWalkable(at); }, at);
  const shoot = async (name) => { await wait(2500); await p.screenshot({ path: `${out}/${name}.png` }); console.log(name, '·', await G(() => { const g = window.__game, m = g.shown(); return `${m?.step.word} · in reach: ${g.actTargets().map((x) => `${x.spot ?? x.kind} ${x.d.toFixed(1)}`).join(', ')}`; })); };
  // The nearest tile of a lawn beside a fountain.
  const lawn = await G(() => { const gr = window.__city[window.__game.s.d].grid; for (const f of gr.cells('F')) for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (gr.rows[f.y + y]?.[f.x + x] === 'P') return { x: (f.x + x) * 8 + 4, y: (f.y + y) * 8 + 4, f: { x: f.x * 8 + 4, y: f.y * 8 + 4 } }; return null; });
  // A bench walked up to with the stick held at it; then turned away from it.
  const bench = await G(() => { const g = window.__game, gr = window.__city[g.s.d].grid; const b = gr.cells('B')[0]; return b && { x: b.x * 8 + 4, y: b.y * 8 + 4 }; });
  /** Holds the stick toward tile `at` (`sign` -1: away from it) for `ms`, or until the hero is a tile from it. */
  const push = async (at, sign, ms) => { for (let t = 0; t < ms; t += 50) { await G(([at, sign, first]) => { const g = window.__game, me = g.s.runner.pos, dx = at.x - me.x, dy = at.y - me.y, x = (dx - dy) / 2, y = (dx + dy) / 4, m = Math.hypot(x, y) || 1; g.s.hunters = []; if (first || Math.hypot(dx, dy) > 1.2 || sign < 0) g.steer((sign * x) / m, (sign * y) / m, false); }, [at, sign, !t]); await wait(50); } await G(() => window.__game.steer(0, 0)); };
  if (lawn) { await stand(lawn); await shoot('lawn'); await push(lawn.f, 1, 2000); await shoot('fountain'); } else console.log('no lawn beside a fountain here');
  if (bench) {
    await stand({ x: bench.x, y: bench.y + 6 }); await wait(1500);
    await push(bench, 1, 1500);
    await shoot('front');
    await push(bench, -1, 100); await shoot('turned');
  } else console.log('no bench here');
  const ladders = await G(() => window.__game.objectsHere().filter((o) => o.spot === 'ladder').map((o) => ({ spot: o.spot, p: o.p, dest: o.dest })));
  for (const ref of ladders) {
    await stand(ref.p);
    await G((ref) => window.__game.take({ kind: 'spot', spot: 'ladder', p: ref.p, ref }), ref);
    for (let i = 0; i < 60 && !(await G(() => { const r = window.__game.s.runner; if (r.current) r.current.left = Math.min(r.current.left, 0.2); return r.z; })); i++) await wait(100);
    const cable = await G(() => { const g = window.__game, me = g.s.runner.pos, o = g.s.runner.z && g.objectsHere().find((o) => o.spot === 'cable' && Math.hypot(o.p.x - me.x, o.p.y - me.y) < 14); return o ? o.p : null; });
    if (cable) { await shoot('roof'); await push(cable, 1, 2500); await shoot('cable'); break; }
  }
  await b.close(); srv.close();
})();
