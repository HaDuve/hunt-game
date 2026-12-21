// One-of-a-kind implants (owner QA, Dec 2026): a level-up dealing a rare, an epic and a legendary one, the legendary card
// selected, then the headline after installing it. node implants.cjs <webDir> <outDir> [w] [h] [name]  →  <name>-1-pick.png, <name>-2-online.png
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, W = 390, H = 844, name = 'implants', ui = 'default'] = process.argv.slice(2);
(async () => {
  const srv = await serve(dir);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: 2, hasTouch: +W < 600, isMobile: +W < 600 });
  await ctx.addInitScript((ui) => { try { localStorage.setItem('survive.settings', JSON.stringify({ controls: 'tap', ui })); } catch {} }, ui);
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
    rp.skills = { lungs: 0.06, wind: 0.5, face: 0.12, luck: 2, cache: 0.08, afterimage: 1, kingpin: 1 };
    rp.level = 9; rp.picks = 1;
    rp.offer = [{ key: 'policeband', rarity: 1 }, { key: 'camo', rarity: 2 }, { key: 'nullsig', rarity: 3 }];
  });
  await p.waitForFunction(() => window.__game.lvl, null, { timeout: 20000 });
  await G(() => window.__game.skipLevelBurst());
  await p.waitForTimeout(400);
  await G(() => window.__game.selectSkill(2));
  await p.waitForTimeout(600);
  if (+W < 600) { await p.tap('[aria-label^="Epic "]'); await p.waitForTimeout(300); await p.tap('[aria-label^="Legendary "]'); }
  else { const el = p.locator('[aria-label^="Legendary "]').first(); const bx = await el.boundingBox(); if (bx) { await p.mouse.move(bx.x + bx.width / 2 - 20, bx.y + bx.height / 2); await p.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2, { steps: 4 }); } }
  await p.waitForTimeout(900);
  await p.screenshot({ path: `${out}/${name}-1-pick.png` });
  await G(() => window.__game.takeSkill(2));
  // The headline plays once the run is moving again (headless Chrome takes a moment to resume frames).
  // The headline's fade runs on the page clock, and a full-size shot of the 3D city takes longer than it lasts: hold it
  // at full strength for the shot.
  for (let i = 0; i < 80; i++) {
    const t = await p.evaluate(() => { const d = [...document.querySelectorAll('div')].find((x) => x.textContent?.startsWith('Legendary implant onlineNULL')); const a = d?.getAnimations()[0]; return a ? +a.currentTime : -1; });
    if (t >= 0) { await p.evaluate(() => { const d = [...document.querySelectorAll('div')].find((x) => x.textContent?.startsWith('Legendary implant onlineNULL')); const a = d.getAnimations()[0]; a.currentTime = 900; a.pause(); }); break; }
    await p.waitForTimeout(100);
  }
  await p.screenshot({ path: `${out}/${name}-2-online.png` });
  if (errs.length) console.log('page errors', errs);
  await b.close(); srv.close();
})();
