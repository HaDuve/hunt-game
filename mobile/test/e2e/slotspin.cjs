// Level-up slot machine: the three slots mid-spin, landing one by one, then the pick. The reels' CSS animations are
// paused and stepped by hand (the game's own spin clock held), so every frame is exact even on a slow headless GPU.
// node slotspin.cjs <webDir> <outDir> [w] [h] [dpr] [frames=0]  →  spin-<ms>.png (frames: f000.jpg… every 40ms)
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, W = 390, H = 844, DPR = 2, FRAMES = 0] = process.argv.slice(2);
(async () => {
  const srv = await serve(dir);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: +DPR, hasTouch: +W < 600, isMobile: +W < 600 });
  await ctx.addInitScript(() => { try { localStorage.setItem('survive.settings', JSON.stringify({ controls: 'tap' })); } catch {} });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  const G = (f, a) => p.evaluate(f, a);
  await p.goto(srv.url);
  await p.waitForFunction(() => window.__game, null, { timeout: 30000 });
  await p.waitForTimeout(1500);
  await G(() => window.__game.introDone()); await p.waitForTimeout(800);
  await G(() => window.__game.skipLineup()); await p.waitForTimeout(800);
  await G(() => window.__game.breakoutSkip());
  await p.waitForFunction(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; }, null, { timeout: 30000 });
  await p.waitForTimeout(1500);
  await G(() => window.__game.skipTips());
  await G(() => {
    const g = window.__game, s = g.s, rp = s.rpg;
    s.ping.next = 1e9;
    for (const h of s.hunters) { h.pos = { x: 2, y: 2 }; h.path = []; h.mode = 'patrol'; h.target = null; h.blindUntil = 1e9; }
    rp.skills = { lungs: 0.06, wind: 0.5, slip: 0.5, face: 0.06, luck: 2, charm: 0.08 };
    rp.level = 6; rp.picks = 1;
    rp.offer = [{ key: 'camel', rarity: 0 }, { key: 'cool', rarity: 1 }, { key: 'lungs', rarity: 2 }];
  });
  await p.waitForFunction(() => window.__game.lvl, null, { timeout: 20000 });
  await G(() => window.__game.skipLevelBurst());
  await G(() => { window.__game.lvl.spinAt = 1e15; });
  await p.waitForTimeout(300);
  const at = (ms) => G((ms) => { for (const a of document.getAnimations()) { a.pause(); a.currentTime = ms; } }, ms);
  if (+FRAMES) {
    let i = 0;
    for (let ms = 0; ms <= 2900; ms += 40) { await at(Math.min(ms, 2600)); await p.screenshot({ path: `${out}/f${String(i++).padStart(3, '0')}.jpg`, quality: 85 }); }
  } else {
    for (const ms of [350, 1000, 1700, 2150, 2600]) { await at(ms); await p.screenshot({ path: `${out}/spin-${ms}.png` }); console.log('shot', ms); }
  }
  console.log('phase', await G(() => window.__game.lvl.phase));
  // Let the game's clock land the spin: the pick screen.
  await G(() => { window.__game.lvl.spinAt = 0; });
  await p.waitForTimeout(800);
  await G(() => { for (const a of document.getAnimations()) { try { a.finish(); } catch { a.play(); } } });
  await p.waitForTimeout(300);
  console.log('phase', await G(() => window.__game.lvl?.phase));
  await p.screenshot({ path: `${out}/pick.png` });
  if (errs.length) console.log('page errors', errs);
  await b.close(); srv.close();
})();
