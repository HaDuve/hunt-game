// The store's game pictures, staged and sharp: you as Moth in a downtown street, once per scene.
// node store.cjs <webDir> <outDir> <w> <h> <dpr> <en|de> <scenes> [prefix] [districts, joined by +]
// scenes: title, brief, hunters, dropmap, chase, blend, talk, dark, hacks, map. Sizes: docs/brand/README.md says where the finished pictures are.
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, W, H, dpr, lang, scenes, pre = '', keys = ''] = process.argv.slice(2);
(async () => {
  const srv = await serve(dir), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const phone = +W < 1000, ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: +dpr, hasTouch: phone, isMobile: phone });
  await ctx.addInitScript(() => { let a = 7; Math.random = () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; });
  await ctx.addInitScript((l) => { try { localStorage.setItem('survive.settings', JSON.stringify({ controls: 'thumbs', lang: l, zoom: 1 })); localStorage.setItem('survive.intro', '1'); } catch {} }, lang);
  await ctx.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window), q = [];
    window.requestAnimationFrame = (f) => (window.__held ? (q.push(f), 0) : raf(f));
    window.__hold = (on) => { window.__held = on; for (const a of document.getAnimations()) { if (on && a.playState === 'running') { a.pause(); a.__was = 1; } else if (!on && a.__was) { a.play(); a.__was = 0; } } if (!on) for (const f of q.splice(0)) raf(f); };
  });
  if (keys) await ctx.addInitScript((k) => { window.__keys = k.split('+'); }, keys);
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message));
  const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms), shot = (n) => p.screenshot({ path: `${out}/${pre}${n}.png` });
  // Full sharpness for the pictures: the overlays' canvas is capped at 1.5 on a real screen to save time.
  await p.route('**/index-*.js', async (r) => { const q = await r.fetch(); await r.fulfill({ response: q, body: (await q.text()).replace(/Math\.min\((1\.5|2),\s*window\.devicePixelRatio\s*\|\|\s*1\)/g, '(window.devicePixelRatio||1)') }); });
  await p.goto(srv.url); await p.waitForFunction(() => window.__game && !document.getElementById('boot'), null, { timeout: 90000 });
  const S = scenes.split(',');
  await G(() => { const g = window.__game; g.meta.you = { alias: 'Moth', hood: 7 }; g.meta.runs = 4; g.saveMeta?.(); g.emit(); });
  if (S.includes('title')) { await wait(3000); await shot('title'); }
  await G(() => { const g = window.__game; g.meta.unlocked = ['oldtown', 'downtown', 'harbor', 'riverside', 'market', 'campus']; g.clk.seed = () => 4242; g.runSeed = 4242; g.setup = { run: 5, keys: (window.__keys ?? ['downtown', 'market', 'oldtown', 'harbor']), mirror: false, start: 0, perks: [], nemesis: null, nemesisAt: 1, contacts: [] }; g.loadRun(4242, g.setup); g.introDone(); }); await wait(400);
  if (S.includes('brief')) { await wait(6000); await shot('brief'); }
  await G(() => window.__game.deploy()); await wait(300);
  if (S.includes('hunters')) { await wait(7000); await shot('hunters'); }
  if (S.includes('dropmap')) { await G(() => window.__game.showDropMap()); await wait(3500); await shot('dropmap'); }
  await G(() => window.__game.skipLineup()); await wait(400); await G(() => window.__game.breakoutSkip());
  for (let i = 0; i < 80 && !(await G(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; })); i++) await wait(300);
  await G(() => { const g = window.__game; g.skipTips(); g.closeControls(); g.tip = null; g.tipsOff = true; window.__all = g.s.hunters.map((h) => ({ ...h })); });
  const scene = async (n) => {
    const info = await G((n) => {
      const g = window.__game, s = g.s, r = s.runner; if (g.logOpen) g.closeLog?.(); g.mapOpen = false; g.jOpen = false;
      Object.assign(g.cues, { dayCard: null, dayPending: null }); g.dayCard = null; g.dayPending = null; g.lvl = null; if (s.rpg) s.rpg.picks = 0;
      const gr = window.__city[s.d].grid, night = ['chase', 'dark', 'roof'].includes(n), hour = { chase: 21.5, blend: 17.5, dark: 23, talk: 13, hacks: 20, map: 20 }[n] ?? 12;
      s.t = Math.floor(s.t / 1440) * 1440 + hour * 60; s.ping.next = s.t + 330; s.ping.last = null; s.ping.skipped = s.t - 60; s.ping.trail = []; s.leads = []; s.knownLook = null; s.wanted = 0; s.toasts = []; s.buffs = {}; s.spotted = null; s.chase = null; s.rivals = [];
      s.npcs.forEach((q) => { q.suspiciousUntil = 0; }); Object.assign(r, { look: n === 'chase' ? 'hacker' : 'worker', oocUntil: 0, current: null, idle: null, sleep: null, hiding: false, bin: null, queue: [], path: [], needs: { hunger: 78, thirst: 64, energy: 86 } });
      // the most open crossing, near lit shops
      let best = null; for (const q of gr.FLOOR) { let k = 0; for (const [dx, dy] of [[-1, 0], [0, -1], [1, 0], [0, 1]]) { let m = 0; while (m < 20 && gr.walkable({ x: q.x + dx * m, y: q.y + dy * m })) m++; k += m; } const e = Math.min(q.x, q.y, gr.W - q.x, gr.H - q.y); const v = k - (e < 40 ? 40 : 0); if (!best || v > best.v) best = { v, q }; }
      let me = { ...best.q };
      if (n === 'dark') { const rows = gr.rows; let bb = null; for (let y = 3; y < rows.length - 3; y++) for (let x = 3; x < rows[0].length - 3; x++) if (rows[y][x] === 'b') { const at = { x: x * 8 + 4, y: y * 8 + 4 }; let k = 0; for (let j = -12; j <= 12; j += 2) for (let i = -12; i <= 12; i += 2) if (gr.walkable({ x: at.x + i, y: at.y + j })) k += i > 0 ? 2 : 1; if (!bb || k > bb.k) bb = { k, at }; } me = { ...bb.at }; Object.assign(r, { bin: { ...me }, hiding: true, peek: 0 }); }
      r.pos = { ...me };
      const put = { chase: [[11, 3, 'chase'], [8, 11, 'chase'], [16, -3, 'chase'], [-1, 16, 'chase']], blend: [[9, 4, 'patrol'], [-7, 9, 'patrol']], dark: [[10, 1, 'patrol'], [-9, 5, 'patrol'], [1, -10, 'patrol']], talk: [[12, -12, 'patrol']], hacks: [[8, 5, 'patrol']] }[n] ?? [];
      const ang = (o) => Math.atan2(-o[1], -o[0]);
      let k = 0; const crowd = n === 'blend' ? [[2, 6], [7, -3], [-4, 7], [6, 9], [-1, 11], [11, 1]] : [];
      const free = s.npcs.filter((q) => !q.staff && !q.fixer && !q.contact), mates = free.filter((q) => q.role === 'worker').concat(free.filter((q) => q.role !== 'worker'));
      for (const q of s.npcs) if (Math.hypot(q.pos.x - me.x, q.pos.y - me.y) < 16) { q.pos = gr.nearestWalkable({ x: Math.min(gr.W - 4, me.x + 40), y: Math.min(gr.H - 4, me.y + 40) }); q.path = []; q.idleUntil = 1e9; }
      for (const o of crowd) { const q = mates[k++]; if (q) Object.assign(q, { pos: gr.nearestWalkable({ x: me.x + o[0], y: me.y + o[1] }), path: [], idleUntil: 1e9 }); }
      window.__pin = { me, n, put: put.map((o) => ({ pos: gr.nearestWalkable({ x: me.x + o[0], y: me.y + o[1] }), mode: o[2], heading: n === 'dark' ? [0.9, 1.6, 0.3][put.indexOf(o)] : ang(o) })) };
      s.hunters = window.__all.slice(0, Math.max(1, put.length)).map((h, i) => { const q = window.__pin.put[i]; return { ...h, id: i, district: s.d, path: [], pos: q ? { ...q.pos } : { x: 2, y: 2 }, mode: q?.mode ?? 'patrol', heading: q?.heading ?? 0, blindUntil: 1e9, chaseUntil: 1e9, giveUpAt: 1e9, target: q?.mode === 'chase' ? { ...me } : null, suspicion: q?.mode === 'chase' ? 100 : 0, torch: night, torchUntil: 1e9 }; });
      if (n === 'chase') s.wanted = 2;
      if (n === 'hacks') { s.jokers = ['gatecrash', 'scapegoat', 'decoy']; }
      window.__weather?.(night || n === 'hacks' ? 0.85 : 0);
      g.view.cam = { x: me.x / 8, y: me.y / 8 }; g.setSpeed(1); g.emit();
      return { d: window.__city[s.d].key, me, r: r.look };
    }, n);
    console.log(n, JSON.stringify(info));
    if (n === 'talk') {
      await G(() => { const g = window.__game, s = g.s, r = s.runner, gr = window.__city[s.d].grid, at = { ...r.pos }; s.hunters = s.hunters.map((h, i) => ({ ...h, pos: gr.nearestWalkable({ x: at.x + 13, y: at.y - 12 }) }));
        const q = window.__n = s.npcs.find((q) => q.role === 'local' && !q.staff && !q.fixer && !q.contact); for (const o of s.npcs) if (o !== q && Math.hypot(o.pos.x - at.x, o.pos.y - at.y) < 9) { o.pos = gr.nearestWalkable({ x: at.x + 24, y: at.y + 18 }); o.path = []; }
        Object.assign(q, { pos: { ...at }, path: [], idleUntil: 1e9, affinity: 0, loyal: false, laundry: undefined, suspiciousUntil: 0, coverAt: 0 }); r.pos = gr.nearestWalkable({ x: at.x + 5, y: at.y + 1 }); s.nosy = {}; g.look?.(); g.setSpeed(1); });
      await p.waitForFunction(() => window.__game.bubbles.some((x) => x.who.id === window.__n.id), null, { timeout: 15000 }).catch(() => console.log('no call'));
      await G(() => { const g = window.__game; g.stepSince = -1e9; g.take({ kind: 'npc', id: window.__n.id }); });
      await p.waitForFunction(() => window.__game.s.cover?.phase === 'ask', null, { timeout: 15000 }).catch(() => console.log('no question')); await wait(700);
    }
    // Everybody stays where they were put while the picture settles.
    await G((n) => { const g = window.__game, s = g.s, q = window.__pin; clearInterval(window.__iv); const pin = () => { if (window.__done) return; s.toasts = []; g.pops = []; g.tip = null; s.result = null; s.ping.next = s.t + 330; s.ping.last = null; s.ping.skipped = s.t - 60; s.ping.trail = []; if (n !== 'talk') s.runner.pos = { ...q.me };
        s.hunters.forEach((h, i) => { const o = q.put[i]; if (!o) return; h.pos = { ...o.pos }; h.path = []; h.heading = o.heading; h.mode = o.mode; h.blindUntil = 1e9; h.chaseUntil = h.giveUpAt = s.t + 99; if (o.mode === 'chase') { h.suspicion = 100; h.saw = true; h.target = { ...q.me }; } }); };
      if (n === 'map') g.mapOpen = true; if (n === 'hacks') { g.jOpen = true; } g.setSpeed(1); g.emit(); pin(); window.__iv = setInterval(pin, 5); }, n);
    if (n === 'hacks') { await wait(800); const c = p.getByText(/\.exe/).nth(1); await c.tap({ timeout: 40000 }).catch(() => console.log('no tap')); }
    await wait(n === 'chase' ? 2600 : 3200);
    await G(() => { window.__game.emit(); }); await wait(500);
    await G(() => window.__hold(true)); await shot(n); await G(() => { window.__hold(false); clearInterval(window.__iv); });
  };
  for (const n of S) if (!['title', 'brief', 'hunters', 'dropmap'].includes(n)) { try { await scene(n); } catch (e) { console.log('FAIL', n, e.message.slice(0, 300)); } }
  await b.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
