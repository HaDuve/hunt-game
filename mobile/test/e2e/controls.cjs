// The controls card before the first run's GO and the legend in settings, once per way of playing: mouse, tap, thumb sticks,
// keyboard and a PlayStation pad, each driven by its own real input. node controls.cjs <webDir> <outDir> [lang=en]
const { chromium } = require('playwright');
const fs = require('fs');
const serve = require('./serve.cjs');
const [dir, out, lang = 'en'] = process.argv.slice(2);
const PAD = () => {
  const pad = { id: 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  window.__pad = { on: false, press(i, v) { this.on = true; pad.buttons[i] = { pressed: v, value: v ? 1 : 0 }; } };
  navigator.getGamepads = () => (window.__pad.on ? [pad] : []);
};
const desk = { viewport: { width: 1280, height: 800 } }, phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const srv = await serve(dir), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let bad = 0;
  const one = async (name, scheme, dev, controls, wake, go) => {
    const ctx = await b.newContext({ ...dev, deviceScaleFactor: 2 }), res = {}, errs = [];
    // Software 3D: a few frames a second are enough here.
    await ctx.addInitScript(() => { window.requestAnimationFrame = (f) => setTimeout(() => f(performance.now()), 100); window.cancelAnimationFrame = clearTimeout; });
    await ctx.addInitScript(([controls, lang]) => localStorage.getItem('survive.settings') || localStorage.setItem('survive.settings', JSON.stringify({ controls, lang })), [controls, lang]);
    await ctx.addInitScript(PAD);
    const p = await ctx.newPage(); p.setDefaultTimeout(60000);
    p.on('pageerror', (e) => errs.push(e.message));
    const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms);
    const pad = async (i) => { await G((i) => window.__pad.press(i, true), i); await wait(300); await G((i) => window.__pad.press(i, false), i); await wait(300); };
    const check = (k, v) => { res[k] = v; if (!v) bad++; };
    try {
      await p.goto(srv.url); await p.waitForFunction(() => window.__game); await wait(800);
      await G(() => { const g = window.__game; g.enter(); g.introDone(); g.deploy(); g.skipLineup(); g.breakoutSkip(); });
      await wake({ p, pad }); await wait(900);
      const s = await G(() => { const g = window.__game; return { open: g.controlsOpen, held: !!g.breakout, t: g.s.t, scheme: g.controlScheme }; });
      check('card', s.open && s.held); check('scheme', s.scheme === scheme);
      await p.screenshot({ path: `${out}/${name}-card.png` });
      await go({ p, pad }); await wait(900);
      check('go', await G((t) => { const g = window.__game; return !g.controlsOpen && !g.breakout && g.s.t > t; }, s.t));
      await G(() => { const g = window.__game; g.skipTips(); g.openSettings(); }); await wait(900);
      const cards = () => p.locator('[role=radio]').count();
      // Two languages are radios too: the tap / thumb sticks pair makes four.
      const touch = dev === phone;
      check('layouts', (await cards()) === (touch ? 4 : 2));
      await p.screenshot({ path: `${out}/${name}-settings.png` });
      if (name === 'mouse') {
        await p.getByRole('button', { name: /Touch controls|Touch-Steuerung/ }).click(); await wait(400);
        check('revealed', (await cards()) === 4);
        await p.screenshot({ path: `${out}/${name}-settings-sticks.png` });
      }
    } catch (e) { errs.push(e.message.slice(0, 300)); }
    if (errs.length) bad++;
    console.log(name, JSON.stringify(res), errs.length ? JSON.stringify(errs) : '');
    await ctx.close();
  };
  const cont = ({ p }) => p.getByRole('button', { name: /^(Continue|Weiter)$/ });
  const jobs = [
    () => one('mouse', 'mouse', desk, 'tap', ({ p }) => p.mouse.click(5, 5), (x) => cont(x).click()),
    () => one('keyboard', 'keyboard', desk, 'tap', ({ p }) => p.keyboard.press('w'), ({ p }) => p.keyboard.press('e')),
    () => one('controller', 'controller', desk, 'tap', ({ pad }) => pad(6), ({ pad }) => pad(0)),
    () => one('tap', 'tap', phone, 'tap', ({ p }) => p.touchscreen.tap(5, 5), (x) => cont(x).tap()),
    () => one('thumbs', 'thumbs', phone, 'thumbs', ({ p }) => p.touchscreen.tap(5, 5), (x) => cont(x).tap()),
  ];
  // Two at a time, so the software renderer keeps up.
  const next = async () => { for (let j; (j = jobs.shift());) await j(); };
  await Promise.all([next(), next()]);
  await b.close(); srv.close?.();
  process.exit(bad ? 1 : 0);
})();
