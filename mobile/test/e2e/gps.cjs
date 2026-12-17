// GPS goals (decision 138): a stray tap parks a couch / lift / safehouse walk on your GPS. Saves screenshots of each scene.
// node gps.cjs <webDir> <outDir> [w] [h] [scale]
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
  // No hunters around: this is about the GPS, not the chase.
  const setup = () => {
    const g = window.__game, s = g.s;
    s.hunters = []; s.ping.next = 1e9; s.leads = [];
    s.t = Math.floor(s.t / 1440) * 1440 + 20 * 60;
    const n = s.npcs.filter((x) => x.district === s.d && !x.staff).sort((a, b) => Math.hypot(a.pos.x - s.runner.pos.x, a.pos.y - s.runner.pos.y) - Math.hypot(b.pos.x - s.runner.pos.x, b.pos.y - s.runner.pos.y))[0];
    n.pos = { x: s.runner.pos.x + 2, y: s.runner.pos.y }; n.path = []; n.loyal = true; n.stock.couch = 1;
    s.talk = { npc: n.id, patience: 99, last: s.t };
    return n.id;
  };
  const id = await G(setup);
  const start = await G(() => ({ ...window.__game.s.runner.pos }));
  // Tile → screen, as the renderer places it.
  const tapTile = (tp) => G((tp) => { const g = window.__game, v = g.view, c = { x: (tp.x + 0.5) / 8, y: (tp.y + 0.5) / 8 }; g.tap(v.w / 2 + (c.x - c.y - (v.cam.x - v.cam.y)) * v.tw / 2, v.cy + (c.x + c.y - (v.cam.x + v.cam.y)) * v.tw / 4); }, tp);
  await G((id) => { const g = window.__game; g.npcMenu(id); const m = g.menu(); g.pickItem(m.items.find((i) => i.label.includes('ouch'))); }, id);
  await wait(2600); await shot('01-couch-overview');
  await G(() => window.__game.endOverview());
  await wait(2200);
  // A stray tap off to the side.
  // Any walk tap parks it; a tap that opens a menu doesn't, so try a few street tiles.
  for (const tp of [start, ...(await G(() => window.__game.s.runner.path.filter((_, i) => i % 5 === 4)))]) {
    if (await G(() => !!window.__game.s.goal)) break;
    await G(() => { const g = window.__game; g.menu = null; });
    await tapTile(tp); await wait(150);
  }
  await G(() => { window.__game.menu = null; });
  await wait(1800); await shot('02-gps-parked');
  const st = await G(() => { const s = window.__game.s; return { goal: !!s.goal, escort: !!s.escort, toasts: s.toasts.slice(-3).map((t) => t.text) }; });
  console.log('parked', JSON.stringify(st));
  await G(() => window.__game.toggleMap()); await wait(800); await shot('03-gps-map');
  await G(() => window.__game.closeMap());
  // 📡 zoom-out: the goal keeps its gold ring there too.
  await G(() => { const g = window.__game; g.s.revealUntil = g.s.t + 60; g.overview = { phase: 'out', t0: g.frameNow, kind: 'radio' }; g.emit(); });
  await wait(2200); await shot('04-gps-radar');
  await G(() => window.__game.endOverview()); await wait(1200);
  // Tap the pin: on we go, no second pull-back.
  await tapTile(await G(() => window.__game.s.goal.at));
  await wait(1500); await shot('05-resumed');
  const st2 = await G(() => { const g = window.__game, s = g.s; return { goal: !!s.goal, escort: !!s.escort, overview: !!g.overview }; });
  console.log('resumed', JSON.stringify(st2));
  // Stray too far from them: it's off.
  await G(() => { const s = window.__game.s; s.goal = { ...s.escort, d: s.d }; s.escort = null; const n = s.npcs[s.goal.npc]; s.runner.pos = { x: n.pos.x + 30, y: n.pos.y }; s.runner.path = []; });
  await wait(1500); await shot('06-lost');
  console.log('lost', JSON.stringify(await G(() => { const s = window.__game.s; return { goal: !!s.goal, toasts: s.toasts.slice(-2).map((t) => t.text) }; })));
  // A lift parked on the GPS: the car itself is the pin.
  await G(() => { const s = window.__game.s, n = s.npcs.find((x) => x.district === s.d && !x.staff); n.pos = { ...s.runner.pos, x: s.runner.pos.x + 3 }; n.path = []; s.goal = { npc: n.id, at: { x: s.runner.pos.x + 3, y: s.runner.pos.y + 14 }, since: s.t, lift: s.d === 0 ? 1 : 0, d: s.d }; });
  await wait(1500); await shot('07-lift-parked');
  await G(() => { const g = window.__game; g.overview = { phase: 'out', t0: g.frameNow, kind: 'bed' }; g.emit(); });
  await wait(1500); await shot('08-lift-zoom');
  console.log('errors', JSON.stringify(errs.slice(0, 10)));
  await b.close(); srv.close();
})();
