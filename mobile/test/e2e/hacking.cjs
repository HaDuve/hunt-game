// Hacking scenes proof shots (hacking audit): a hack in a booth step by step, a chase past a booth, a fake tip, the ping on a decoy and
// on you, the radar view with hunters near and far, four hacks at once and the scout drone, on a clock stepped by hand.
// node hacking.cjs <webDir> <outDir> [w] [h] [en|de] [scene,scene…]
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const { enter, load, roomsOf } = require('./rooms.cjs');
const [dir, out, W = 390, H = 844, lang = 'en', only = ''] = process.argv.slice(2);
(async () => {
  const srv = await serve(dir), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const phone = +W < 600, ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: 2, hasTouch: phone, isMobile: phone, locale: lang === 'de' ? 'de-DE' : 'en-US' });
  await ctx.addInitScript((c) => {
    try { localStorage.setItem('survive.settings', JSON.stringify(c)); } catch { /* private mode */ }
    const now = performance.now.bind(performance), date = Date.now, raf = window.requestAnimationFrame.bind(window); let held = null, q = [], d0 = 0;
    performance.now = () => held ?? now(); Date.now = () => (held === null ? date() : d0 + held); window.requestAnimationFrame = (f) => (held === null ? raf((t) => (held === null ? f(t) : q.push(f))) : q.push(f));
    const later = window.setTimeout.bind(window); window.setTimeout = (f, ms, ...a) => later(f, held !== null && ms >= 500 ? ms * 20 : ms, ...a); // drawing a frame takes far longer than it lasts
    window.__hold = () => { held = now(); d0 = date() - held; };
    window.__step = (ms, n) => { for (let i = 0; i < n; i++) { held += ms; const l = q; q = []; for (const f of l) f(held); } };
  }, { controls: phone ? 'thumbs' : 'mouse', lang });
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message));
  const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms);
  await p.goto(srv.url); await p.waitForFunction(() => window.__game, null, { timeout: 60000 }); await wait(800);
  await G(() => window.__game.introDone()); await wait(400); await G(() => window.__game.skipLineup()); await wait(400); await G(() => window.__game.breakoutSkip());
  for (let i = 0; i < 60 && !(await G(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; })); i++) await wait(300);
  await load(G, 0);
  const c = await G(() => {
    const g = window.__game, s = g.s, C = window.__city, d = C[s.d].grid.cells('T').length ? s.d : C.findIndex((x) => x.grid.cells('T').length);
    s.d = d; g.closeControls(); g.skipTips(); g.tip = null; g.tipsOff = true; g.setSpeed(1);
    const q = C[d].grid.cells('T')[0]; return { x: q.x, y: q.y };
  });
  await wait(600); await G(() => window.__hold());
  /** You at the booth's door at one in the afternoon, in a worker's clothes, nobody near. */
  const reset = () => G((c) => {
    const g = window.__game, s = g.s, r = s.runner;
    s.t = Math.floor(s.t / 1440) * 1440 + 13 * 60; s.wanted = 0; s.leads = []; s.flow = null; s.callWarn = null; s.scout = null; s.ping = { next: 1e9, warned: false, last: null, decoy: null };
    s.hackFx = {}; s.buffs = {}; s.jokerReady = {}; s.jokerLive = {}; s.revealUntil = 0; s.draft = null; s.trade = null; s.lastPing = undefined; if (s.rpg) s.rpg.picks = 0;
    for (const n of s.npcs) if (n && Math.hypot(n.pos.x - c.x * 8, n.pos.y - c.y * 8) < 60) { n.pos = { x: 2, y: 2 }; n.path = []; }
    s.hunters.forEach((h) => { h.pos = { x: 2, y: 2 }; h.path = []; h.mode = 'patrol'; h.suspicion = 0; h.blindUntil = 1e9; h.district = (s.d + 1) % 5; });
    Object.assign(r, { look: 'worker', current: null, idle: null, queue: [], path: [], stun: 0, hiding: false, pos: { x: c.x * 8 + 4, y: c.y * 8 + 7 }, needs: { hunger: 90, thirst: 90, energy: 90 } });
    s.used = {}; g.overview = null; g.lvl = null; g.lvlQueue = []; g.pops = []; g.jOpen = false; g.setSpeed(1); g.emit();
  }, c);
  const step = async (n, ms = 1000 / 30) => { await G(([ms, n]) => { window.__game.tip = null; window.__step(ms, n); }, [ms, n]); await wait(150); };
  // Cues play on the browser's own clock: hold each one in the middle of its life.
  const shot = async (name) => { await G(() => { for (const a of document.getAnimations()) { const d = a.effect.getTiming().duration; if (d >= 1100 && d <= 1800 && a.effect.getTiming().iterations === 1) { a.pause(); a.currentTime = d * 0.45; } } }); await p.screenshot({ path: `${out}/${name}-${W}${lang === 'de' ? '-de' : ''}.jpg`, type: 'jpeg', quality: 88 }); console.log(name); };
  const verb = (v, dest) => G(([c, v, dest]) => { const s = window.__game.s, at = { x: c.x * 8 + 4, y: c.y * 8 + 7 }; s.runner.queue = [{ kind: 'spot', spot: 'phone', verb: v, dest, at }]; s.flow = { key: `phone:${c.x},${c.y}`, done: v === 'tip' ? ['tip'] : ['jack', 'stay', 'finish'].slice(0, dest), danger: false, at }; }, [c, v, dest]);
  const hunters = (at) => G((at) => { const s = window.__game.s, r = s.runner, g = window.__city[s.d].grid; at.forEach(([x, y, mode], i) => { const h = s.hunters[i]; if (!h) return; h.district = s.d; h.pos = g.nearestWalkable({ x: r.pos.x + x, y: r.pos.y + y }); h.blindUntil = 0; h.mode = mode ?? 'patrol'; h.path = []; h.target = { ...r.pos }; h.chaseStart = s.t; h.chaseUntil = h.giveUpAt = s.t + 60; h.repathAt = 0; h.z = 0; }); }, at);
  const run = (j) => G((j) => { const g = window.__game, s = g.s; s.jokers = [j]; s.jokerReady = {}; g.openJokers(); g.toggleUpload(0); g.confirmJoker(); g.uploadFrame(5); g.setSpeed(1); }, j);
  const scenes = {
    jack: async () => {
      // The game's own taps, step after step: what you see is what a player sees.
      const word = () => G(() => window.__game.shown()?.step.id ?? null);
      await step(15); console.log(await word()); await shot('jack-0');
      for (const d of [1, 2, 3]) {
        await G(() => window.__game.act()); await step(d === 1 ? 50 : 12); await shot(`jack-${d}`);
        for (let i = 0; i < 40 && (await G(() => !!window.__game.s.runner.current)); i++) await step(4);
        await step(12); console.log(await word()); if (d === 1) await shot('jack-between');
      }
      await shot('jack-done');
    },
    tip: async () => { await hunters([[-60, 40]]); await verb('tip'); await step(45); await shot('tip'); for (let i = 0; i < 40 && (await G(() => !!window.__game.s.runner.current)); i++) await step(4); await step(10); await shot('tip-cue'); },
    chase: async () => { await hunters([[12, 3, 'chase']]); await step(14); await shot('chase'); },
    decoy: async () => { await run('decoy'); await step(20); await G((c) => { const s = window.__game.s; s.runner.pos = window.__city[s.d].grid.nearestWalkable({ x: c.x * 8 + 22, y: c.y * 8 + 7 }); }, c); await step(12); await G(() => { const s = window.__game.s; s.ping.next = s.t + 0.05; }); await step(16); await shot('ping-decoy'); },
    ping: async () => { await G(() => { const s = window.__game.s; s.ping.next = s.t + 0.05; s.ping.warned = true; }); await step(16); await shot('ping-you'); },
    near: async () => { await hunters([[-14, 8], [18, -8], [10, 22], [-20, -16]]); await run('reveal'); await step(40); await shot('radar-near'); },
    far: async () => { await hunters([[-18, 10], [70, -40], [40, 80], [-90, -30]]); await run('reveal'); await step(40); await shot('radar-far'); },
    four: async () => { await G(() => { const s = window.__game.s; for (const [i, j] of ['coffee', 'badge', 'coin', 'scanner'].entries()) { s.buffs[j] = s.t + 40 + i * 35; s.hackFx[j] = { at: s.t - 20, until: s.t + 200 }; } }); await step(15); await shot('four'); },
    short: async () => { await hunters([[26, 6, 'chase']]); await run('adrenaline'); await step(12); await shot('adrenaline'); },
    drone: async () => { await run('scout'); await step(45); await shot('drone'); },
    useless: async () => { await run('flashbang'); await step(16); await shot('useless'); },
    desk: async () => {
const q = (await roomsOf(G)).find((o) => o.kind === 'library'); if (!q) return console.log('no library');
      await enter(G, { ...q, hour: 13 }); await step(25);
      // The computer's own step, walked up to and done as a tap does it.
      await G(() => { const g = window.__game, o = g.objectsHere().find((x) => x.piece === 'computer'); g.s.used = {}; g.take({ kind: 'spot', spot: o.spot, p: o.p, piece: o.piece, ref: { spot: o.spot, p: o.p, piece: o.piece } }); });
      for (let i = 0; i < 30 && !(await G(() => !!window.__game.s.runner.current)); i++) await step(4);
      await step(30); await shot('desk-1');
      for (let i = 0; i < 40 && (await G(() => !!window.__game.s.runner.current)); i++) await step(4);
      await step(16); await G(() => window.__game.act()); await step(18); await shot('desk-2');
    },
  };
  for (const [name, f] of Object.entries(scenes)) if (!only || only.split(',').includes(name)) { await reset(); await step(20); await f(); }
  await b.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
