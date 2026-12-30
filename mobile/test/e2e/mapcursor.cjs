// The city map with a controller (decision 341): Ⓐ on a district puts a cursor there, the left stick moves it, Ⓐ sets the
// waypoint under it, Ⓑ cancels.
// node mapcursor.cjs <webDir> <outDir>   (SCALE=2 for pictures to show; ONLY=desktop runs one screen)
// Drives the built game with a fake Xbox pad on a desktop and a phone, one line per check; exits 1 if one fails.
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out] = process.argv.slice(2);
const A = 0, B = 1, UP = 12, RIGHT = 15;
const PAD = () => {
  const pad = { id: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', index: 0, connected: true, mapping: 'standard', timestamp: 0,
    axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
  window.__pad = { press(i, v) { pad.buttons[i] = { pressed: v, touched: v, value: v ? 1 : 0 }; }, stick(x, y) { pad.axes[0] = x; pad.axes[1] = y; } };
  navigator.getGamepads = () => [pad, null, null, null];
};
(async () => {
  const srv = await serve(dir), b = await chromium.launch();
  let bad = 0;
  const one = async (name, viewport) => {
    const check = (what, ok, got) => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', name, what, got === undefined ? '' : JSON.stringify(got)); };
    const ctx = await b.newContext({ viewport, deviceScaleFactor: Number(process.env.SCALE ?? 1) });
    await ctx.addInitScript(() => { try { localStorage.setItem('survive.settings', JSON.stringify({ controls: 'tap', ui: 1 })); } catch {} });
    await ctx.addInitScript(PAD);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => check('no page error', false, e.message));
    const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms);
    const shot = (n) => p.screenshot({ path: `${out}/mapcursor-${name}-${n}.png` });
    await p.goto(srv.url); await p.waitForFunction(() => window.__game, null, { timeout: 30000 }); await wait(1200);
    // Held for a number of the game's own frames, on the page itself: a slow machine holds no longer than a fast one.
    const hold = (on, off, n) => G(async ([on, off, n]) => {
      const frames = (n) => new Promise((r) => { let was = window.__game.last; const f = () => { if (window.__game.last !== was) { was = window.__game.last; n--; } if (n > 0) requestAnimationFrame(f); else r(); }; f(); });
      const run = (c) => window.__pad[c[0]](...c.slice(1));
      run(on); await frames(n); run(off); await frames(3);
    }, [on, off, n]);
    const press = (i, n = 1) => hold(['press', i, true], ['press', i, false], n), stick = (x, y, n) => hold(['stick', x, y], ['stick', 0, 0], n);
    const st = () => G(() => { const g = window.__game; return { map: g.mapOpen, aim: g.mapAim, pin: g.gpsPin && { d: g.gpsPin.d, x: g.gpsPin.at.x, y: g.gpsPin.at.y } }; });
    await G(() => { const g = window.__game; g.enter(); g.introDone(); }); await wait(500);
    await G(() => { const g = window.__game; if (g.screen === 'brief') g.deploy(); }); await wait(500);
    await G(() => { const g = window.__game; if (g.screen === 'deploy') g.skipLineup(); }); await wait(500);
    await G(() => { const g = window.__game; g.breakoutSkip(); g.closeControls(); g.skipTips(); g.tip = null; g.dayPending = null; }); await wait(2500);
    await G(() => { const g = window.__game; g.tip = null; g.s.hunters = []; g.s.ping.next = 1e9; });
    await press(UP); await wait(600);
    check('▲ opens the map', (await st()).map);
    // The ring starts on the ✕ or an icon: find a district by its spoken name.
    const onDistrict = () => G(() => [...document.querySelectorAll('[aria-label$=": set a waypoint"]')].findIndex((e) => getComputedStyle(e).outlineStyle === 'solid' && parseFloat(getComputedStyle(e).outlineWidth) >= 3));
    for (let i = 0; i < 12 && (await onDistrict()) < 0; i++) { await press([13, 14, 13, 15][i % 4]); await wait(120); }
    const d = await onDistrict();
    check('the ring reaches a district', d >= 0, d);
    await shot('1-district');
    await press(A); await wait(250);
    const a0 = (await st()).aim;
    check('Ⓐ puts the cursor in it and sets nothing yet', a0 && a0.d === d && a0.x === 0.5 && !(await st()).pin, a0);
    await stick(0.9, -0.55, 10); await wait(150);
    const a1 = (await st()).aim;
    check('the left stick moves it', a1 && a1.x > a0.x + 0.05 && a1.y < a0.y - 0.02, a1);
    await press(RIGHT, 6); const a2 = (await st()).aim;
    check('the d-pad moves it slower', a2 && a2.x > a1.x && a2.x - a1.x < 0.08, a2 && a2.x - a1.x);
    // The drawn cursor's centre against the district's own rectangle on screen.
    const off = await G((d) => { const c = document.querySelector('[data-testid=aim]').getBoundingClientRect(), r = document.querySelectorAll('[aria-label$=": set a waypoint"]')[d].getBoundingClientRect(), a = window.__game.mapAim; return Math.hypot(c.left + c.width / 2 - r.left - a.x * r.width, c.top + c.height / 2 - r.top - a.y * r.height); }, d);
    check('it is drawn on its exact spot', off < 1, off);
    await shot('2-cursor');
    await press(B); await wait(150); const s3 = await st();
    check('Ⓑ cancels: no waypoint, the map stays', s3.map && !s3.aim && !s3.pin && (await onDistrict()) === d, s3);
    await press(A); await stick(-0.8, 0.8, 10); const a4 = (await st()).aim;
    await press(A); await wait(300); const s4 = await st();
    const near = await G(([a, pin]) => { const g = window.__game; g.startAim(pin.d); const m = g.mapAim; g.endAim(); return Math.hypot(m.x - a.x, m.y - a.y); }, [a4, s4.pin ?? { d }]);
    check('Ⓐ sets the waypoint right there', s4.map && !s4.aim && s4.pin && s4.pin.d === d && near < 1e-6, { near, pin: s4.pin });
    await shot('3-set');
    await press(B); await wait(200); check('Ⓑ then closes the map', !(await st()).map);
    await ctx.close();
  };
  const screens = { desktop: { width: 1280, height: 800 }, phone: { width: 390, height: 844 }, low: { width: 844, height: 390 } };
  await Promise.all(Object.entries(screens).filter(([n]) => !process.env.ONLY || process.env.ONLY === n).map(([n, v]) => one(n, v)));
  await b.close(); srv.close();
  process.exit(bad ? 1 : 0);
})();
