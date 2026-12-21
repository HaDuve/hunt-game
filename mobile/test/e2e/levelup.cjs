// Level-up screen shots (decision 179): a run with a part-built build, one level banked with a fixed offer, the pick screen
// with the middle card selected. node levelup.cjs <webDir> <outDir> [w] [h] [name] [ui=default]  →  <name>.png
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, W = 390, H = 844, name = 'levelup', ui = 'default'] = process.argv.slice(2);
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
    rp.skills = { lungs: 0.06, wind: 0.5, slip: 0.5, face: 0.06, luck: 2, charm: 0.08 };
    rp.level = 6; rp.picks = 2;
    rp.offer = [{ key: 'camel', rarity: 0 }, { key: 'cool', rarity: 1 }, { key: 'lungs', rarity: 2 }];
  });
  await p.waitForFunction(() => window.__game.lvl, null, { timeout: 20000 });
  await G(() => window.__game.skipLevelBurst());
  await p.waitForTimeout(400);
  await G(() => window.__game.selectSkill(1));
  await p.waitForTimeout(600);
  if (+W < 600) { await p.tap('[aria-label^="Common "]'); await p.waitForTimeout(300); await p.tap('[aria-label^="Rare "]'); }
  else { const el = p.locator('[aria-label^="Rare "]').first(); const bx = await el.boundingBox(); if (bx) { await p.mouse.move(bx.x + bx.width / 2 - 20, bx.y + bx.height / 2); await p.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2, { steps: 4 }); } }
  await p.waitForTimeout(900);
  await p.screenshot({ path: `${out}/${name}.png` });
  if (errs.length) console.log('page errors', errs);
  await b.close(); srv.close();
})();
