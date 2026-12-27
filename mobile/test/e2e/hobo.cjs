// The Hobo perk (decision 275): a night in a dumpster: the Sleep mark under the lid,
// asleep with a hunter walking past, and awake again after a nudge. node hobo.cjs <webDir> <outDir> [w] [h] [lang=en|de]
const { chromium } = require('playwright');
const fs = require('fs');
const serve = require('./serve.cjs');
const [dir, out, W = 390, H = 844, lang = 'en'] = process.argv.slice(2);
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const srv = await serve(dir), errs = [];
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, hasTouch: +W < 600, isMobile: +W < 600 });
  // Drawn in software: a few frames a second are plenty for stills.
  await ctx.addInitScript(() => { window.requestAnimationFrame = (f) => setTimeout(() => f(performance.now()), 150); window.cancelAnimationFrame = clearTimeout; });
  await ctx.addInitScript((lang) => {
    localStorage.setItem('survive.intro', '1'); localStorage.setItem('stc-tips-v1', '["you","hunter"]');
    localStorage.setItem('survive.settings', JSON.stringify({ controls: 'tap', lang }));
  }, lang);
  await ctx.route((x) => x.protocol.startsWith('http') && x.hostname !== 'localhost', (r) => r.abort());
  const p = await ctx.newPage();
  p.setDefaultTimeout(40000);
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(srv.url); await p.waitForFunction(() => window.__game);
  const G = (f, a) => p.evaluate(f, a), shot = async (n, ms = 900) => { await p.waitForTimeout(ms); await p.screenshot({ path: `${out}/${n}.png` }); };
  const me = () => G(() => { const g = window.__game, r = g.s.runner; return { mark: g.shown()?.step.id ?? null, doing: g.doing().label, hiding: r.hiding, asleep: !!r.sleep, energy: Math.round(r.needs.energy) }; });
  await G(() => { const g = window.__game; g.tipsOff = true; g.enter(); if (g.screen === 'brief') g.deploy(); g.skipLineup(); }); await p.waitForTimeout(600);
  await p.waitForFunction(() => { const g = window.__game; if (g.breakout || g.screen === 'breakout') g.breakoutSkip(); return g.screen === 'none' && !g.breakout && g.started; }, null, { polling: 300 });
  await G(() => {
    const g = window.__game, s = g.s, rows = window.__city[s.d].grid.rows, r = s.runner;
    s.perks = ['hobo']; s.ping.next = 1e9; s.leads = []; s.t = Math.floor(s.t / 1440) * 1440 + 23 * 60;
    r.look = 'local'; r.needs = { thirst: 95, hunger: 95, energy: 30 };
    let best = null;
    for (let y = 1; y < rows.length - 1; y++) for (let x = 1; x < rows[0].length - 1; x++) {
      const d = Math.hypot((x + 0.5) * 8 - r.pos.x, (y + 0.5) * 8 - r.pos.y);
      if (rows[y][x] === 'b' && rows[y + 1][x] === '.' && (!best || d < best.d)) best = { x, y, d };
    }
    window.__bin = { x: best.x * 8 + 4, y: best.y * 8 + 4 };
    r.pos = { x: window.__bin.x + 1, y: window.__bin.y + 6 }; r.path = []; r.queue = [];
    for (const h of s.hunters) { h.pos = { x: 2, y: 2 }; h.path = []; h.mode = 'patrol'; h.target = null; h.blindUntil = 1e9; }
  });
  await p.waitForTimeout(900);
  await p.keyboard.press('KeyE');
  await p.waitForFunction(() => window.__game.s.runner.hiding && !window.__game.s.runner.current);
  console.log('under the lid', JSON.stringify(await me())); await shot('1-mark');
  await p.keyboard.press('KeyE');
  await p.waitForFunction(() => !!window.__game.s.runner.sleep);
  await G(() => { const s = window.__game.s, h = s.hunters.find((x) => x.district === s.d); if (h) { h.pos = { x: window.__bin.x + 14, y: window.__bin.y + 6 }; h.blindUntil = 0; } });
  console.log('asleep       ', JSON.stringify(await me())); await shot('2-asleep', 1200);
  console.log('a while later', JSON.stringify(await me()));
  await p.keyboard.down('KeyD'); await p.waitForTimeout(200); await p.keyboard.up('KeyD'); await p.waitForTimeout(400);
  console.log('after a nudge', JSON.stringify(await me())); await shot('3-awake');
  console.log('errors', JSON.stringify(errs.slice(0, 10)));
  await b.close(); srv.close();
})();
