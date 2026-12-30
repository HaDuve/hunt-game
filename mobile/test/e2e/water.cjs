// Water up close: puddles that mirror the houses, signs and people behind them, and a fountain that mirrors its bowl.
// node water.cjs <webDir> <outDir> [label] [w] [h] [dpr] [shots]   (the same street on two builds; shots: night,rain,dawn,fountain,pan)
const { chromium } = require('playwright');
const path = require('path'), { buildSync } = require('esbuild');
const serve = require('./serve.cjs');
const [dir, out, label = 'desk', W = 1100, H = 720, dpr = 1, SHOTS = 'night,rain,dawn,fountain', SEED = 7] = process.argv.slice(2);
// Where the puddles are: the game's own rule (puddles.ts), handed to the page as text.
const RULE = buildSync({ entryPoints: [path.join(__dirname, '../../../src/survival/puddles.ts')], bundle: true, write: false, format: 'iife', globalName: '__puddles' }).outputFiles[0].text;
(async () => {
  const srv = await serve(dir), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await (await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: +dpr, hasTouch: +W < 600, isMobile: +W < 600 })).newPage();
  await p.addInitScript((q) => { let a = q >>> 0; Math.random = () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }, +SEED);
  p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warning') && !/ReadPixels|cannot be cloned/.test(m.text())) console.log(m.type(), m.text().slice(0, 600)); });
  const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms);
  await p.goto(srv.url); await p.waitForFunction(() => window.__game, null, { timeout: 30000 }); await p.evaluate(`${RULE}; window.__puddles = __puddles`); await wait(800);
  await G((q) => { const g = window.__game; g.runSeed = q; g.loadRun(q, g.setup); g.introDone(); }, +SEED); await wait(300); await G(() => window.__game.skipLineup()); await wait(300); await G(() => window.__game.breakoutSkip());
  for (let i = 0; i < 40 && !(await G(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; })); i++) await wait(300);
  await G(() => { const g = window.__game; g.closeControls(); g.skipTips(); g.tip = null; g.tipsOff = true; });
  const SET = { night: ['downtown', 23, null, 'street'], rain: ['downtown', 13, 1, 'street'], dawn: ['oldtown', 11, 0.5, 'street'], fountain: ['riverside', 13, 0, 'fountain'], fountnight: ['riverside', 23, null, 'fountain'], pan: ['downtown', 23, null, 'street'] };
  for (const shot of SHOTS.split(',')) {
    const [key, hour, wet, spot] = SET[shot];
    const at = await G(({ key, hour, wet, spot }) => {
      const g = window.__game, s = g.s, r = s.runner, P = window.__puddles; s.d = Math.max(0, window.__city.findIndex((d) => d.key === key)); s.npcs = s.people[s.d]; const gr = window.__city[s.d].grid, cell = (x, y) => gr.rows[y]?.[x] ?? '#'; let best = -1, at = r.pos;
      for (let y = 5; y < gr.CH - 4; y++) for (let x = 5; x < gr.CW - 4; x++) {
        if (!gr.walkable({ x: x * 8 + 4, y: y * 8 + 4 })) continue;
        let n = 0;
        // Water just in front of a house front (houses lie up the screen: smaller x and y).
        if (spot === 'fountain') { for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (cell(x + i, y + j) === 'F') n += 9 - Math.hypot(i + 1, j + 1); }
        else for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (cell(x + i, y + j) === '.' && (cell(x + i - 1, y + j) === '#' || cell(x + i, y + j - 1) === '#')) for (let q = 0; q < 16; q++) if (P.puddleDepth(x + i + (q % 4) / 4 + 0.12, y + j + Math.floor(q / 4) / 4 + 0.12, 0) > 1 - P.PUDDLES * 0.75) n++;
        if (n > best) { best = n; at = { x: x * 8 + 4, y: y * 8 + 4 }; }
      }
      Object.assign(r, { pos: { ...at }, path: [], queue: [], current: null });
      const off = (x, y) => ({ x: r.pos.x + x, y: r.pos.y + y });
      s.ping.next = 1e9; s.leads = []; s.wanted = 0; s.t = Math.floor(s.t / 1440) * 1440 + hour * 60; g.setSpeed(0); g.near = 0.7; g.cues.dayCard = null; g.cues.dayPending = null; window.__weather(wet);
      s.hunters.forEach((h, i) => { h.district = s.d; h.pos = i < 1 ? off(-9, 3) : { x: 2, y: 2 }; h.path = []; h.mode = 'patrol'; h.target = null; h.suspicion = 0; h.blindUntil = 1e9; });
      s.npcs.filter((n) => n.district === s.d).forEach((n, i) => { n.path = []; n.moving = false; n.pos = i < 3 ? off([3, -4, 9][i], [-9, 6, -6][i]) : { x: 1, y: 1 + (i % 9) }; });
      return { key, x: at.x, y: at.y, best };
    }, { key, hour, wet, spot });
    await wait(3500);
    if (shot === 'pan') { for (let i = 0; i < 3; i++) { await G((i) => { const r = window.__game.s.runner; r.pos.x += 3; }, i); await p.screenshot({ path: `${out}/${label}-pan${i}.png` }); } continue; }
    await p.screenshot({ path: `${out}/${label}-${shot}.png` }); console.log(label, shot, JSON.stringify(at));
  }
  await b.close(); srv.close?.();
})().catch((e) => { console.error(e); process.exit(1); });
