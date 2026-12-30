// The three zoom levels (decision 346) by real input: the wheel, a trackpad pinch, two fingers, and a fake controller's right
// stick. One shot per level, and the level and camera width after each input.
// node zoom.cjs <webDir> <outDir> [rooms|film]     rooms: only the pictures inside; film: an mp4 of the wheel on a desktop (about three minutes)
const { chromium } = require('playwright');
const fs = require('fs'), cp = require('child_process');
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
  // A film of the levels, frame by frame on a held clock, so it plays at the speed a real screen has: the wheel on a
  // desktop. A caption says what the hand does. Saves <name>.mp4 (needs ffmpeg) and prints the camera's width per frame.
  const FPS = 30;
  const film = async (name, w, h) => {
    const { p, G, wait } = await R.open(b, srv.url, { w, h });
    await G(() => {
      const g = window.__game, s = g.s; g.closeControls(); g.skipTips(); g.tip = null; s.ping.next = 1e9; s.leads = []; s.hunters.forEach((q) => { q.pos = { x: 2, y: 2 }; q.path = []; q.blindUntil = 1e9; q.district = (s.d + 1) % 12; });
      for (const k of ['dayPending', 'dayCard', 'loccard']) Object.defineProperty(g.cues, k, { get: () => null, set() {}, configurable: true });
      const c = document.createElement('div'); c.id = 'cap'; c.style.cssText = 'position:fixed;left:50%;top:17%;transform:translateX(-50%);padding:8px 16px;border-radius:12px;background:#000b;color:#fff;font:700 18px sans-serif;white-space:nowrap;z-index:99;pointer-events:none'; document.body.append(c);
      g.setSpeed(1);
    });
    await G(() => window.__hold()); await wait(500); await G(() => window.__step(100, 40));
    const say = (t) => G((t) => { document.getElementById('cap').textContent = t; }, t);
    const step = async (up) => { await wait(140); await p.mouse.wheel(0, up ? -100 : 100); await wait(60); };
    const up = 'Scroll up', down = 'Scroll down', tws = []; let n = 0;
    await p.mouse.move(w / 2, h * 0.4);
    const roll = async (sec) => { for (let i = 0; i < sec * FPS; i++) { await G((ms) => window.__step(ms, 2), 500 / FPS); tws.push(await G(() => Math.round(window.__game.view.tw))); await p.screenshot({ path: `${out}/film-${name}/${String(n++).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 92 }); } };
    fs.rmSync(`${out}/film-${name}`, { recursive: true, force: true }); fs.mkdirSync(`${out}/film-${name}`, { recursive: true });
    await say('Normal'); await roll(0.6);
    await say(`${up}: +50%`); await step(true); await roll(1.1);
    await say(`${down}: normal`); await step(false); await roll(1.1);
    await say(`${down}: −50%`); await step(false); await roll(1.1);
    await say(`${up} twice: −50% to +50%`); await step(true); await roll(0.2); await step(true); await roll(1.3);
    console.log(name, 'film', n, 'frames', tws.join(' '));
    cp.execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', `${out}/film-${name}/%04d.jpg`, '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2', '-c:v', 'libx264', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', `${out}/${name}.mp4`]);
  };
  const desk = async () => {
    const { p, G, wait, now, shot, errs } = await open('desk', { width: 1280, height: 800 }, false);
    await p.mouse.move(640, 300); await now('start'); await shot('0');
    await p.mouse.wheel(0, -100); await now('wheel up'); await shot('1');
    await p.mouse.wheel(0, -100); await now('wheel up again');
    await p.mouse.wheel(0, 100); await now('wheel down');
    await p.mouse.wheel(0, 100); await now('wheel down again'); await shot('-1');
    await G(() => { for (let i = 0; i < 8; i++) window.dispatchEvent(new WheelEvent('wheel', { deltaY: -5, ctrlKey: true, cancelable: true })); }); // in one go: a slow software frame between two would end the gesture
    await now('trackpad pinch apart');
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
  await Promise.all(only === 'film' ? [film('desk', 1280, 720)] : only === 'rooms' ? [room('phone', 390, 844), room('desk', 1280, 800)] : [desk(), phone()]);
  await b.close(); srv.close?.(); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
