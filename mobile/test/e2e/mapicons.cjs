// Map icons (QA Dec 2026): the deploy map's start marker and the cards that explain every icon on the maps.
// node mapicons.cjs <webDir> <outDir> [w] [h] [scale] [prefix]
// Saves <prefix>deploy.png, <prefix>deploy-start-card.png, <prefix>citymap.png, <prefix>citymap-card.png.
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, W = 390, H = 844, DPR = 2, pre = ''] = process.argv.slice(2);
(async () => {
  const srv = await serve(dir);
  const b = await chromium.launch();
  const mobile = +W < 600;
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: +DPR, hasTouch: mobile, isMobile: mobile });
  await ctx.addInitScript(([c]) => { try { localStorage.setItem('survive.settings', JSON.stringify({ controls: c })); localStorage.setItem('stc_gfx', '2d'); } catch {} }, [mobile ? 'tap' : 'mouse']);
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  const G = (f, a) => p.evaluate(f, a);
  const wait = (ms) => p.waitForTimeout(ms);
  const shot = async (n) => { await p.screenshot({ path: `${out}/${pre}${n}.png` }); console.log('shot', n); };
  await p.goto(srv.url);
  await p.waitForFunction(() => window.__game, null, { timeout: 30000 });
  await wait(1800);
  await G(() => { const g = window.__game; g.enter(); g.introDone(); }); await wait(2600);
  await G(() => window.__game.deploy()); await wait(4200);
  await shot('deploy');
  // The start marker's card: hover it with a mouse, long-press it with a finger.
  const mk = p.getByLabel(/^Start point/).first();
  if (await mk.count()) {
    const bb = await mk.boundingBox();
    if (mobile) { await p.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); }
    else { await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2, { steps: 4 }); }
    await wait(900); await shot('deploy-start-card');
  } else console.log('no start marker');
  await G(() => { const g = window.__game; if (g.screen === 'deploy') g.skipLineup(); }); await wait(600);
  await G(() => { const g = window.__game; if (g.breakout || g.screen === 'breakout') g.breakoutSkip(); }); await wait(2500);
  await G(() => window.__game.skipTips()); await wait(800);
  await G(() => { const g = window.__game; g.s.hunters.forEach((h) => { h.path = []; }); g.toggleMap(); }); await wait(1000);
  await shot('citymap');
  const st = p.getByLabel(/^Metro station/).first();
  if (await st.count()) {
    const bb = await st.boundingBox();
    if (mobile) { await p.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); }
    else { await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2, { steps: 4 }); }
    await wait(900); await shot('citymap-card');
  }
  console.log('errors', JSON.stringify(errs.slice(0, 5)));
  await b.close(); srv.close();
})();
