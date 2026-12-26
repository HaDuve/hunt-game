// Phone booth proof shots (booth.ts): you at the door of a booth, then a fake tip or a hack, frame by frame on a clock stepped by
// hand (so slow software GL still shows every beat), pasted into one strip per run.
// node booth.cjs <webDir> <outDir> [tip|jack|bolt] [day|night] [w] [h] [zoom]      bolt: walks off in the middle of the hack
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, what = 'tip', when = 'day', W = 390, H = 844, zoom = 2] = process.argv.slice(2);
(async () => {
  const srv = await serve(dir), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const phone = +W < 600, ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: 2, hasTouch: phone, isMobile: phone });
  await ctx.addInitScript((c) => {
    try { localStorage.setItem('survive.settings', JSON.stringify({ controls: c })); } catch { /* private mode */ }
    const now = performance.now.bind(performance), date = Date.now, raf = window.requestAnimationFrame.bind(window); let held = null, q = [], d0 = 0;
    performance.now = () => held ?? now(); Date.now = () => (held === null ? date() : d0 + held); window.requestAnimationFrame = (f) => (held === null ? raf((t) => (held === null ? f(t) : q.push(f))) : q.push(f));
    window.__hold = () => { held = now(); d0 = date() - held; };
    window.__step = (ms, n) => { for (let i = 0; i < n; i++) { held += ms; const l = q; q = []; for (const f of l) f(held); } };
  }, phone ? 'thumbs' : 'mouse');
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message));
  const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms);
  await p.goto(srv.url); await p.waitForFunction(() => window.__game, null, { timeout: 30000 }); await wait(1000);
  await G(() => window.__game.introDone()); await wait(500); await G(() => window.__game.skipLineup()); await wait(500); await G(() => window.__game.breakoutSkip());
  for (let i = 0; i < 40 && !(await G(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; })); i++) await wait(300);
  const verb = what === 'tip' ? 'tip' : 'jack';
  const c = await G(([when, zoom]) => {
    const g = window.__game, s = g.s, C = window.__city, r = s.runner, d = C[s.d].grid.cells('T').length ? s.d : C.findIndex((x) => x.grid.cells('T').length);
    if (d < 0) return null;
    s.d = d; const q = C[d].grid.cells('T')[0];
    g.closeControls(); g.skipTips(); g.tip = null; s.ping.next = 1e9; s.leads = []; s.wanted = 0; g.cues.dayPending = 0; s.t = Math.floor(s.t / 1440) * 1440 + (when === 'night' ? 23 : 13) * 60;
    for (const n of s.npcs) if (n && Math.hypot(n.pos.x - q.x * 8, n.pos.y - q.y * 8) < 24) n.pos = { x: 2, y: 2 };
    s.hunters.forEach((h) => { h.pos = { x: 2, y: 2 }; h.path = []; h.mode = 'patrol'; h.blindUntil = 1e9; h.district = d; });
    Object.assign(r, { current: null, idle: null, queue: [], path: [], pos: { x: q.x * 8 + 4, y: q.y * 8 + 7 }, needs: { hunger: 90, thirst: 90, energy: 90 } });
    g.zoom = zoom; g.setSpeed(1); return { x: q.x, y: q.y };
  }, [when, +zoom]);
  if (!c) { console.log('no booth in this city'); await b.close(); srv.close(); return; }
  await wait(1500);
  await G(() => window.__hold()); await wait(300);
  const go = () => G(([c, verb]) => { const s = window.__game.s, at = { x: c.x * 8 + 4, y: c.y * 8 + 7 }; s.runner.queue = [{ kind: 'spot', spot: 'phone', verb, dest: 1, at }]; s.flow = { key: `phone:${c.x},${c.y}`, done: [verb], danger: false, at }; }, [c, verb]);
  await go();
  const shots = [], clip = { x: W / 2 - 110, y: H / 2 - 235, width: 220, height: 290 }, name = `${out}/booth-${what}-${when}-${W}`;
  for (let i = 0; i < 15; i++) {
    if (what === 'bolt' && i === 8) await G(([c]) => { const s = window.__game.s; s.flow = null; s.runner.current = null; s.runner.queue = [{ kind: 'walk', to: { x: c.x * 8 + 14, y: c.y * 8 + 7 } }]; }, [c]);
    await G(() => window.__step(1000 / 30, 6));
    shots.push((await p.screenshot({ clip, type: 'jpeg', quality: 90 })).toString('base64'));
    if (i === 7) await p.screenshot({ path: `${name}-full.png` });
  }
  const sheet = await ctx.newPage(); await sheet.setViewportSize({ width: 1100, height: 870 });
  await sheet.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(5,220px)">${shots.map((s) => `<img width=220 src="data:image/jpeg;base64,${s}">`).join('')}`);
  await sheet.screenshot({ path: `${name}.jpg`, type: 'jpeg', quality: 88 });
  console.log(name); await b.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
