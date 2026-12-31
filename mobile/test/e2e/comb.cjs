// Two pings on one block: the hunters check every hiding place there, open the dumpster you are in, and look at everyone (comb.ts).
// node comb.cjs <webDir> <outDir> <mouse|touch>
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, mode] = process.argv.slice(2);
const phone = mode === 'touch', W = phone ? 390 : 1280, H = phone ? 844 : 800;
(async () => {
  const srv = await serve(dir);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, hasTouch: phone, isMobile: phone });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message + (errs.length ? '' : `\n${e.stack}`)));
  const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms);
  await p.goto(srv.url);
  await p.waitForFunction(() => window.__game, null, { timeout: 30000 });
  await wait(1000);
  // Straight to the street, the way mouse.cjs goes.
  await G(() => { const g = window.__game; g.enter(); g.introDone(); }); await wait(2000);
  await G(() => window.__game.deploy()); await wait(4200);
  await G(() => { const g = window.__game; if (g.screen === 'deploy') g.skipLineup(); }); await wait(600);
  await G(() => { const g = window.__game; if (g.breakout || g.screen === 'breakout') g.breakoutSkip(); g.closeControls(); }); await wait(2500);
  await G(() => { const g = window.__game; g.skipTips(); g.tip = null; g.tipsOff = true; g.dayPending = null; window.__hunters = g.s.hunters; g.s.hunters = []; }); await wait(1000);
  console.log('street', JSON.stringify(await G(() => { const g = window.__game; return { screen: g.screen, started: g.started, paused: g.paused() }; })));
  // Into the nearest dumpster with open street round it; nobody about.
  const bin = await G(() => {
    const g = window.__game, s = g.s, rows = window.__city[s.d].grid.rows, r = s.runner;
    s.ping.next = 1e9; s.leads = []; s.t = Math.floor(s.t / 1440) * 1440 + 13 * 60;
    let best = null;
    for (let y = 1; y < rows.length - 1; y++) for (let x = 1; x < rows[0].length - 1; x++) {
      if (rows[y][x] !== 'b') continue;
      const open = [[1, 0], [0, 1], [-1, 0], [0, -1]].filter(([dx, dy]) => rows[y + dy][x + dx] === '.').length, d = Math.hypot((x + 0.5) * 8 - r.pos.x, (y + 0.5) * 8 - r.pos.y);
      if (open >= 2 && (!best || d < best.d)) best = { x, y, d };
    }
    const at = { x: best.x * 8 + 4, y: best.y * 8 + 4 };
    window.__npcs = s.npcs; s.npcs = []; s.hunters = []; r.needs = { hunger: 100, thirst: 100, energy: 100 };
    r.pos = window.__city[s.d].grid.nearestWalkable(at); r.path = []; r.queue = [{ kind: 'spot', spot: 'bin', verb: 'hide', at }];
    g.setSpeed(1);
    return { x: best.x, y: best.y };
  });
  await p.waitForFunction(() => window.__game.s.runner.hiding, null, { timeout: 20000 }).catch(async (e) => { console.log('not in', JSON.stringify(await G(() => { const g = window.__game, r = g.s.runner; return { paused: g.paused(), tip: g.tip?.key, lvl: !!g.lvl, speed: g.speed, q: r.queue, cur: r.current, pos: r.pos, z: r.z }; }))); throw e; });
  await wait(1500);
  // This machine draws slowly: the word in the lane stays up for its picture.
  const word = async () => { await p.waitForFunction(() => window.__game.lane.lines.length, null, { timeout: 8000 }).catch(() => console.log('no word in the lane')); await G(() => { for (const l of window.__game.lane.lines) l.ms = 4000; }); await wait(600); };
  const shot = (n) => p.screenshot({ path: `${out}/${n}-${mode}.png` });
  // Pinged here before, and now again. Two hunters stand a street away.
  await G((c) => {
    const g = window.__game, s = g.s, city = window.__city[s.d].grid, at = { x: c.x * 8 + 4, y: c.y * 8 + 4 };
    s.hunters = window.__hunters;
    // On the street, not at their HQ (corp.ts).
    s.corp = undefined; for (const h of s.hunters) h.base = h.road = h.op = undefined;
    s.hunters.forEach((h, i) => { h.district = i < 2 ? s.d : (s.d + 1) % window.__city.length; h.mode = 'patrol'; h.path = []; h.pos = city.nearestWalkable({ x: at.x + (i ? -26 : 26), y: at.y + 10 }); });
    s.runner.look = 'visitor';
    s.ping.trail = [{ d: s.d, at, r: 14, t: s.t - 400 }]; s.ping.next = s.t;
  }, bin);
  await p.waitForFunction(() => window.__game.s.comb, null, { timeout: 30000 });
  await word(); await shot('1-ping');
  console.log('places', JSON.stringify(await G(() => window.__game.s.comb.stops.map((x) => x.kind))));
  await p.waitForFunction(() => { const s = window.__game.s, r = s.runner; return !r.hiding || s.hunters.some((h) => h.comb && h.comb.since !== undefined && Math.hypot(h.pos.x - r.bin.x, h.pos.y - r.bin.y) < 8); }, null, { timeout: 60000 });
  await word(); await shot('2-at-the-lid');
  await p.waitForFunction(() => !window.__game.s.runner.hiding, null, { timeout: 60000 });
  await wait(350); await shot('3-found');
  console.log('found', JSON.stringify(await G(() => { const s = window.__game.s; return { mode: s.hunters[s.spotted.hunter].mode, lead: s.log.filter((e) => e.kind === 'spotted').pop().lead, result: s.result }; })));
  // Once more, in the open among three locals, at nine in the evening: they stop people, and one of them comes to you.
  await G(() => {
    const g = window.__game, s = g.s, city = window.__city[s.d].grid, r = s.runner, m = { x: city.W / 2, y: city.H / 2 }, far = (p) => Math.hypot(p.x - m.x, p.y - m.y);
    const clear = (p, q) => city.walkable(q) && city.lineOfSight(p, q);
    const at = window.__city[s.d].patrol.filter((p) => [-16, -8, 8, 16].every((x) => clear(p, { x: p.x + x, y: p.y }))).sort((a, b) => far(a) - far(b))[0];
    s.t = Math.floor(s.t / 1440) * 1440 + 21 * 60; s.chase = null; s.hunt = null; s.track = null; s.wanted = 0; s.knownLook = null; s.result = null; s.comb = null; s.walkers = []; s.walkerAt = 1e9;
    r.look = 'visitor'; r.pos = { ...at }; r.path = []; r.queue = []; r.current = null; r.oocUntil = 0; r.hiding = false; r.bin = null;
    s.npcs = window.__npcs.slice(0, 3);
    s.npcs.forEach((n, i) => { n.district = s.d; n.pos = city.nearestWalkable({ x: at.x + 7 + i * 3, y: at.y + (i % 2 ? 2 : -2) }); n.path = []; n.idleUntil = 1e9; });
    s.hunters.forEach((h, i) => { h.mode = 'patrol'; h.path = []; h.target = null; h.lead = null; h.suspicion = 0; h.blindUntil = 0; h.role = h.tail = h.comb = undefined; if (i < 2) h.pos = city.nearestWalkable({ x: at.x + (i ? -16 : 16), y: at.y }); });
    s.ping.trail = [{ d: s.d, at, r: 14, t: s.t - 400 }]; s.ping.next = s.t; s.ping.decoy = null;
  });
  await p.waitForFunction(() => window.__game.s.hunters.some((h) => h.comb?.face?.since !== undefined), null, { timeout: 40000 }).catch(async (e) => { console.log('nobody looked at', JSON.stringify(await G(() => { const s = window.__game.s; return { paused: window.__game.paused(), result: s.result, ping: s.ping.next - s.t, comb: s.comb && { seen: s.comb.seen, stops: s.comb.stops.length }, crew: s.hunters.slice(0, 2).map((h) => [h.mode, h.lead, h.comb, h.tail, h.pos]), me: s.runner.pos, npcs: s.npcs.map((n) => n.pos) }; }))); throw e; });
  await shot('4-looks-at-a-local');
  await p.waitForFunction(() => window.__game.s.hunters.some((h) => h.tail), null, { timeout: 40000 });
  await word(); await shot('5-comes-to-you');
  console.log('people', JSON.stringify(await G(() => { const s = window.__game.s; return { seen: s.comb?.seen, crew: s.hunters.filter((h) => h.tail || h.comb).map((h) => [h.mode, Math.round(h.suspicion), !!h.tail]), spotted: s.spotted?.t === s.t }; })));
  console.log('errors', errs.length, errs.slice(0, 3).join('\n'));
  await b.close(); srv.close?.();
  process.exit(errs.length ? 1 : 0);
})();
