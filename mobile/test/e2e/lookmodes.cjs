// The sign on what you look at, in every way to play, each driven by its own real input: the hero is set down 11 tiles from a
// fountain with his back to it, pushes toward it (stick, keys, thumb, a tap on the ground), and the sign has to come up, first
// walking, then standing. The mouse points at it instead. node lookmodes.cjs <webDir> <outDir>
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, only] = process.argv.slice(2);
const PAD = (id) => { const pad = { id, index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  window.__pad = { on: false, pad }; navigator.getGamepads = () => (window.__pad.on ? [pad] : []); };
const desk = { viewport: { width: 800, height: 600 }, deviceScaleFactor: 2 }, phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };
(async () => {
  const srv = await serve(dir), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), fails = [];
  const check = (ok, what) => { console.log(ok ? 'ok  ' : 'FAIL', what); if (!ok) fails.push(what); };
  const one = async (name, mode, ctx, { pad, controls = 'tap', go, stop, act }) => {
    if (only && only !== name) return;
    const c = await b.newContext(ctx);
    await c.addInitScript(() => { let x = 12345; Math.random = () => ((x = (x * 16807) % 2147483647) / 2147483647); });
    // Software 3D: a few frames a second are enough here, and leave room for the input.
    await c.addInitScript(() => { window.requestAnimationFrame = (f) => setTimeout(() => f(performance.now()), 60); window.cancelAnimationFrame = clearTimeout; });
    if (pad) await c.addInitScript(PAD, pad);
    await c.addInitScript((controls) => localStorage.setItem('survive.settings', JSON.stringify({ controls, lang: 'en' })), controls);
    const p = await c.newPage(); p.on('pageerror', (e) => { console.log('ERR', name, e.message); fails.push(e.message); });
    const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms);
    await p.goto(srv.url); await p.waitForFunction(() => window.__game, null, { timeout: 40000 }); await wait(1000);
    await G(() => window.__game.introDone()); await wait(500); await G(() => window.__game.skipLineup()); await wait(500); await G(() => window.__game.breakoutSkip());
    for (let i = 0; i < 60 && !(await G(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; })); i++) await wait(300);
    const at = await G(() => { const g = window.__game, s = g.s, r = s.runner; g.closeControls(); g.skipTips(); g.tip = null; g.lvl = null; if (s.rpg) s.rpg.picks = 0;
      window.__quiet = setInterval(() => { s.hunters = []; s.npcs = []; s.walkers = []; s.ping.next = 1e9; g.tip = null; }, 30); s.hunters = []; s.npcs = []; s.walkers = []; s.clues = []; s.rivals = []; s.flow = null; if (s.traffic) s.traffic.cars = [];
      s.t = Math.floor(s.t / 1440) * 1440 + 780; Object.assign(r, { z: 0, queue: [], path: [], current: null, idle: null, needs: { hunger: 90, thirst: 50, energy: 60 } });
      for (const D of window.__city.keys()) { s.d = D; const gr = window.__city[D].grid;
        for (const o of g.objectsHere().filter((q) => q.spot === 'fountain')) for (const x of [o.p.x, o.p.x - 2, o.p.x + 2]) { const q = { x: Math.round(x), y: Math.round(o.p.y) + 14 };
          if (![0, 1, 2, 3, 4, 5].every((k) => gr.walkable({ x: q.x, y: q.y - k })) || gr.cellAt(q) !== '.') continue;
          r.pos = q; g.face = { x: 0, y: -1 }; if (g.lookTargets()[0]?.spot !== 'fountain' || g.actTargets().length) continue;
          g.face = { x: 0, y: 1 }; return { me: q, o: o.p }; } }
      return null; });
    if (!at) { check(false, `${name}: no fountain to look at`); await c.close(); return; }
    await wait(3000);
    /** A tile on screen. */
    const spot = (q) => G((q) => { const g = window.__game, a = g.cellOnScreen(q); return { x: a.x, y: a.y }; }, q);
    const state = () => G(() => { const g = window.__game, m = g.shown(); return { mode: g.controlMode, on: m?.on?.spot ?? null, far: !!m?.far, full: !!m && g.pillFull(m), d: Math.round(Math.hypot(g.s.runner.pos.x - (m?.on?.p?.x ?? 0), g.s.runner.pos.y - (m?.on?.p?.y ?? 0))) }; });
    await go({ p, G, wait, spot, at });
    let s = await state(); for (let i = 0; i < 30 && s.on !== 'fountain'; i++) { await wait(100); s = await state(); }
    await p.screenshot({ path: `${out}/${name}-1.png` }); check(s.on === 'fountain' && s.mode === mode, `${name}: on the way, sign on ${s.on}, ${s.d} tiles off, mode ${s.mode}`);
    if (stop) { await stop({ p, G, wait }); await wait(2500); s = await state(); await p.screenshot({ path: `${out}/${name}-2.png` }); check(s.on === 'fountain' && s.full, `${name}: standing, sign with words on ${s.on}, ${s.d} tiles off`); }
    await act({ p, G, wait, spot, at }); await wait(900);
    check(await G(() => { const m = window.__game.mark(); return m?.on?.spot === 'fountain' && (!!m.going || m.progress !== null); }), `${name}: its button sends him there`);
    await p.screenshot({ path: `${out}/${name}-3.png` });
    await c.close();
  };
  const stick = { go: async ({ G, wait }) => { await G(() => { const { pad } = window.__pad; window.__pad.on = true; pad.axes[0] = 0.89; pad.axes[1] = -0.45; }); await wait(700); }, stop: ({ G }) => G(() => { window.__pad.pad.axes[0] = window.__pad.pad.axes[1] = 0; }),
    act: async ({ G, wait }) => { await G(() => { window.__pad.pad.buttons[0] = { pressed: true, value: 1 }; }); await wait(400); await G(() => { window.__pad.pad.buttons[0] = { pressed: false, value: 0 }; }); } };
  let cdp = null; const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  const jobs = [
    () => one('xbox', 'controller', desk, { ...stick, pad: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)' }),
    () => one('playstation', 'controller', desk, { ...stick, pad: 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)' }),
    () => one('keyboard', 'keyboard', desk, { go: async ({ p, wait }) => { await p.keyboard.down('d'); await p.keyboard.down('w'); await wait(700); }, stop: async ({ p }) => { await p.keyboard.up('d'); await p.keyboard.up('w'); }, act: async ({ p, wait }) => { await p.keyboard.down('e'); await wait(400); await p.keyboard.up('e'); } }),
    () => one('thumbs', 'twinstick', phone, { controls: 'thumbs', go: async ({ p, wait }) => { cdp = await p.context().newCDPSession(p); await touch('touchStart', [{ x: 90, y: 640 }]); await touch('touchMove', [{ x: 110, y: 630 }]); await touch('touchMove', [{ x: 140, y: 615 }]); await wait(700); }, stop: () => touch('touchEnd', []), act: async ({ p }) => { await p.touchscreen.tap(300, 660); } }),
    () => one('tap', 'mouse', phone, { go: async ({ p, wait, spot, at }) => { const q = await spot({ x: at.me.x, y: at.me.y - 4 }); await p.touchscreen.tap(q.x, q.y); await wait(500); }, stop: async ({ wait }) => wait(1500), act: async ({ p, G }) => { const b = await G(() => window.__game.view.pill); await p.touchscreen.tap(b.x + b.w / 2, b.y + b.h / 2); } }),
    () => one('mouse', 'mouse', desk, { go: async ({ p, wait, spot, at }) => { const q = await spot(at.o); await p.mouse.move(q.x - 40, q.y - 30); await p.mouse.move(q.x, q.y - 12, { steps: 5 }); await wait(900); }, act: async ({ p, spot, at }) => { const q = await spot(at.o); await p.mouse.click(q.x, q.y - 12, { button: 'right' }); } }),
  ];
  for (const f of jobs) await f();
  await b.close(); srv.close();
  if (fails.length) { console.log(`${fails.length} failed`); process.exit(1); }
})();
