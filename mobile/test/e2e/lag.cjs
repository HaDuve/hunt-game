// Where does the game stand still? Plays start, menus, a run's opening and trips to other districts, and lists every stretch in
// which no picture came (the "freeze"), with what the main thread did in it.
// The picture is drawn at a quarter of its size: a headless browser has no graphics chip, and only the game's own work counts here.
// node lag.cjs <webDir> [w] [h] [cpuThrottle=1] [out.json]   (export with --no-minify for readable names)
const { chromium } = require('playwright');
const fs = require('fs');
const serve = require('./serve.cjs');
const [dir, W = 390, H = 844, THROTTLE = 1, OUT] = process.argv.slice(2);
(async () => {
  const srv = await serve(dir);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: +(process.env.DPR ?? 0.25), hasTouch: +W < 600, isMobile: +W < 600 });
  await ctx.addInitScript(() => {
    localStorage.setItem('survive.intro', '1');
    const app = { skin: 1, hair: 3, len: 1, beard: false };
    localStorage.setItem('survive.meta', JSON.stringify({ v: 1, runs: 9, wins: 2, unlocked: ['oldtown', 'downtown', 'harbor', 'riverside', 'market', 'campus'], perks: ['bottle', 'burner'], slots: 3, loadout: ['bottle'],
      starts: [], fresh: null, nemesis: { name: 'Vex', app, rank: 2, traits: ['eagle'], caught: 3, since: 2 }, contacts: [{ name: 'Rosa', role: 'local', app, key: 'harbor', since: 4 }], offer: null, you: { alias: 'Moth', hood: 2 }, best: { days: 4, shards: 3 },
      crew: [{ alias: 'Moth', hood: 2, run: 7 }], lastCrew: [], ng: 0 })); localStorage.setItem('stc-tips-v1', '["you","hunter"]');
    window.__long = []; window.__links = 0;
    const link = WebGL2RenderingContext.prototype.linkProgram; WebGL2RenderingContext.prototype.linkProgram = function (q) { window.__links++; return link.call(this, q); };
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long.push({ at: e.startTime, ms: e.duration }); }).observe({ entryTypes: ['longtask'] });
  });
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  const cdp = await ctx.newCDPSession(p);
  if (+THROTTLE > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: +THROTTLE });
  await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 });
  const G = (f, a) => p.evaluate(f, a), res = {};
  /** Run one part and say how long the main thread was busy in one go. */
  const part = async (name, go, settle = 1500) => {
    await G(() => { window.__long = []; window.__links = 0; }).catch(() => {});
    await cdp.send('Profiler.start');
    const t0 = Date.now(); await go(); await p.waitForTimeout(settle);
    const { profile } = await cdp.send('Profiler.stop'), took = Date.now() - t0;
    const long = await G(() => window.__long), links = await G(() => window.__links);
    const byId = new Map(profile.nodes.map((n) => [n.id, n])), up = new Map(); for (const n of profile.nodes) for (const c of n.children ?? []) up.set(c, n.id);
    const total = new Map(), self = new Map();
    profile.samples.forEach((id, i) => {
      const ms = (profile.timeDeltas[i] ?? 0) / 1000, seen = new Set(), n0 = byId.get(id).callFrame.functionName || '(anon)';
      if (n0 === '(idle)') return; self.set(n0, (self.get(n0) ?? 0) + ms);
      for (let k = id; k !== undefined; k = up.get(k)) { const f = byId.get(k).callFrame, q = f.functionName || `anon:${f.lineNumber}`; if (!seen.has(q)) { seen.add(q); total.set(q, (total.get(q) ?? 0) + ms); } }
    });
    // The longest stretch without a pause, and what was in it.
    let run = 0, from = 0, best = [0, 0, 0];
    profile.samples.forEach((id, i) => { const ms = (profile.timeDeltas[i] ?? 0) / 1000, idle = ['(idle)'].includes(byId.get(id).callFrame.functionName); if (idle) { run = 0; from = i + 1; } else { run += ms; if (run > best[0]) best = [run, from, i]; } });
    const inIt = new Map(); for (let i = best[1]; i <= best[2]; i++) { const ms = (profile.timeDeltas[i] ?? 0) / 1000, seen = new Set(); for (let k = profile.samples[i]; k !== undefined; k = up.get(k)) { const f = byId.get(k).callFrame, q = f.functionName || `anon:${f.lineNumber}`; if (!seen.has(q)) { seen.add(q); inIt.set(q, (inIt.get(q) ?? 0) + ms); } } }
    const top = (m, n) => [...m].filter(([k]) => !k.startsWith('(root')).sort((a, c) => c[1] - a[1]).slice(0, n).map(([k, v]) => `${k} ${Math.round(v)}`);
    res[name] = { took, long: long.filter((l) => l.ms > 80).map((l) => Math.round(l.ms)), links, worst: Math.round(Math.max(0, ...long.map((l) => l.ms))), self: top(self, 10), total: top(total, 45), inWorst: top(inIt, 40) };
    console.log(`\n== ${name}: worst ${res[name].worst} ms, ${links} shaders built, over 80 ms: ${res[name].long.join(' ')}\n   self: ${res[name].self.join(' | ')}`); if (process.env.TOTAL) console.log(`   in the longest: ${res[name].inWorst.join(' | ')}`);
  };
  await part('start', async () => { await p.goto(srv.url); await p.waitForFunction(() => window.__game, null, { timeout: 90000 }); await p.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 60000 }); });
  await part('title, still', async () => {}, 6000);
  if (!process.env.TRIPS) {
  await part('settings', () => G(() => window.__game.openSettings()));
  await part('settings closed', () => G(() => window.__game.closeSettings()));
  await part('slots', () => G(() => window.__game.openSlots()));
  await part('slots closed', () => G(() => window.__game.closeSlots()));
  }
  await part('enter', () => G(() => window.__game.enter()), 2500);
  await part('deploy', () => G(() => window.__game.deploy()), 3000);
  await part('lineup done', () => G(() => window.__game.skipLineup()), 3000);
  await part('opening skipped', async () => { await p.waitForFunction(() => { const g = window.__game; g.breakoutSkip?.(); return g.screen === 'none' && !g.breakout && g.started; }, null, { timeout: 60000 }); }, 3000);
  await G(() => { const g = window.__game, s = g.s; g.skipTips(); g.tip = null; s.hunters = []; s.ping.next = 1e9; s.leads = []; });
  const go = () => G(() => {
    const g = window.__game, s = g.s; g.lvl = null; g.lvlQueue = []; const gr = window.__city[s.d].grid, rows = gr.rows, Wd = rows[0].length, Hd = rows.length;
    const cell = gr.cells('G').find((q) => { const side = q.y === 0 ? 'N' : q.y === Hd - 1 ? 'S' : q.x === 0 ? 'W' : q.x === Wd - 1 ? 'E' : null, to = side && window.__city[s.d].gates[side]; return to !== undefined && to !== null && side; });
    s.runner.pos = { x: cell.x * 8 + 4, y: cell.y * 8 + 4 }; s.runner.path = []; s.runner.queue = []; s.runner.current = null; s.escort = null;
  });
  const stuck = async (e) => { console.log('stuck:', await G(() => { const g = window.__game, s = g.s; return JSON.stringify({ d: s.d, screen: g.screen, speed: g.speed, paused: g.paused(), wait: g.world?.wait, next: g.world?.next, travel: s.travel, onboard: s.onboard, z: s.runner.z, pos: s.runner.pos, lvl: !!g.lvl, trade: !!g.trade, tip: g.tip?.key, over: g.overview, arrive: g.arriveFx, talk: !!s.talk, result: s.result, esc: !!s.escort, t: s.t }); })); throw e; };
  const trip = async () => { await go(); await p.waitForFunction(() => window.__game.s.travel, null, { timeout: 20000 }).catch(stuck); await p.waitForFunction(() => !window.__game.s.travel && !window.__game.arriveFx, null, { timeout: 30000 }).catch(stuck); };
  await part('district 1', trip, 2500);
  await G(() => { const g = window.__game; g.skipTips(); g.tip = null; g.lvl = null; g.lvlQueue = []; g.s.hunters = []; });
  await part('district 2', trip, 2500);
  await part('map', () => G(() => { window.__game.toggleMap?.(); }));
  if (OUT) fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
  if (errs.length) console.log('errors', errs);
  await b.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
