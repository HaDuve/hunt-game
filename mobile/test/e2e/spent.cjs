// The grey tip on things you used up (decision 315): a notice board, a booth and a fountain under the mouse, and the board before a
// finger's hero. node spent.cjs <webDir> <outDir>
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out] = process.argv.slice(2);
(async () => {
  const srv = await serve(dir), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const run = async (name, ctx, locale) => {
    const p = await (await b.newContext({ deviceScaleFactor: 2, locale, ...ctx })).newPage(); p.on('pageerror', (e) => console.log('ERR', e.message));
    const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms);
    await p.goto(srv.url); await p.waitForFunction(() => window.__game, null, { timeout: 30000 }); await wait(800);
    await G(() => window.__game.introDone()); await wait(400); await G(() => window.__game.skipLineup()); await wait(400); await G(() => window.__game.breakoutSkip());
    for (let i = 0; i < 40 && !(await G(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; })); i++) await wait(300);
    for (const kind of ['N', 'T', 'F']) {
      // Beside it, used up: the board read, the fake tip made two hours ago, no thirst.
      const at = await G((kind) => {
        const g = window.__game, s = g.s, r = s.runner, gr = window.__city[s.d].grid, c = gr.cells(kind)[0];
        if (!c) return null;
        g.closeControls(); g.skipTips(); g.tip = null; g.lvl = null; if (s.rpg) s.rpg.picks = 0; s.hunters = []; s.npcs = []; s.flow = null; s.ping.next = 1e9;
        s.t = Math.floor(s.t / 1440) * 1440 + 780; s.cooldown.tip = s.t + 60; s.used[`jack@${s.d}:${c.x},${c.y}`] = s.t + 300; s.used[`rumour@read@${s.d}:${c.x},${c.y}`] = 1;
        s.clues = s.clues.map((q) => ({ ...q, d: (s.d + 1) % 5, known: false }));
        const p = { x: c.x * 8 + 4, y: c.y * 8 + 4 };
        Object.assign(r, { z: 0, queue: [], path: [], current: null, idle: null, needs: { hunger: 95, thirst: 95, energy: 95 }, pos: gr.nearestWalkable({ x: p.x, y: p.y + 3 }) });
        const d = Math.hypot(p.x - r.pos.x, p.y - r.pos.y) || 1; g.look(); g.setSpeed(0);
        return { p, face: { x: (p.x - r.pos.x) / d, y: (p.y - r.pos.y) / d } };
      }, kind);
      if (!at) { console.log(name, kind, 'not here'); continue; }
      await wait(2500);
      await G((f) => { window.__game.face = f; window.__game.tip = null; }, at.face);
      const pt = await G((p) => { const g = window.__game, o = g.objectsHere().find((q) => Math.hypot(q.p.x - p.x, q.p.y - p.y) < 3), q = g.shapeOf({ spot: o.spot, p: o.p }).flat(), m = (k) => (Math.min(...q.map((v) => v[k])) + Math.max(...q.map((v) => v[k]))) / 2; return { x: m('x'), y: m('y') }; }, at.p);
      if (!ctx.hasTouch) { await p.mouse.move(pt.x - 2, pt.y); await p.mouse.move(pt.x, pt.y); } else await p.touchscreen.tap(pt.x, pt.y);
      await wait(1200);
      console.log(name, kind, '·', await G(() => { const m = window.__game.shown(); return m && `${m.step.word} | ${(m.step.notes ?? []).map((n) => n.text)} | on ${m.on?.spot} ${m.hover ? 'hover' : ''} ${m.step.tells ? 'tells' : 'STEP'}`; }));
      await p.screenshot({ path: `${out}/${name}-${kind}.png` });
    }
    await p.close();
  };
  await Promise.all([run('desktop', { viewport: { width: 1280, height: 800 } }, 'en-US'), run('phone', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, 'de-DE')]);
  await b.close(); srv.close();
})();
