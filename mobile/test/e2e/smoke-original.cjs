// The same flow on the original single-file browser build, for side-by-side comparison.
// node smoke-original.cjs <dir with index.html> <outDir> [w] [h] [scale]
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
  const shot = async (n) => { await p.screenshot({ path: `${out}/${n}.png` }); console.log('shot', n); };
  await p.goto(srv.url);
  await p.waitForTimeout(1800); await shot('01-title');
  await p.mouse.click(+W / 2, +H * 0.5);
  await p.waitForTimeout(1500); await shot('02-intro');
  await p.click('.iskip');
  await p.waitForTimeout(1600); await shot('03-brief');
  const bb = await p.locator('.cta.hold').boundingBox();
  await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await p.waitForTimeout(900); await p.mouse.up();
  await p.waitForTimeout(700); await shot('04-lineup');
  await p.waitForTimeout(2600); await shot('05-drop');
  await p.waitForTimeout(3000); await shot('06-run-tip');
  await p.evaluate(() => window.__game.skipTips());
  await p.waitForTimeout(2500); await shot('07-run');
  console.log('errors', JSON.stringify(errs.slice(0, 10)));
  await b.close(); srv.close();
})();
