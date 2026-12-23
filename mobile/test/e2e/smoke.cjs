// Plays through the web build's flow and saves screenshots: title, intro, threat briefing, run, overlays.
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
  await p.keyboard.press('Enter');
  await p.waitForTimeout(1500); await shot('02-intro');
  // Hold until the button is gone: on a slow renderer half a second of holding can take longer to register.
  const skip = p.getByRole('button', { name: 'Hold to skip' });
  await skip.hover(); await p.mouse.down(); await skip.waitFor({ state: 'detached', timeout: 15000 }); await p.mouse.up();
  // First run: no loadout screen, straight to the threat (decision 108).
  await p.waitForTimeout(900); await shot('03-threat');
  await p.waitForTimeout(2400); await shot('04-threat-full');
  await p.keyboard.press('Enter');
  await p.waitForTimeout(400); await shot('05-drop');
  // The street breakout opens with a white flash (700 ms): wait for it to be over so the shot is the street, not the flash.
  await p.waitForFunction(() => window.__game.breakout || window.__game.started, null, { timeout: 15000 }); await p.waitForTimeout(1500); await shot('06-run-tip');
  // Dismiss tips and play a little.
  await p.evaluate(() => window.__game.skipTips());
  await p.waitForTimeout(2500); await shot('07-run');
  const G = (f) => p.evaluate(f);
  await G(() => { const g = window.__game; g.take({ kind: 'npc', id: g.s.npcs.find((n) => n.district === g.s.d)?.id ?? 0 }); g.emit(); });
  await p.waitForTimeout(700); await shot('08-menu');
  await G(() => { const g = window.__game; g.toggleMap(); });
  await p.waitForTimeout(700); await shot('09-map');
  await G(() => { const g = window.__game; g.closeMap(); g.toggleLog(); });
  await p.waitForTimeout(700); await shot('10-log');
  await G(() => { const g = window.__game; g.closeLog(); g.openJokers(); });
  await p.waitForTimeout(700); await shot('11-jokers');
  await G(() => { const g = window.__game; g.closeJokers(); g.s.result = { kind: 'caught', by: g.s.hunters.find((h) => h.district === g.s.d)?.id ?? 0 }; });
  await p.waitForTimeout(1200); await shot('12-caught');
  await p.waitForTimeout(3500); await shot('13-casefile');
  await G(() => window.__game.toSpoils());
  await p.waitForTimeout(1500); await shot('14-spoils');
  const r = await p.evaluate(() => { const g = window.__game; return { t: g.s.t, d: g.s.d, screen: g.screen, started: g.started }; });
  console.log('state', JSON.stringify(r));
  console.log('errors', JSON.stringify(errs.slice(0, 10)));
  await b.close(); srv.close();
})();
