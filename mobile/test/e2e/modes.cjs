// Control modes (owner, Dec 2026): each mode driven by real input (mouse, keys, a fake gamepad, a finger) and shot.
// node modes.cjs <webDir> <outDir> [tag]
// Saves <outDir>/<tag>-<nn>-<mode>-<screen>.png and prints, per shot, the mode, the cursor, and how many key/pad prompts
// and focus rings are on screen.
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, tag = 'shot'] = process.argv.slice(2);

// A fake Xbox pad: tests press its buttons through window.__pad.
const PAD = () => {
  const pad = { id: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', index: 0, connected: true, mapping: 'standard', timestamp: 0,
    axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
  window.__pad = { on: false, press(i, v) { this.on = true; pad.buttons[i] = { pressed: v, touched: v, value: v ? 1 : 0 }; } };
  navigator.getGamepads = () => (window.__pad.on ? [pad, null, null, null] : [null, null, null, null]);
};

(async () => {
  const srv = await serve(dir);
  const b = await chromium.launch();
  let n = 0;
  const run = async ({ name, viewport, touch, controls, drive }) => {
    const ctx = await b.newContext({ viewport, deviceScaleFactor: 1, hasTouch: !!touch, isMobile: !!touch });
    await ctx.addInitScript(([controls]) => { try { localStorage.setItem('survive.settings', JSON.stringify({ controls, ui: 'default' })); localStorage.setItem('stc_gfx', '2d'); } catch {} }, [controls]);
    await ctx.addInitScript(PAD);
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    const G = (f, a) => p.evaluate(f, a);
    const wait = (ms) => p.waitForTimeout(ms);
    const state = () => G(() => {
      const ring = [...document.querySelectorAll('*')].filter((el) => getComputedStyle(el).outlineStyle === 'solid' && parseFloat(getComputedStyle(el).outlineWidth) >= 2).length;
      const btn = document.querySelector('[role=button]');
      return { mode: window.__game.controlMode ?? '(none)', padUsed: window.__game.padUsed, ring, cursor: btn ? getComputedStyle(btn).cursor : '?' };
    });
    const shot = async (screen) => {
      n++;
      const f = `${out}/${tag}-${String(n).padStart(2, '0')}-${name}-${screen}.png`;
      await p.screenshot({ path: f });
      console.log(tag, name, screen, JSON.stringify(await state()));
    };
    await p.goto(srv.url);
    await p.waitForFunction(() => window.__game, null, { timeout: 30000 });
    await wait(1500);
    const pad = async (i) => { await G((i) => window.__pad.press(i, true), i); await wait(120); await G((i) => window.__pad.press(i, false), i); await wait(200); };
    const toRun = async () => {
      await G(() => { const g = window.__game; g.enter(); g.introDone(); }); await wait(2000);
      await G(() => window.__game.deploy()); await wait(4200);
      await G(() => { const g = window.__game; if (g.screen === 'deploy') g.skipLineup(); }); await wait(600);
      await G(() => { const g = window.__game; if (g.breakout || g.screen === 'breakout') g.breakoutSkip(); }); await wait(2500);
      await G(() => window.__game.skipTips()); await wait(1200);
      await G(() => { const g = window.__game; g.npcMenu(g.s.npcs.find((x) => x.district === g.s.d)?.id ?? 0); g.emit(); }); await wait(700);
    };
    await drive({ p, G, wait, pad, shot, toRun });
    if (errs.length) console.log('errors', JSON.stringify(errs.slice(0, 5)));
    await ctx.close();
  };
  const desk = { width: 1280, height: 800 }, phone = { width: 390, height: 844 };
  // Mouse after a key: the mouse moves on purpose and takes the mode back (before: the ring and keycaps stayed).
  await run({ name: 'mouse', viewport: desk, controls: 'tap', drive: async ({ p, wait, shot, toRun }) => {
    await p.keyboard.press('ArrowDown'); await wait(300);
    for (let i = 0; i < 12; i++) { await p.mouse.move(300 + i * 30, 300 + i * 10); await wait(16); }
    await wait(400); await shot('title');
    await toRun();
    for (let i = 0; i < 12; i++) { await p.mouse.move(700 - i * 30, 200 + i * 5); await wait(16); }
    await wait(400); await shot('run-menu');
  } });
  await run({ name: 'keyboard', viewport: desk, controls: 'tap', drive: async ({ p, wait, shot, toRun }) => {
    await p.mouse.move(640, 400); await wait(600);
    await p.keyboard.press('ArrowDown'); await wait(400); await shot('title');
    await toRun(); await p.keyboard.press('ArrowRight'); await wait(400);
    // A bump of the mouse while playing on keys changes nothing.
    await p.mouse.move(643, 402); await wait(400); await shot('run-menu');
  } });
  await run({ name: 'controller', viewport: desk, controls: 'tap', drive: async ({ wait, pad, shot, toRun }) => {
    await pad(13); await wait(400); await shot('title');
    await toRun(); await pad(15); await wait(400); await shot('run-menu');
  } });
  await run({ name: 'twinstick', viewport: phone, touch: true, controls: 'thumbs', drive: async ({ p, wait, shot, toRun, G }) => {
    await p.touchscreen.tap(195, 120); await wait(400);
    await toRun(); await G(() => { window.__game.menu = null; window.__game.emit(); }); await wait(300);
    await p.touchscreen.tap(195, 300); await wait(600); await shot('run');
  } });
  // A phone with a controller: the pad plays, the thumb sticks step aside, the pad's glyphs show; a touch brings them back.
  await run({ name: 'phone-pad', viewport: phone, touch: true, controls: 'thumbs', drive: async ({ p, wait, pad, shot, toRun, G }) => {
    await p.touchscreen.tap(195, 120); await wait(400);
    await toRun(); await G(() => { window.__game.menu = null; window.__game.emit(); }); await wait(300);
    await pad(1); await wait(600); await shot('run');
  } });
  await run({ name: 'settings', viewport: desk, controls: 'tap', drive: async ({ G, wait, pad, shot }) => {
    await pad(13); await G(() => window.__game.openSettings()); await wait(800); await shot('controller');
  } });
  await b.close(); srv.close();
})();
