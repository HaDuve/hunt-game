// The three zoom levels (decision 342) by real input: the wheel, a trackpad pinch, two fingers, and a fake controller's right
// stick. One shot per level, and the level and camera width after each input.
// node zoom.cjs <webDir> <outDir> [rooms]     rooms: only the pictures inside
const { chromium } = require('playwright');
const serve = require('./serve.cjs'), R = require('./rooms.cjs');
const [dir, out] = process.argv.slice(2);

const PAD = () => {
  const pad = { id: 'Xbox Wireless Controller', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  window.__pad = { on: false, pad }; navigator.getGamepads = () => (window.__pad.on ? [pad] : []);
};

(async () => {
  const srv = await serve(dir), b = await chromium.launch();
  const open = async (name, viewport, touch) => {
    const ctx = await b.newContext({ viewport, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch }), p = await ctx.newPage(), errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    await ctx.addInitScript(PAD);
    const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms);
    await p.goto(srv.url); await p.waitForFunction(() => window.__game, null, { timeout: 30000 }); await wait(1500);
    await G(() => { const g = window.__game; g.enter(); g.introDone(); }); await wait(1000);
    await G(() => window.__game.deploy()); await wait(2500);
    await G(() => { const g = window.__game; if (g.screen === 'deploy') g.skipLineup(); }); await wait(600);
    await G(() => { const g = window.__game; if (g.breakout || g.screen === 'breakout') g.breakoutSkip(); g.closeControls(); }); await wait(2500);
    await G(() => { const g = window.__game; g.skipTips(); g.tip = null; g.dayPending = null; g.s.hunters = []; g.setSpeed(0); }); await wait(4000);
    const now = async (what) => { await wait(1500); console.log(name, what, JSON.stringify(await G(() => ({ level: window.__game.zoomLevel, tw: Math.round(window.__game.view.tw), page: window.visualViewport.scale })))); };
    const shot = (n) => p.screenshot({ path: `${out}/${name}-${n}.png` });
    return { ctx, p, G, wait, now, shot, errs };
  };
  // Inside, at each level: a café on a phone and on a desktop, you at the room's edge, where the camera has to keep you in the picture.
  const room = async (name, w, h) => {
    const { p, G, wait } = await R.open(b, srv.url, { w, h }); await R.load(G, 0);
    const r = (await R.roomsOf(G)).find((x) => x.kind === 'cafeIn');
    await G(() => window.__hold()); await wait(400);
    for (const n of [-1, 0, 1]) {
      await R.enter(G, { ...r, hour: 13, u: 1, v: 6 }); await G((n) => { const g = window.__game; g.profile.patchSettings({ zoom: n }); window.__step(100, 24); }, n); await wait(50); await G(() => window.__step(33, 2));
      console.log(name, 'room', n, JSON.stringify(await G(() => ({ tw: Math.round(window.__game.view.tw), me: window.__game.bodyOnScreen() }))));
      await p.screenshot({ path: `${out}/${name}-room${n}.png` });
    }
  };
  const desk = async () => {
    const { p, G, wait, now, shot, errs } = await open('desk', { width: 1280, height: 800 }, false);
    await p.mouse.move(640, 300); await now('start'); await shot('0');
    await p.mouse.wheel(0, -100); await now('wheel up'); await shot('1');
    await p.mouse.wheel(0, -100); await now('wheel up again');
    await p.mouse.wheel(0, 100); await now('wheel down');
    await p.mouse.wheel(0, 100); await now('wheel down again'); await shot('-1');
    await p.keyboard.down('Control'); for (let i = 0; i < 8; i++) await p.mouse.wheel(0, -5); await p.keyboard.up('Control'); await now('trackpad pinch apart');
    const stick = async (y, what) => { await G((y) => { window.__pad.on = true; window.__pad.pad.axes[3] = y; }, y); await wait(250); await G(() => { window.__pad.pad.axes[3] = 0; }); await now(what); };
    await stick(-1, 'right stick up'); await stick(1, 'right stick down'); await stick(1, 'right stick down again');
    await G(() => window.__game.openSettings()); await wait(700); await p.mouse.wheel(0, -100); await now('wheel over settings');
    await G(() => window.__game.closeSettings()); await wait(300);
    console.log('desk errors', errs.length, errs.slice(0, 3));
  };
  const phone = async () => {
    const { ctx, p, G, now, shot, errs } = await open('phone', { width: 390, height: 844 }, true);
    const cdp = await ctx.newCDPSession(p);
    const pinch = async (from, to, what) => {
      const pts = (d) => [{ x: 195 - d / 2, y: 300, id: 1 }, { x: 195 + d / 2, y: 300, id: 2 }], q0 = await G(() => window.__game.s.runner.queue.length);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(from).slice(0, 1) });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(from) });
      for (let i = 1; i <= 12; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(from + (to - from) * i / 12) });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await now(what); if ((await G(() => window.__game.s.runner.queue.length)) !== q0) console.log('phone: the pinch walked you somewhere!');
    };
    await now('start'); await shot('0');
    await pinch(120, 165, 'pinch apart'); await shot('1');
    await pinch(200, 110, 'long pinch together'); await shot('-1');
    console.log('phone errors', errs.length, errs.slice(0, 3));
  };
  const only = process.argv[4];
  await Promise.all(only === 'rooms' ? [room('phone', 390, 844), room('desk', 1280, 800)] : [desk(), phone()]);
  await b.close(); srv.close?.(); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
