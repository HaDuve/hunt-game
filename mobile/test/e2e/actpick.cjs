// Which thing the action button takes (decision 288): up a ladder the cable, not the way back down; on a lawn the fountain,
// not the grass; and first of all what stands right in front of you: walk up to a bench with a loyal friend
// at your back, it is the bench; turn round, it is the friend. node actpick.cjs <webDir> <outDir>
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
  await G(() => { const n = window.__game.s.npcs.find((n) => n && !n.staff && !n.fixer); window.__friend = Object.assign(n, { id: 0, loyal: true, affinity: 3, informant: false, laundry: undefined, path: [], idleUntil: 1e9 }); });
  // The nearest tile of a lawn beside a fountain.
  const lawn = await G(() => { const gr = window.__city[window.__game.s.d].grid; for (const f of gr.cells('F')) for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (gr.rows[f.y + y]?.[f.x + x] === 'P') return { x: (f.x + x) * 8 + 4, y: (f.y + y) * 8 + 4 }; return null; });
  if (lawn) { await stand(lawn); await shoot('lawn'); } else console.log('no lawn beside a fountain here');
  // A bench walked up to with the stick held at it, a loyal friend two tiles behind you; then turned round to the friend.
  const bench = await G(() => { const g = window.__game, gr = window.__city[g.s.d].grid; const b = gr.cells('B')[0]; return b && { x: b.x * 8 + 4, y: b.y * 8 + 4 }; });
  const push = async (at, sign, ms) => { for (let t = 0; t < ms; t += 50) { await G(([at, sign]) => { const g = window.__game, v = g.view, X = (at.x + 0.5) / 8, Y = (at.y + 0.5) / 8, me = g.meOnScreen(), x = v.w / 2 + (X - Y - (v.cam.x - v.cam.y)) * v.tw / 2 - me.x, y = v.cy + (X + Y - (v.cam.x + v.cam.y)) * v.tw / 4 - me.y, m = Math.hypot(x, y); g.s.hunters = []; if (m > v.tw * 0.28 || sign < 0) g.steer(sign * x / m, sign * y / m, false); }, [at, sign]); await wait(50); } await G(() => window.__game.steer(0, 0)); };
  if (bench) {
    await stand({ x: bench.x, y: bench.y + 6 }); await wait(1500);
    await push(bench, 1, 1500);
    await G((b) => { const g = window.__game, s = g.s, me = s.runner.pos, x = me.x - b.x, y = me.y - b.y, m = Math.hypot(x, y) || 1; window.__friend.pos = window.__city[s.d].grid.nearestWalkable({ x: me.x + (x / m) * 3, y: me.y + (y / m) * 3 }); s.npcs = [window.__friend]; }, bench);
    await shoot('front');
    await push(bench, -1, 100); await shoot('turned');
  } else console.log('no bench here');
  const ladders = await G(() => window.__game.objectsHere().filter((o) => o.spot === 'ladder').map((o) => ({ spot: o.spot, p: o.p, dest: o.dest })));
  for (const ref of ladders) {
    await stand(ref.p);
    await G((ref) => window.__game.take({ kind: 'spot', spot: 'ladder', p: ref.p, ref }), ref);
    for (let i = 0; i < 60 && !(await G(() => { const r = window.__game.s.runner; if (r.current) r.current.left = Math.min(r.current.left, 0.2); return r.z; })); i++) await wait(100);
    if (await G(() => window.__game.actTargets().some((x) => x.spot === 'cable'))) { await shoot('roof'); break; }
  }
  await b.close(); srv.close();
})();
