// Every stage a chat can reach (decisions 218, 219), one shot each: who you tap, the walk up, the four stages, sharing, the last no,
// the couch, the ride, a friend pointing out a hunter, and a hunter ending it.
// node chatstages.cjs <webDir> <outDir> [lang=en|de] [part: odd = only the last two]
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, lang = 'en', part = 'all'] = process.argv.slice(2);
(async () => {
  const srv = await serve(dir), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  await ctx.addInitScript((l) => { try { localStorage.setItem('survive.settings', JSON.stringify({ controls: 'thumbs', lang: l })); } catch { /* private mode */ } }, lang);
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message));
  const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms);
  await p.goto(srv.url); await p.waitForFunction(() => window.__game, null, { timeout: 30000 }); await wait(1000);
  await G(() => window.__game.introDone()); await wait(500); await G(() => window.__game.skipLineup()); await wait(500); await G(() => window.__game.breakoutSkip());
  for (let i = 0; i < 40 && !(await G(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; })); i++) await wait(300);
  await wait(4000);
  const shot = async (n) => {
    const m = await G(() => { const g = window.__game, m = g.mark(), s = g.s; return `${m ? [m.step.word, m.step.gain, m.step.loss, m.going ? 'on the way' : '', m.chat ? `${m.chat.stage}/${m.chat.next}/${m.chat.risk}` : ''].join(' | ') : 'no pill'} · says: ${g.bubbles.map((b) => b.say).join(' / ')}`; });
    console.log(n, '·', m); await G(() => { for (const b of window.__game.bubbles) b.until += 1e6; }); await wait(120); await p.screenshot({ path: `${out}/${lang}-${n}.png` });
  };
  /** One person, you beside them (`away`: some tiles off), the clock at `h`; `n` and `talk` set the scene. */
  const scene = async ({ h = 13, away = 3, n = {}, needs = 100, talk = null, pin = null, wanted = 0 }) => {
    await G((o) => {
      const g = window.__game, s = g.s, r = s.runner, gr = window.__city[s.d].grid;
      g.overview = null; g.skipTips(); g.tip = null; g.lvl = null; if (s.rpg) s.rpg.picks = 0; g.cues.dayCard = null; g.cues.dayPending = null; g.cues.bubbles = []; g.cues.saidAt.clear(); g.cues.saysLater.clear(); g.flowThing = null; g.picked = null;
      s.hunters = window.__h ??= s.hunters; if (!window.__h.length) throw new Error('no hunters'); s.hunters = [];
      s.ping.next = 1e9; s.leads = []; s.wanted = o.wanted; g.gpsPin = null; if (o.pin !== null) g.setPin((s.d + 1) % window.__city.length, 0.5, 0.5); s.pin = g.gpsPin?.d ?? null; s.callWarn = null; s.stay = null; s.onboard = null; s.goal = null; s.result = null; for (const x of s.rivals ?? []) x.body = undefined;
      Object.assign(s, { flow: null, talk: null, travel: null, escort: null, t: Math.floor(s.t / 1440) * 1440 + o.h * 60 });
      Object.assign(r, { look: 'local', current: null, idle: null, sleep: null, hiding: false, queue: [], path: [], drive: null, needs: { hunger: o.needs, thirst: o.needs, energy: 90 } });
      const w = window.__n ??= ['visitor', 'local', 'worker', 'cleaner'].map((k) => s.npcs.find((q) => q.role === k && !q.staff && !q.laundry && !q.fixer && !q.contact)).find(Boolean);
      if (!window.__at) {
        // A stretch of street with nothing else to use, so no other pill steps in.
        g.flowThing = null; const free = window.__city[s.d].streets.filter((p) => p.x > 40 && p.y > 60 && p.x < 180 && p.y < 200 && Object.values({ a: 0, b: 5, c: -5 }).every((k) => 'BbCclizFTKSPNL'.split('').every((c) => gr.spots(c).every((q) => Math.hypot(q.x - p.x - k, q.y - p.y) > 16))));
        free.sort((a, b) => Math.hypot(a.x - 110, a.y - 130) - Math.hypot(b.x - 110, b.y - 130)); window.__at = { ...(free[0] ?? gr.nearestWalkable({ x: r.pos.x + 8, y: r.pos.y })) };
      }
      for (const q of s.npcs) if (q !== w && Math.hypot(q.pos.x - window.__at.x, q.pos.y - window.__at.y) < 14) { q.pos = gr.nearestWalkable({ x: 20, y: 20 }); q.path = []; }
      Object.assign(w, { pos: { ...window.__at }, path: [], idleUntil: 1e9, affinity: 0, loyal: false, tipped: true, warmUntil: 0, snubUntil: 0, suspiciousUntil: 0, hostileUntil: 0, bigAt: 0, favourAt: 0, lookoutAt: 0, stock: { food: 1, water: 1, couch: 1 } }, o.n);
      r.pos = gr.nearestWalkable({ x: window.__at.x + o.away, y: window.__at.y + (o.away > 5 ? o.away : 0) });
      if (o.talk) { s.talk = { npc: w.id, on: true, last: s.t - 4, max: 3, patience: 3, ...o.talk }; s.flow = { key: `npc:${w.id}`, done: ['chat'], danger: false, at: { ...w.pos } }; g.flowThing = { kind: 'npc', id: w.id }; }
      g.look(); g.setSpeed(0);
    }, { h, away, n, needs, talk, pin, wanted });
    await wait(1900);
  };
  const run = () => G(() => { window.__game.setSpeed(1); });
  /** Lets lines come one after another until `done`, holding the scene where it is. */
  const until = async (done, hold) => { await run(); for (let i = 0; i < 90 && !(await G(done)); i++) { await G((h) => { const g = window.__game, s = g.s; if (s.talk) { Object.assign(s.talk, h.talk); Object.assign(window.__n, h.n); s.talk.last = -1e9; g.cues.saidAt.clear(); } }, hold); await wait(60); } await wait(350); };
  const take = () => G(() => { const g = window.__game; g.stepSince = -1e9; g.take({ kind: 'npc', id: window.__n.id }); });
  if (part === 'all') {
    await scene({}); await shot('01-at-ease');
    await scene({ h: 23 }); await shot('02-tired');
    await scene({ n: { suspiciousUntil: 1e9 } }); await shot('03-suspicious');
    await scene({ n: { hostileUntil: 1e9 } }); await shot('04-hostile');
    await scene({ away: 12 }); await take(); await wait(250); await shot('05-on-the-way');
    await scene({}); await take(); await wait(500); await shot('06-hello');
    await scene({ talk: { patience: 2 } }); await shot('07-stranger');
    await scene({ n: { affinity: 1 }, talk: {}, pin: 1 }); await shot('08-warm-day');
    await scene({ h: 23, n: { affinity: 1 }, talk: {} }); await shot('09-warm-night');
    await scene({ n: { affinity: 2 }, talk: {} }); await shot('10-friend');
    await scene({ n: { affinity: 3, loyal: true }, talk: { patience: 99 } }); await shot('11-loyal-nothing-left');
    await scene({ n: { affinity: 3, loyal: true }, talk: { patience: 99 } });
    await G(() => { const s = window.__game.s, h = window.__h[0], n = window.__n; Object.assign(h, { district: s.d, mode: 'patrol', pos: window.__city[s.d].grid.nearestWalkable({ x: n.pos.x + 44, y: n.pos.y - 40 }), path: [], suspicion: 0, blindUntil: 1e9 }); s.hunters = [h]; window.__game.look(); });
    await wait(400); await shot('12-loyal-lookout');
    await until(() => !!window.__game.s.talk?.point, { talk: {}, n: {} }); await wait(450); await shot('13-loyal-points');
    await scene({ needs: 40, talk: { patience: 2 } }); await shot('14-share-stranger');
    for (let k = 0; k < 6; k++) {
      await scene({ needs: 40, n: { affinity: 1 }, talk: {} }); if (!k) await shot('15-share-warm');
      await take(); await run(); for (let i = 0; i < 60 && !(await G(() => window.__n.favourAt > 0)); i++) await wait(100);
      if (await G(() => window.__n.favourAt > window.__game.s.t + 100)) break;
    }
    await wait(350); await shot('16-share-answer');
    await scene({ talk: { patience: 1 } }); await shot('17-last-no');
    await until(() => !window.__game.s.talk, { talk: { patience: 1 }, n: { affinity: 0, loyal: false } }); await shot('18-they-walk-off');
    await scene({ n: { affinity: 2 }, talk: {}, pin: 1 }); await shot('19-ride-offer');
    await take(); await run(); for (let i = 0; i < 60 && !(await G(() => !!window.__game.s.escort)); i++) await wait(100); await wait(700); await shot('20-ride-together');
    await scene({ n: { affinity: 1 }, talk: {} });
    await G(() => { const s = window.__game.s, h = window.__h[0], r = s.runner; Object.assign(h, { district: s.d, mode: 'patrol', pos: window.__city[s.d].grid.nearestWalkable({ x: r.pos.x + 9, y: r.pos.y + 1 }), path: [], suspicion: 99, blindUntil: 0, target: { ...r.pos } }); r.look = 'hacker'; s.hunters = [h]; });
    await run(); for (let i = 0; i < 60 && (await G(() => !!window.__game.s.talk)); i++) await wait(60); await wait(300); await shot('21-hunter');
    await scene({ h: 23, n: { affinity: 2 }, talk: {} }); await shot('22-couch-offer');
    await take(); await run(); for (let i = 0; i < 60 && !(await G(() => !!window.__game.s.escort)); i++) await wait(100); await wait(700); await shot('23-couch-together');
  }
  // Somebody who likes you sees you dig in a bin (decision 222): the pill warns, then a heart goes.
  await scene({ needs: 40, n: { affinity: 2 } });
  await G(() => {
    const g = window.__game, s = g.s, r = s.runner, c = window.__city[s.d], gr = c.grid, n = window.__n;
    const mid = (p) => Math.hypot(p.x - 110, p.y - 130), bin = [...gr.spots('b')].sort((a, b) => mid(a) - mid(b))[0], at = gr.nearestWalkable(bin);
    const far = c.streets.reduce((a, p) => (Math.hypot(p.x - at.x, p.y - at.y) > Math.hypot(a.x - at.x, a.y - at.y) ? p : a));
    for (const q of s.npcs) if (q !== n && Math.hypot(q.pos.x - at.x, q.pos.y - at.y) < 45) { q.pos = { ...far }; q.path = []; q.idleUntil = 1e9; }
    r.pos = { ...at }; n.pos = gr.nearestWalkable({ x: at.x + 8, y: at.y }); n.idleUntil = 1e9; window.__beside = { ...n.pos }; g.gpsPin = null;
    window.__bin = { kind: 'spot', spot: 'bin', p: bin }; g.picked = { x: window.__bin, at: { ...r.pos } }; g.look();
  });
  await wait(1900); await shot('24-friend-sees-you');
  await G(() => { const g = window.__game; g.stepSince = -1e9; g.take(window.__bin); });
  for (let k = 0; k < 100 && (await G(() => window.__n.affinity === 2)); k++) { await G(() => { const g = window.__game, r = g.s.runner; Object.assign(window.__n, { shamedAt: 0, pos: { ...window.__beside }, path: [], idleUntil: 1e9 }); g.s.hunters = []; g.s.wanted = 0; g.tip = null; if (g.s.rpg) g.s.rpg.picks = 0; g.lvl = null; if (r.hiding || r.current?.action.verb === 'hide' || (!r.current && !r.queue.length)) { Object.assign(r, { hiding: false, bin: null, current: null, queue: [] }); g.s.flow = null; r.needs.hunger = 40; g.s.used = {}; g.stepSince = -1e9; g.take(window.__bin); } g.setSpeed(1); }); await wait(200); }
  await G(() => { const g = window.__game; g.setSpeed(0); g.lvl = null; if (g.s.rpg) g.s.rpg.picks = 0; });
  await wait(400); await shot('25-likes-you-less');
  await b.close(); srv.close();
})();
