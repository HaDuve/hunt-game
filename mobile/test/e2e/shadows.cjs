// The shadows on the ground up close: you, two hunters and a few passers-by on open ground, morning to night. A shadow is one soft
// dark patch; a line round it means that something wrote over the scene's alpha, where the comic ink keeps its numbers (post3d.ts INK).
// node shadows.cjs <webDir> <outDir> [label] [w] [h] [dpr] [seed]   (the same seed gives the same street on two builds)
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, label = 'desk', W = 900, H = 640, dpr = 2, SEED = 7] = process.argv.slice(2);
(async () => {
  const srv = await serve(dir), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await (await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: +dpr, hasTouch: +W < 600, isMobile: +W < 600 })).newPage();
  await p.addInitScript((q) => { let a = q >>> 0; Math.random = () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }, +SEED);
  p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(m.type(), m.text().slice(0, 300)); });
  const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms);
  await p.goto(srv.url); await p.waitForFunction(() => window.__game, null, { timeout: 30000 }); await wait(1000);
  await G((q) => { const g = window.__game; g.runSeed = q; g.loadRun(q, g.setup); }, +SEED);
  await G(() => window.__game.introDone()); await wait(400); await G(() => window.__game.skipLineup()); await wait(400); await G(() => window.__game.breakoutSkip());
  for (let i = 0; i < 40 && !(await G(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; })); i++) await wait(300);
  await G(() => { const g = window.__game; g.closeControls(); g.skipTips(); g.tip = null; g.tipsOff = true; });
  // The most open lawn of Riverside, the district with the big parks.
  await G(() => {
    const g = window.__game, s = g.s, r = s.runner; s.d = Math.max(0, window.__city.findIndex((d) => d.key === 'riverside')); s.npcs = s.people[s.d]; const gr = window.__city[s.d].grid; let best = -1, at = r.pos;
    for (let y = 12; y < gr.H - 12; y += 2) for (let x = 12; x < gr.W - 12; x += 2) {
      let n = 0; for (let j = -10; j <= 10; j += 2) for (let i = -10; i <= 10; i += 2) { const c = gr.rows[Math.floor((y + j) / 8)]?.[Math.floor((x + i) / 8)]; if (gr.walkable({ x: x + i, y: y + j })) n += c === 'P' ? 3 : 1; }
      if (n > best) { best = n; at = { x, y }; }
    }
    Object.assign(r, { pos: { ...at }, path: [], queue: [], current: null });
  });
  for (const hour of [8, 13, 18, 23]) {
    await G((hour) => {
      const g = window.__game, s = g.s, r = s.runner, at = (x, y) => ({ x: r.pos.x + x, y: r.pos.y + y });
      s.ping.next = 1e9; s.leads = []; s.wanted = 0; s.t = Math.floor(s.t / 1440) * 1440 + hour * 60; g.setSpeed(0); g.near = 0.7;
      g.cues.dayCard = null; g.cues.dayPending = null;
      s.hunters.forEach((h, i) => { h.district = s.d; h.pos = i < 2 ? at([-9, 9][i], [-3, 3][i]) : { x: 2, y: 2 }; h.path = []; h.mode = 'patrol'; h.target = null; h.suspicion = 0; h.blindUntil = 1e9; });
      s.npcs.filter((n) => n.district === s.d).forEach((n, i) => { n.path = []; n.moving = false; n.pos = i < 3 ? at([3, -4, 9][i], [-9, 6, -6][i]) : { x: 1, y: 1 + (i % 9) }; });
    }, hour);
    await wait(2500); await p.screenshot({ path: `${out}/${label}-${String(hour).padStart(2, '0')}.png` });
  }
  await b.close(); srv.close?.();
})().catch((e) => { console.error(e); process.exit(1); });
