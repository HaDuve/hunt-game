// Several hunters on one ladder (onLadder.ts): they line up at the foot and climb one after another, you turn round halfway.
// node ladderline.cjs <webDir> <outDir> <tag> [storeys] [zoom]
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, tag, storeys = 5, zoom = 2] = process.argv.slice(2);
(async () => {
  const srv = await serve(dir), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await (await b.newContext({ viewport: { width: 900, height: 900 } })).newPage(); p.on('pageerror', (e) => console.log('ERR', e.message));
  const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms);
  await p.goto(srv.url); await p.waitForFunction(() => window.__game, null, { timeout: 30000 }); await wait(1000);
  await G(() => window.__game.introDone()); await wait(500); await G(() => window.__game.skipLineup()); await wait(500); await G(() => window.__game.breakoutSkip());
  for (let i = 0; i < 40 && !(await G(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; })); i++) await wait(300);
  const l = await G(([storeys, zoom]) => {
    const g = window.__game, s = g.s, r = s.runner; let best = null;
    for (let i = 0; i < window.__city.length; i++) { const R = window.__roofs({ ...s, d: i }); for (const l of R.ladders) { const h = R.h[l.cell.y * R.CW + l.cell.x], k = Math.abs(h - storeys) + (l.face === 'S' ? 0 : 0.6); if (!best || k < best.k) best = { k, d: i, l, h }; } }
    s.d = best.d; const l = best.l, gr = window.__city[s.d].grid;
    g.closeControls?.(); g.skipTips(); g.tip = null; s.ping.next = 1e9; s.leads = []; s.rivals = []; g.cues.dayPending = 0; s.t = Math.floor(s.t / 1440) * 1440 + 13 * 60;
    for (const n of s.npcs) if (n) { n.pos = { x: 2, y: 2 }; n.path = []; }
    Object.assign(r, { current: null, idle: null, queue: [], path: [], pos: { ...l.top }, z: 1, needs: { hunger: 90, thirst: 90, energy: 90 } });
    s.hunters = s.hunters.slice(0, 3); s.hunters.forEach((h, i) => { h.district = s.d; h.climb = null; h.via = null; h.z = 0; h.pos = gr.nearestWalkable({ x: l.foot.x + [-5, 6, -9][i], y: l.foot.y + 2 }); h.path = []; });
    // Nobody lays hands on you: this is about how they come up.
    window.__keep = () => { for (const h of s.hunters) { h.reelUntil = s.t + 9; h.mode = 'chase'; h.target = { ...l.top }; h.tz = 1; h.chaseUntil = h.giveUpAt = s.t + 99; h.blindUntil = 0; } };
    setInterval(window.__keep, 15); window.__keep();
    g.zoom = zoom; g.setSpeed(1); return { ...l, h: best.h };
  }, [+storeys, +zoom]);
  const shots = [];
  for (let i = 0; i < 6; i++) { await wait(i ? 3300 : 1500); shots.push((await p.screenshot({ clip: { x: 200, y: 290, width: 500, height: 600 }, type: 'jpeg', quality: 88 })).toString('base64')); console.log(await G(() => { const s = window.__game.s; return s.hunters.map((h) => `${h.z ?? 0}${h.climb ? ' climbs ' + ((s.t - h.climb.t0) / (h.climb.until - h.climb.t0)).toFixed(2) : h.path.length ? ' walks' : ' stands'}`).join(' | '); })); }
  const sheet = await b.newPage(); await sheet.setViewportSize({ width: 1500, height: 1200 });
  await sheet.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(3,500px)">${shots.map((x) => `<img width=500 src="data:image/jpeg;base64,${x}">`).join('')}`);
  await sheet.screenshot({ path: `${out}/${tag}.jpg`, type: 'jpeg', quality: 86 });
  console.log(tag, `${l.h} storeys`);
  await b.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
