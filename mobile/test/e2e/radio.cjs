// Radio bubble proof shots (QA: hunter radio bubbles look like radio): a hunter's radio call beside a passer-by's plain
// line, the toast-style radio flash at the top, and the catch call.
// node radio.cjs <webDir> <outDir> [2d|3d] [w] [h] [ui=default]
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, gfx = '3d', W = 390, H = 844, ui = 'default'] = process.argv.slice(2);
(async () => {
  const srv = await serve(dir);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: 2, hasTouch: +W < 600, isMobile: +W < 600 });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.addInitScript(([g, ui]) => { try { if (g === '2d') localStorage.setItem('stc_gfx', '2d'); localStorage.setItem('survive.settings', JSON.stringify({ ui })); } catch {} }, [gfx, ui]);
  const G = (f, a) => p.evaluate(f, a);
  const wait = (ms) => p.waitForTimeout(ms);
  await p.goto(srv.url);
  await p.waitForFunction(() => window.__game, null, { timeout: 30000 });
  await wait(1500);
  await G(() => window.__game.introDone()); await wait(800);
  await G(() => window.__game.skipLineup()); await wait(800);
  await G(() => window.__game.breakoutSkip());
  await p.waitForFunction(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; }, null, { timeout: 30000 });
  await wait(1500);
  await G(() => window.__game.skipTips());
  // Noon, no ping; one hunter and one passer-by on walkable tiles either side of you, the hunter blind to you.
  const ok = await G(() => {
    const g = window.__game, s = g.s, grid = window.__city[s.d].grid, r = s.runner;
    s.ping.next = 1e9; s.t = Math.floor(s.t / 1440) * 1440 + 13 * 60;
    const near = (dx) => { for (let k = 0; k < 40; k++) { const a = { x: r.pos.x + dx + (k % 7) - 3, y: r.pos.y - 8 + Math.floor(k / 7) * 2 }; if (grid.walkable(a)) return a; } return null; };
    const h = s.hunters.find((x) => x.district === s.d) ?? s.hunters[0];
    for (const x of s.hunters) { x.blindUntil = 1e9; x.mode = 'patrol'; x.target = null; x.path = []; if (x !== h) { x.pos = { x: 2, y: 2 }; x.district = (s.d + 1) % 7; } }
    h.district = s.d; h.pos = near(12) ?? { ...r.pos }; h.path = []; h.mode = 'patrol'; h.target = null; h.blindUntil = 1e9; h.repathAt = 1e9;
    const n = s.npcs[0]; if (n) { n.pos = near(-12) ?? { ...r.pos }; n.path = []; }
    window.__radioIds = { h: h.id, n: 0 };
    return !!h;
  });
  if (!ok) throw new Error('no hunter');
  await wait(600);
  const say = (who, line) => G(([who, line]) => { const g = window.__game; g.say(who, line, g.clk.now()); }, [who, line]);
  // Only these two lines: other chatter is cleared, and the speakers' bubble gaps are reset.
  await G(() => { const g = window.__game; g.saidAt.clear(); g.saysLater.clear(); g.bubbles = []; g.s.toasts.length = 0; });
  await say({ kind: 'npc', id: 0 }, 'Lovely day, huh?');
  await say({ kind: 'hunter', id: await G(() => window.__radioIds.h) }, '📻 Hoodie on the run!');
  // Software GL is slow: hold the lines (and the flash) up long enough to photograph.
  await G(() => { const g = window.__game; for (const b of g.bubbles) b.until += 60000; window.__flash = g.radio; });
  const flash = () => G(() => { const g = window.__game; g.radio = { ...window.__flash, id: window.__flash.id + (++window.__fn || 1) * 1000 }; g.emit(); });
  console.log('said', JSON.stringify(await G(() => window.__game.bubbles.map((b) => b.say))));
  await flash(); await wait(160);
  await p.screenshot({ path: `${out}/${gfx}-${ui}-0-crackle.png` });
  await wait(300); await flash(); await wait(700);
  await p.screenshot({ path: `${out}/${gfx}-${ui}-1-radio.png` });
  console.log(JSON.stringify(await G(() => ({ bubbles: window.__game.bubbles.map((b) => b.say), radio: window.__game.radio }))));
  if (errs.length) console.log('ERRORS', errs);
  await b.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
