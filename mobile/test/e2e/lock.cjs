// Sleep and transport lock: in a couch / safehouse night or on a ride, real taps, keys and the Stop button do nothing.
// node lock.cjs <webDir> <outDir> [w] [h]
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, W = 390, H = 844] = process.argv.slice(2);
(async () => {
  const srv = await serve(dir);
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: 2, hasTouch: true, isMobile: +W < 600 });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  const shot = async (n) => { await p.screenshot({ path: `${out}/${n}.png` }); console.log('shot', n); };
  const G = (f, a) => p.evaluate(f, a);
  const wait = (ms) => p.waitForTimeout(ms);
  await p.goto(srv.url);
  await p.waitForFunction(() => window.__game, null, { timeout: 30000 });
  await wait(1500);
  await p.mouse.click(+W / 2, +H * 0.5);
  await wait(1200);
  await p.getByRole('button', { name: 'Skip' }).click();
  await wait(900); await p.keyboard.press('Enter');
  await wait(3500);
  await G(() => window.__game.skipTips());
  // A safehouse, walked to as the joker does it.
  await G(() => {
    const g = window.__game, s = g.s;
    s.hunters = []; s.ping.next = 1e9; s.leads = [];
    s.t = Math.floor(s.t / 1440) * 1440 + 21 * 60;
    s.runner.needs.energy = 30;
    s.jokers = ['safehouse']; g.openJokers(); g.toggleUpload(0); g.confirmJoker(); g.uploadFrame(5);
  });
  await wait(2500); await G(() => window.__game.endOverview());
  console.log('escort', JSON.stringify(await G(() => window.__game.s.escort)));
  // Skip most of the walk: step onto the doorstep, the sim takes you in.
  await wait(1500);
  await G(() => { const s = window.__game.s; if (s.escort) { s.runner.pos = { ...s.escort.at }; s.runner.path = []; } });
  for (let i = 0; i < 20 && !(await G(() => !!window.__game.s.stay)); i++) { await G(() => { const g = window.__game; g.tip = null; if (g.overview) g.endOverview(); }); await wait(250); }
  await G(() => { const g = window.__game; g.tip = null; if (g.overview) g.endOverview(); g.setSpeed(0); });
  await wait(1500);
  const state = () => G(() => { const g = window.__game, s = g.s; return { stay: !!s.stay, sleep: s.runner.sleep?.quality ?? null, travel: s.travel?.mode ?? null, queue: s.runner.queue.length, jOpen: g.jOpen, stopBtn: !!document.querySelector('[aria-label="Stop"]'), toast: s.toasts.slice(-1)[0]?.text }; });
  console.log('asleep', JSON.stringify(await state()));
  await p.mouse.click(+W / 2, +H * 0.45); await wait(300); await p.mouse.click(+W / 2, +H * 0.45); await wait(300);
  await p.mouse.click(+W * 0.2, +H * 0.3); await wait(300);
  for (const k of ['KeyE', 'Escape', 'KeyJ', 'KeyD']) { await p.keyboard.down(k); await wait(250); await p.keyboard.up(k); await wait(150); }
  await G(() => window.__game.setSpeed(0));
  await wait(400); await shot('01-safehouse-tapped');
  console.log('after input', JSON.stringify(await state()));
  // A metro ride.
  await G(() => { const g = window.__game, s = g.s; s.runner.sleep = null; s.stay = null; g.setSpeed(1); });
  await G(() => { const g = window.__game, s = g.s; const to = s.d === 0 ? 1 : 0; g.s.runner.queue = [{ kind: 'spot', at: { ...s.runner.pos }, spot: 'subway', verb: 'go', dest: to }]; });
  for (let i = 0; i < 40 && !(await G(() => !!window.__game.s.travel)); i++) await wait(100);
  await p.mouse.click(+W / 2, +H * 0.45); await p.keyboard.press('KeyE'); await p.keyboard.press('Escape');
  await wait(300); await shot('02-ride-tapped');
  console.log('riding', JSON.stringify(await state()));
  console.log('errors', JSON.stringify(errs.slice(0, 10)));
  await b.close(); srv.close();
})();
