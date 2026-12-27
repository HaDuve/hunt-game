// Back under the lid with real input: peek out of a dumpster, then click, tap or press Act or Back on every control.
// node duck.cjs <webDir> <outDir> <mouse|touch|keys|pad>
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, mode] = process.argv.slice(2);
const phone = mode === 'touch', W = phone ? 390 : 1280, H = phone ? 844 : 800;
(async () => {
  const srv = await serve(dir);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, hasTouch: phone, isMobile: phone });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message + (errs.length ? '' : `\n${e.stack}`)));
  const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms);
  if (mode === 'pad') await p.addInitScript(() => {
    window.__pad = { id: 'Xbox Wireless Controller', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
    navigator.getGamepads = () => [window.__pad];
  });
  await p.goto(srv.url);
  await p.waitForFunction(() => window.__game, null, { timeout: 30000 });
  await wait(1000);
  // Straight to the street, the way mouse.cjs goes.
  await G(() => { const g = window.__game; g.enter(); g.introDone(); }); await wait(2000);
  await G(() => window.__game.deploy()); await wait(4200);
  await G(() => { const g = window.__game; if (g.screen === 'deploy') g.skipLineup(); }); await wait(600);
  await G(() => { const g = window.__game; if (g.breakout || g.screen === 'breakout') g.breakoutSkip(); g.closeControls(); }); await wait(2500);
  await G(() => { const g = window.__game; g.skipTips(); g.tip = null; g.tipsOff = true; g.dayPending = null; g.s.hunters = []; }); await wait(1000);
  console.log('street', JSON.stringify(await G(() => { const g = window.__game; return { screen: g.screen, started: g.started, paused: g.paused() }; })));
  // Into the nearest dumpster with open street round it; nobody about.
  const bin = await G(() => {
    const g = window.__game, s = g.s, rows = window.__city[s.d].grid.rows, r = s.runner;
    s.ping.next = 1e9; s.leads = []; s.t = Math.floor(s.t / 1440) * 1440 + 13 * 60;
    let best = null;
    for (let y = 1; y < rows.length - 1; y++) for (let x = 1; x < rows[0].length - 1; x++) {
      if (rows[y][x] !== 'b') continue;
      const open = [[1, 0], [0, 1], [-1, 0], [0, -1]].filter(([dx, dy]) => rows[y + dy][x + dx] === '.').length, d = Math.hypot((x + 0.5) * 8 - r.pos.x, (y + 0.5) * 8 - r.pos.y);
      if (open >= 2 && (!best || d < best.d)) best = { x, y, d };
    }
    const at = { x: best.x * 8 + 4, y: best.y * 8 + 4 };
    s.npcs = []; s.hunters = []; r.needs = { hunger: 100, thirst: 100, energy: 100 };
    r.pos = window.__city[s.d].grid.nearestWalkable(at); r.path = []; r.queue = [{ kind: 'spot', spot: 'bin', verb: 'hide', at }];
    g.setSpeed(1);
    return { x: best.x, y: best.y };
  });
  await p.waitForFunction(() => window.__game.s.runner.hiding, null, { timeout: 20000 }).catch(async (e) => { console.log('not in', JSON.stringify(await G(() => { const g = window.__game, r = g.s.runner; return { paused: g.paused(), tip: g.tip?.key, lvl: !!g.lvl, speed: g.speed, q: r.queue, cur: r.current, pos: r.pos, z: r.z }; }))); throw e; });
  await wait(1500);
  const st = () => G(() => { const g = window.__game, r = g.s.runner; return { hiding: r.hiding, peek: r.peek ?? null, mark: g.shown()?.step.word ?? null, doing: r.current?.action.verb ?? r.queue[0]?.verb ?? null }; });
  // The dumpster's middle on screen, half its height up.
  const spot = () => G((c) => { const v = window.__game.view; const a = c.x + 0.56 - v.cam.x, b = c.y + 0.6 - v.cam.y; return { x: v.w / 2 + (a - b) * v.tw / 2, y: v.cy + (a + b) * v.tw / 4 - v.tw * 0.1 }; }, bin);
  const btn = async (i, ms = 90) => { await G((i) => { window.__pad.buttons[i] = { pressed: true, touched: true, value: 1 }; }, i); await wait(ms); await G((i) => { window.__pad.buttons[i] = { pressed: false, touched: false, value: 0 }; }, i); await wait(60); };
  const stick = (x, y) => G(([x, y]) => { window.__pad.axes[0] = x; window.__pad.axes[1] = y; }, [x, y]);
  const c0 = await spot();
  const lift = {
    mouse: () => p.mouse.click(c0.x + 230, c0.y + 60), touch: () => p.touchscreen.tap(c0.x + 90, c0.y + 110),
    keys: async () => { await p.keyboard.down('KeyD'); await wait(120); await p.keyboard.up('KeyD'); },
    pad: async () => { await stick(0.5, 0); await wait(200); await stick(0, 0); },
  }[mode];
  const ways = {
    mouse: [['left click', async (c) => p.mouse.click(c.x, c.y)], ['slow left click', async (c) => p.mouse.click(c.x + 8, c.y, { delay: 700 })], ['right click', async (c) => p.mouse.click(c.x, c.y, { button: 'right' })]],
    touch: [['tap', async (c) => p.touchscreen.tap(c.x, c.y)]],
    keys: [['E', async () => p.keyboard.press('KeyE', { delay: 80 })], ['Esc', async () => p.keyboard.press('Escape', { delay: 80 })],
      ['E with W held', async () => { await p.keyboard.down('KeyW'); await wait(150); await p.keyboard.press('KeyE', { delay: 80 }); await wait(700); await p.keyboard.up('KeyW'); }]],
    pad: [['A', () => btn(0)], ['B', () => btn(1)], ['A with the stick held', async () => { await stick(0.5, 0); await wait(300); await btn(0); await wait(700); await stick(0, 0); }]],
  }[mode];
  let bad = 0, n = 0;
  for (const [name, go] of ways) {
    await lift(); await wait(900);
    const up = await st();
    if (!n++) await p.screenshot({ path: `${out}/${mode}-peek.png` });
    await go(await spot()); await wait(500);
    const down = await st(), ok = up.hiding && up.peek !== null && down.hiding && down.peek === null && !down.doing;
    if (!ok) bad++;
    if (n === 1) await p.screenshot({ path: `${out}/${mode}-ducked.png` });
    console.log(ok ? 'ok ' : 'BAD', mode, name, JSON.stringify({ up, down }));
    await wait(500);
  }
  // The view up the screen, where the pill must not stand in it.
  await G(() => { const g = window.__game; g.steer(0, -1, false); g.steer(0, 0); }); await wait(1100);
  await p.screenshot({ path: `${out}/${mode}-peek-up.png` });
  if (errs.length) console.log('errors', errs.length, errs[0]);
  await b.close(); srv.close();
  process.exit(bad || errs.length ? 1 : 0);
})();
