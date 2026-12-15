// Plays through the web build's flow and saves screenshots: title, intro, briefing, lineup, run, overlays.
// node smoke.cjs <webDir> <outDir> [w] [h] [scale]
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, W = 390, H = 844, DPR = 2] = process.argv.slice(2);
(async () => {
  const srv = await serve(dir);
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: +DPR, hasTouch: true, isMobile: +W < 600 });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  const shot = async (n) => { await p.screenshot({ path: `${out}/${n}.png` }); console.log('shot', n); };
  await p.goto(srv.url);
  await p.waitForFunction(() => window.__game, null, { timeout: 30000 });
  await p.waitForTimeout(1800); await shot('01-title');
  await p.mouse.click(+W / 2, +H * 0.5);
  await p.waitForTimeout(1500); await shot('02-intro');
  await p.getByText('Skip ⏭').click();
  await p.waitForTimeout(1600); await shot('03-brief');
  await p.keyboard.press('Enter');
  await p.waitForTimeout(700); await shot('04-lineup');
  await p.waitForTimeout(2600); await shot('05-drop');
  await p.waitForTimeout(3000); await shot('06-run-tip');
  // Dismiss tips and play a little.
  await p.evaluate(() => window.__game.skipTips());
  await p.waitForTimeout(2500); await shot('07-run');
  const r = await p.evaluate(() => { const g = window.__game; return { t: g.s.t, d: g.s.d, screen: g.screen, started: g.started }; });
  console.log('state', JSON.stringify(r));
  console.log('errors', JSON.stringify(errs.slice(0, 10)));
  await b.close(); srv.close();
})();
