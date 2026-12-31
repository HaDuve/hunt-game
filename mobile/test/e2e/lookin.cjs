// A hunter with a reason goes into a place and looks (lookin.ts): seen from the street, from a table in a café, and from a shelter bed at night.
// node lookin.cjs <webDir> <outDir> <mouse|touch>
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
  // This machine draws slowly: a word in the lane stays up for its picture.
  await G(() => { const l = window.__game.lane, add = l.add.bind(l); l.add = (...a) => { add(...a); for (const x of l.queue) x.ms = 12000; }; });
  const word = () => p.waitForFunction(() => window.__game.lane.lines.length, null, { timeout: 8000 }).catch(() => console.log('no word in the lane')).then(() => wait(300));
  const shot = (n) => p.screenshot({ path: `${out}/${n}-${mode}.png` });
  /** You in the first room of kind `cell` (or on the street before it), one hunter down the street with `lead`, at `hour`. */
  const stage = (cell, hour, lead, inside) => G(([cell, hour, lead, inside]) => {
    const g = window.__game, s = g.s, c = window.__city[s.d], grid = c.grid, rows = grid.rows, r = s.runner, mid = { x: rows[0].length / 2, y: rows.length / 2 };
    let room = null;
    for (let y = 0; y < rows.length; y++) for (let x = 0; x < rows[0].length; x++) if (rows[y][x] === cell && (cell !== 'c' || ['cafe', 'cafeIn', 'coffeeKiosk', undefined].includes(c.places?.get(y * grid.CW + x)))) { const d = Math.hypot(x - mid.x, y - mid.y); if (!room || d < room.d) room = { x, y, d }; }
    const [dx, dy] = [[1, 0], [0, 1], [-1, 0], [0, -1]].find(([a, b]) => rows[room.y + b][room.x + a] === 'd');
    const step = grid.nearestWalkable({ x: (room.x + 2 * dx) * 8 + 4 - dx * 3, y: (room.y + 2 * dy) * 8 + 4 - dy * 3 }), at = grid.nearestWalkable({ x: room.x * 8 + 4, y: room.y * 8 + 4 });
    s.rpg = undefined; s.draft = null; s.t = Math.floor((window.__day ??= s.t) / 1440) * 1440 + hour * 60; s.corp = undefined; s.chase = s.hunt = s.track = null; s.comb = null; s.wanted = 0; s.knownLook = null; s.leads = []; s.ping.next = s.t + 400; s.ping.skipped = s.t; s.ping.last = null;
    s.walkers = []; s.walkerAt = 1e9; s.toasts = []; s.lookedIn = {}; s.bedRounds = {}; for (let y = 0; y < rows.length; y++) for (let x = 0; x < rows[0].length; x++) if (rows[y][x] === 'z' && (x !== room.x || y !== room.y)) s.bedRounds[`${s.d}:${x},${y}`] = Math.floor(s.t / 1440); s.speed = undefined; s.rivals = [];
    r.look = 'visitor'; r.path = []; r.queue = []; r.current = null; r.idle = null; r.sleep = null; r.oocUntil = 0; r.needs = { hunger: 100, thirst: 100, energy: 30 };
    r.pos = inside ? grid.nearestWalkable({ x: room.x * 8 + 3, y: room.y * 8 + 5 }) : grid.nearestWalkable({ x: step.x + 10 * dx + 7 * dy, y: step.y + 10 * dy + 7 * dx });
    s.hunters = window.__hunters.slice(0, 1);
    const h = s.hunters[0], far = c.streets.map((q) => ({ q, l: grid.path(q, step).length })).filter((q) => q.l > (inside ? 24 : 8)).sort((a, b) => a.l - b.l)[0].q;
    Object.assign(h, { district: s.d, base: undefined, road: undefined, op: undefined, pos: { ...far }, path: [], mode: lead ? 'investigate' : 'patrol', lead, target: lead ? { ...step } : null, tz: 0, giveUpAt: s.t + 90, repathAt: 0, suspicion: 0, blindUntil: 0, role: undefined, tail: undefined, comb: undefined, lookIn: undefined, doorsAgain: undefined, check: undefined, recheckAt: undefined });
    if (cell === 'z') r.sleep = { quality: 'couch' };
    g.lane.clear(); g.dayPending = null; g.setSpeed(1);
    return { room, at, step, me: r.pos, hunter: h.pos };
  }, [cell, hour, lead, inside]);
  const state = () => G(() => { const s = window.__game.s, h = s.hunters[0]; return { t: s.t, giveUp: h.giveUpAt, pos: h.pos, target: h.target, path: h.path.length, hiding: s.runner.hiding, paused: window.__game.paused(), speed: window.__game.speed, scale: window.__game.timeScale, mode: h.mode, lead: h.lead, lookIn: h.lookIn, tail: !!h.tail, check: !!h.check, sleep: s.runner.sleep, said: s.toasts.slice(-4).map((x) => x.text), result: s.result }; });
  const till = (f, what) => p.waitForFunction(f, null, { timeout: 150000 }).catch(async (e) => { await p.screenshot({ path: `${out}/never-${mode}.png` }); console.log('never', what, JSON.stringify(await state())); throw e; });

  console.log('street', JSON.stringify(await stage('c', 13, 'somebody sprinting', false)));
  // You watch from the street: for the hunter you are gone until the door is chosen.
  await G(() => { const s = window.__game.s; s.hunters[0].blindUntil = 1e9; s.runner.hiding = true; });
  await till(() => window.__game.s.hunters[0].lookIn, 'decides to go in'); await G(() => { window.__game.s.runner.hiding = false; }); await wait(500); await shot('1-goes-in');
  await till(() => window.__game.s.hunters[0].lookIn?.since !== undefined, 'looks'); await wait(300); await shot('2-looks-round');

  console.log('cafe', JSON.stringify(await stage('c', 21, 'somebody sprinting', true)));
  await till(() => window.__game.s.hunters[0].lookIn?.told, 'told'); await word(); await shot('3-coming-in');
  await till(() => window.__game.s.hunters[0].tail, 'looks at you'); await word(); await shot('4-stops-at-you');
  console.log('cafe after', JSON.stringify(await state()));

  console.log('bed', JSON.stringify(await stage('z', 28.6, null, true)));
  await wait(1200); await shot('5-asleep');
  await till(() => !window.__game.s.runner.sleep, 'woken'); await word(); await shot('6-woken');
  await till(() => window.__game.s.hunters[0].tail || window.__game.s.hunters[0].check, 'looks at you in the shelter'); await word(); await shot('7-bed-check');
  console.log('bed after', JSON.stringify(await state()));
  console.log('errors', errs.length, errs.slice(0, 3).join('\n'));
  await b.close(); srv.close?.();
  process.exit(errs.length ? 1 : 0);
})();
