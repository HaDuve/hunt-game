// What you see of the hunters from inside a dumpster at night (decision 318): three with their flashlights on, close by.
// Lid down there must be no beam and no red mark; peeking, of every beam the part inside the view, also of a hunter who stands outside it.
// node lidlights.cjs <webDir> <outDir> [label] [w] [h] [dpr] [seed]   (the same seed gives the same street on two builds)
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, label = 'after', W = 900, H = 640, dpr = 2, SEED = 7] = process.argv.slice(2);
(async () => {
  const srv = await serve(dir), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await (await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: +dpr, hasTouch: +W < 600, isMobile: +W < 600 })).newPage();
  await p.addInitScript((q) => { let a = q >>> 0; Math.random = () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }, +SEED);
  p.on('pageerror', (e) => { console.log('ERR', e.message); process.exitCode = 1; });
  const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms);
  await p.goto(srv.url); await p.waitForFunction(() => window.__game, null, { timeout: 60000 }); await wait(1000);
  await G((q) => { const g = window.__game; g.runSeed = q; g.loadRun(q, g.setup); }, +SEED);
  await G(() => window.__game.introDone()); await wait(400); await G(() => window.__game.skipLineup()); await wait(400); await G(() => window.__game.breakoutSkip());
  for (let i = 0; i < 60 && !(await G(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; })); i++) await wait(500);
  await G(() => { const g = window.__game; g.closeControls(); g.skipTips(); g.tip = null; g.tipsOff = true; });
  /** Under the lid of the dumpster with the most open street round it, peeking over edge `peek` (null: lid down). Time stands still. */
  const stage = (peek) => G((peek) => {
    const g = window.__game, s = g.s, r = s.runner; s.d = Math.max(0, window.__city.findIndex((d) => d.key === 'harbor')); s.npcs = s.people[s.d];
    const gr = window.__city[s.d].grid, rows = gr.rows;
    let best = null;
    for (let y = 2; y < rows.length - 2; y++) for (let x = 2; x < rows[0].length - 2; x++) {
      if (rows[y][x] !== 'b') continue;
      const at = { x: x * 8 + 4, y: y * 8 + 4 }; let n = 0;
      for (let j = -12; j <= 12; j += 2) for (let i = -12; i <= 12; i += 2) if (gr.walkable({ x: at.x + i, y: at.y + j })) n += i > 0 ? 2 : 1;
      if (!best || n > best.n) best = { n, at };
    }
    const at = best.at;
    g.setSpeed(0); g.near = 0.7; g.cues.dayCard = null; g.cues.dayPending = null;
    s.ping.next = 1e9; s.leads = []; s.wanted = 0; s.t = Math.floor(s.t / 1440) * 1440 + 23 * 60;
    Object.assign(r, { pos: { ...at }, bin: { ...at }, hiding: true, peek, path: [], queue: [], current: null });
    s.hunters.forEach((h, i) => {
      const q = [[10, 1, 0.9], [-9, 5, 1.6], [1, -10, 0.3]][i];
      Object.assign(h, { district: s.d, pos: q ? gr.nearestWalkable({ x: at.x + q[0], y: at.y + q[1] }) : { x: 2, y: 2 }, path: [], mode: 'patrol', target: null, suspicion: 0, blindUntil: 1e9, torch: !!q, torchUntil: 1e9, heading: q ? q[2] : 0 });
    });
    return s.hunters.filter((h) => Math.hypot(h.pos.x - at.x, h.pos.y - at.y) <= 12).length;
  }, peek);
  for (const [name, peek] of [['1-lid-down', null], ['2-peek', 0]]) {
    // The lid needs running time to lift; then everybody goes back to their places and time stands still again.
    await stage(peek); if (peek !== null) { await G(() => window.__game.setSpeed(1)); await wait(2500); }
    const near = await stage(peek); await wait(3500);
    await p.screenshot({ path: `${out}/${label}-${name}.png` });
    console.log(name, 'hunters within 12 tiles:', near, JSON.stringify(await G(() => { const r = window.__game.s.runner; return { hiding: r.hiding, peek: r.peek }; })));
  }
  await b.close(); srv.close?.();
})().catch((e) => { console.error(e); process.exit(1); });
