// The bugs in a friend's home (decision 344), played on a clock of its own so every picture is taken in time: the question, the house on the map, the
// beat of your phone, the light from the window, the first bug, the second (KIND=robot; router, with the curtain drawn; or still, with the TV on), what to do with it, and sleep.
// KIND=look only takes three pictures of the flat. PLAY=loud stands in the light until they come in. PICK=1 keeps the bug instead of telling it a lie. FILM=<n> also saves every n-th frame (50 ms each).
// node bug.cjs <webDir> <outDir> [lang=en|de] [w=390] [h=844] [seed=7]
const { chromium } = require('playwright'), fs = require('fs');
const serve = require('./serve.cjs');
const [dir, out, lang = 'en', W = 390, H = 844, SEED = 7] = process.argv.slice(2), { KIND = 'robot', PLAY = 'good' } = process.env, PICK = +(process.env.PICK ?? 0), FILM = +(process.env.FILM ?? 0);
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const srv = await serve(dir), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), phone = +W < 600 || +H < 500;
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: phone && !FILM ? 2 : 1, hasTouch: phone, isMobile: phone });
  await ctx.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window), pn = performance.now.bind(performance), q = []; let off = 0, at = 0, held = false;
    performance.now = () => (held ? at : pn() + off); window.requestAnimationFrame = (f) => (held ? (q.push(f), q.length) : raf(() => f(performance.now())));
    window.__hold = () => { at = performance.now(); held = true; }; window.__free = () => { off = at - pn(); held = false; for (const f of q.splice(0)) raf(() => f(performance.now())); }; window.__step = (ms) => { at += ms; for (const f of q.splice(0)) f(at); };
  });
  await ctx.addInitScript((a) => { try { localStorage.setItem('survive.settings', JSON.stringify({ ...(a.phone ? { controls: 'thumbs' } : {}), lang: a.lang })); } catch { /* private mode */ } }, { lang, phone });
  const p = await ctx.newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms), tag = `${lang}-${W}-${KIND}${PLAY === 'loud' ? '-loud' : ''}`, shot = (n) => p.screenshot({ path: `${out}/${tag}-${n}.png` });
  await p.goto(srv.url); await p.waitForFunction(() => window.__game, null, { timeout: 30000 }); await wait(800);
  await G((q) => { const g = window.__game; g.runSeed = q; g.loadRun(q, g.setup); g.introDone(); }, +SEED); await wait(400); await G(() => window.__game.skipLineup()); await wait(400); await G(() => window.__game.breakoutSkip());
  for (let i = 0; i < 60 && !(await G(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; })); i++) await wait(200);
  await G(() => { const g = window.__game; g.skipTips(); g.closeControls(); g.tipsOff = true; }); await wait(1200);
  /** Nine in the evening, a friend with a couch beside you, and no hunter near. */
  await G(() => {
    const g = window.__game, s = g.s, r = s.runner, gr = window.__city[s.d].grid, st = window.__city[s.d].streets, n = window.__n = s.npcs.find((q) => !q.staff && !q.fixer && !q.contact && !q.informant); r.pos = { ...st[Math.floor(st.length / 2)] };
    s.hunters = []; s.rivals = []; s.clues = []; s.leads = []; s.ping.next = 1e9; s.t = 21 * 60; s.nosy = { [s.d]: 99 }; delete s.favourDay; s.lastFavour = undefined;
    for (const q of s.npcs) if (q !== n && Math.hypot(q.pos.x - r.pos.x, q.pos.y - r.pos.y) < 20) { q.pos = gr.nearestWalkable({ x: 170, y: 20 }); q.path = []; }
    Object.assign(n, { pos: gr.nearestWalkable({ x: r.pos.x + 3, y: r.pos.y }), path: [], idleUntil: 1e9, affinity: 2, loyal: false, laundry: undefined }); n.stock.couch = 1; n.bigAt = 0;
    Object.assign(r, { look: 'worker', current: null, path: [], idle: null, sleep: null, hiding: false, queue: [{ kind: 'npc', npc: n.id, verb: 'couch' }] }); s.talk = { npc: n.id, patience: 9, max: 9, last: s.t, on: false };
    setInterval(() => { s.runner.needs = { hunger: 90, thirst: 90, energy: 60 }; g.lvl = null; }, 50); g.cues.dayCard = null; g.look(); g.setSpeed(1);
  });
  for (let i = 0; i < 50 && !(await G(() => !!window.__game.s.sweep)); i++) await wait(200);
  await wait(900); await shot('1-ask');
  // The camera pulls back to the house by itself: the picture is of its widest moment.
  await G(() => { const g = window.__game; g.cues.dayCard = null; window.__hold(); g.answer(0); });
  for (let i = 0, was = 1e9; i < 160; i++) { const m = await G(() => { window.__step(50); return { tw: window.__game.view.tw, on: window.__game.overview?.phase }; }); if (i > 30 && m.on === 'out' && was - m.tw < 0.01) break; was = m.tw; }
  await shot('2-house'); console.log(tag, 'pulled back to', await G(() => { const g = window.__game; window.__free(); return `${g.view.tw.toFixed(1)} ${g.overview?.phase}`; }));
  for (let i = 0; i < 40 && (await G(() => !!window.__game.overview)); i++) await wait(200);
  await G(() => { const s = window.__game.s, e = s.escort; if (e) { s.runner.pos = { ...e.at }; s.runner.path = []; const n = s.npcs[e.npc]; n.pos = { ...e.at }; n.path = []; } });
  for (let i = 0; i < 60 && (await G(() => window.__game.s.sweep?.phase)) !== 'hunt'; i++) await wait(100);
  await G(() => { window.__game.cues.dayCard = null; window.__hold(); Object.assign(window.__game.s.sweep, { bug: 'books', win: 0 }); });
  // KIND=look: three pictures of the flat, set by hand: the light from the kitchen, the TV on, the curtain drawn.
  if (KIND === 'look') {
    for (const [n, set] of [['kitchen', { me: { x: 0.64, y: 1.66 }, win: 1, u: 0.5 }], ['tv', { me: { x: 1.4, y: 1.75 }, tv: 1, u: -3 }], ['curtain', { me: { x: 0.44, y: 0.2 }, shut: true, u: -3 }]]) {
      await G((q) => { const g = window.__game, s = g.s, e = s.sweep; Object.assign(e, { me: q.me, way: [], push: null, win: q.win ?? 0, pass: s.t - q.u * 11 + 5, told0: true, warned: true, lit: 0, got: s.t + 99, shut: !!q.shut, tv: q.tv ? s.t + 30 : 0 }); g.speed = 1; for (let i = 0; i < 26; i++) window.__step(50); }, set);
      await shot(n);
    }
    console.log(tag, 'errors', JSON.stringify(errs.slice(0, 4))); await b.close(); srv.close(); return;
  }
  const seen = new Set(), once = async (n, on) => { if (on && !seen.has(n)) { seen.add(n); await shot(n); } }; let after = 0, found = 0, extra = 0;
  for (let i = 0; i < 1100 && after < 60; i++) {
    const m = await G(([kind, play, pick]) => {
      const g = window.__game, s = g.s, e = s.sweep, W2 = window; if (!e) { W2.__step(50); return { phase: null, sleep: !!s.runner.sleep, loyal: W2.__n.loyal }; }
      if (e.got1 && !W2.__set) { W2.__set = 1; e.bug = { robot: 'robot', router: 'oven', still: 'bed' }[kind]; e.router = kind === 'router'; e.talks = s.t + 6; }
      const h = s.stay.house, v = g.view, u = (s.t - e.pass) / 11, light = u > -0.45 && u < 1, dist = (a, c) => Math.hypot(a.x - c.x, a.y - c.y), go = (x, y) => { const X = h.x + x, Y = h.y + y, k = v.tw / 2; g.tap(v.w / 2 + (X - Y - (v.cam.x - v.cam.y)) * k, v.cy + (X + Y - (v.cam.x + v.cam.y)) * (v.tw / 4)); };
      if (e.phase === 'hunt' && !e.look) {
        const at = e.bug === 'robot' ? e.robot : e.more ? { x: 0.19, y: 0.52 } : kind === 'router' && !e.shut ? { x: 0.44, y: 0.2 } : kind === 'still' && !e.tv ? { x: 1.33, y: 0.29 } : e.bug === 'oven' ? { x: 0.31, y: 1.76 } : { x: 1.4, y: 1.75 }, safe = e.win ? (e.bug === 'bed' ? { x: 1.4, y: 1.75 } : { x: 0.32, y: 1.09 }) : { x: 0.6, y: 0.8 }, to = play === 'loud' ? { x: 0.19, y: 0.6 } : light && e.bug !== 'robot' ? safe : at, near = dist(e.me, to) < (e.bug === 'robot' ? 0.12 : 0.04);
        if (near && play !== 'loud' && to === at && !e.more && ((kind === 'router' && !e.shut) || (kind === 'still' && !e.tv))) { const b = [...document.querySelectorAll('[aria-live=polite] [role=button]')].length - 1; g.answer(Math.max(0, b)); }
        else if (near && play !== 'loud' && to === at && (e.more ? s.t > e.since + 34 : e.bug === 'robot' || s.t > e.got1.since + 26)) g.act();
        else if (!near && (!e.way.length || e.bug === 'robot') && s.t - (W2.__at ?? 0) > 1.5) { W2.__at = s.t; go(to.x, to.y); }
      }
      W2.__step(50); const now = s.sweep;
      return { phase: now?.phase ?? null, level: e.level, lit: e.lit > 0.3, u, first: !e.more, flees: s.t < e.flees && s.t > e.flees - 3.5, got: e.got1 ? s.t - e.got1.since : 0, talk: e.router && s.t > e.talks + 3 && s.t < e.talks + 8, heard: e.heard, extra: e.shut || s.t < e.tv, t: s.t, say: g.bubbles.map((x) => x.say).join(' | ') };
    }, [KIND, PLAY, PICK]);
    if (FILM && i % FILM === 0) await p.screenshot({ path: `${out}/f${String(i).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 82 });
    await once('3-beat', m.level >= 3 && !m.first); await once('4-light', m.u > 0.3 && m.u < 0.7); await once('5-lit', m.lit); await once('6-first', m.got > 1.4); await once('7-second', m.first && (m.flees || m.talk)); await once('8-out', m.phase === 'out'); if (m.extra && ++extra > 20) await once('6b-extra', true);
    if (m.phase === 'found' && ++found === 12) { await shot('9-found'); console.log(tag, 'found', await G(() => [...document.querySelectorAll('[aria-live=polite] [role=button]')].map((x) => x.textContent).join(' / '))); await G((k) => window.__game.answer(k), PICK); }
    if (m.phase === null) { after++; if (after === 50) { await shot('10-after'); console.log(tag, 'end', JSON.stringify(m)); } }
  }
  console.log(tag, 'pictures', [...seen].join(' '), 'errors', JSON.stringify(errs.slice(0, 4)));
  await b.close(); srv.close();
})();
