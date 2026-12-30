// What you look at from further off has the sign, without a mouse: a thing up to 20 tiles down the street that the hero faces.
// Portrait, a low landscape screen and a desktop on the keyboard; then Act, and he walks there.
// node lookpick.cjs <webDir> <outDir>
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out] = process.argv.slice(2);
(async () => {
  const srv = await serve(dir), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), fails = [];
  const check = (ok, what) => { console.log(ok ? 'ok  ' : 'FAIL', what); if (!ok) fails.push(what); };
  const one = async (name, ctx) => {
    const p = await (await b.newContext(ctx)).newPage(); p.on('pageerror', (e) => { console.log('ERR', e.message); fails.push(e.message); });
    const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms);
    await p.goto(srv.url); await p.waitForFunction(() => window.__game, null, { timeout: 30000 }); await wait(1000);
    await G(() => window.__game.introDone()); await wait(500); await G(() => window.__game.skipLineup()); await wait(500); await G(() => window.__game.breakoutSkip());
    for (let i = 0; i < 40 && !(await G(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; })); i++) await wait(300);
    /** Alone at one in the afternoon, `far` tiles from something usable that he faces. */
    const at = await G(() => { const g = window.__game, s = g.s, r = s.runner, gr = window.__city[s.d].grid; g.closeControls(); g.skipTips(); g.tip = null; g.lvl = null; if (s.rpg) s.rpg.picks = 0;
      window.__quiet = setInterval(() => { s.hunters = []; s.npcs = []; s.walkers = []; s.ping.next = 1e9; g.tip = null; }, 30); s.hunters = []; s.npcs = []; s.walkers = []; s.clues = []; s.rivals = []; s.flow = null;
      s.t = Math.floor(s.t / 1440) * 1440 + 780; Object.assign(r, { z: 0, queue: [], path: [], current: null, idle: null, needs: { hunger: 90, thirst: 50, energy: 60 } }); g.hover(null);
      for (const spot of ['fountain', 'phone', 'bench', 'bin']) for (const o of g.objectsHere().filter((q) => q.spot === spot)) for (const f of [{ x: 0, y: -1 }, { x: -1, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }]) for (const d of [13, 10]) {
        const q = { x: Math.round(o.p.x - f.x * d), y: Math.round(o.p.y - f.y * d) }; if (!gr.inBounds(q) || !gr.walkable(q) || gr.cellAt(q) !== '.') continue;
        r.pos = q; g.face = f; const L = g.lookTargets()[0]; if (L?.spot === spot && !g.actTargets().length) return { spot, d: L.d }; }
      return null; });
    if (!at) { check(false, `${name}: nothing to look at`); return; }
    await wait(3500);
    const m = await G(() => { const g = window.__game, m = g.shown(), a = m && g.markAt(m); return m && { far: !!m.far, spot: m.on?.spot, word: m.step.word, glow: g.glowsNow(g.frameNow).length, on: !!a && a.x >= 0 && a.x <= g.view.w }; });
    check(m?.far && m.spot === at.spot && m.glow > 0, `${name}: ${at.spot} ${at.d.toFixed(1)} tiles off has the sign (${m?.word}) and glows${m?.on ? '' : ', at the edge of the screen'}`);
    await p.screenshot({ path: `${out}/look-${name}.png` });
    await G(() => window.__game.act()); await wait(1200);
    check(await G(() => { const m = window.__game.mark(); return !!m && (m.going || m.progress !== null); }), `${name}: Act sends him there`);
    await p.screenshot({ path: `${out}/look-${name}-going.png` });
    await p.close();
  };
  const phone = { deviceScaleFactor: 2, hasTouch: true, isMobile: true };
  await Promise.all([one('portrait', { ...phone, viewport: { width: 390, height: 844 } }), one('landscape', { ...phone, viewport: { width: 844, height: 390 } }), one('desktop', { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 })]);
  await b.close(); srv.close();
  if (fails.length) { console.log(`${fails.length} failed`); process.exit(1); }
})();
