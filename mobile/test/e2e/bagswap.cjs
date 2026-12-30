// Bag swap (decision 337), one shot each: the friend's three lines, the zoom-out, the park, somebody to ask, their answer, the bench,
// both bags on the ground, the swap half way, and the new clothes. Prints the pill, what is said, and whether answers and you overlap.
// PART=ask stops after the zoom-out, PART=park plays the crowd, PART=bench the swap. WHO=corp trusts the wrong one, WHO=odd asks a stranger. node bagswap.cjs <webDir> <outDir> [lang=en|de] [w=390] [h=844] [seed=7]
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, lang = 'en', W = 390, H = 844, SEED = 7] = process.argv.slice(2), WHO = process.env.WHO ?? 'bag', PART = process.env.PART ?? 'park';
(async () => {
  const srv = await serve(dir), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), phone = +W < 600 || +H < 500;
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: phone ? 2 : 1, hasTouch: phone, isMobile: phone });
  await ctx.addInitScript((a) => { try { localStorage.setItem('survive.settings', JSON.stringify({ ...(a.phone ? { controls: 'thumbs' } : {}), lang: a.lang })); } catch { /* private mode */ } }, { lang, phone });
  const p = await ctx.newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms), tag = `${lang}-${W}`;
  await p.goto(srv.url); await p.waitForFunction(() => window.__game, null, { timeout: 30000 }); await wait(800);
  await G((q) => { const g = window.__game; g.runSeed = q; g.loadRun(q, g.setup); g.introDone(); }, +SEED); await wait(400); await G(() => window.__game.skipLineup()); await wait(400); await G(() => window.__game.breakoutSkip());
  for (let i = 0; i < 60 && !(await G(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; })); i++) await wait(200);
  await G(() => { const g = window.__game; g.skipTips(); g.closeControls(); g.tipsOff = true; }); await wait(1500);
  /** A friend two steps off on an open street before noon, no hunter near. */
  await G(() => {
    const g = window.__game, s = g.s, r = s.runner, gr = window.__city[s.d].grid, at = { ...window.__city[s.d].streets.filter((q) => q.x > 40 && q.y > 50 && q.x < 150 && q.y < 200).sort((a, c) => Math.hypot(a.x - 100, a.y - 120) - Math.hypot(c.x - 100, c.y - 120))[0] };
    window.__h = s.hunters; s.hunters = []; s.rivals = []; s.clues = []; s.leads = []; s.ping.next = 1e9; s.t = Math.floor(s.t / 1440) * 1440 + 10 * 60; s.nosy = { [s.d]: 99 };
    const n = window.__n = s.npcs.find((q) => q.role === 'local' && !q.staff && !q.fixer && !q.contact);
    for (const q of s.npcs) if (q !== n && Math.hypot(q.pos.x - at.x, q.pos.y - at.y) < 20) { q.pos = gr.nearestWalkable({ x: 170, y: 20 }); q.path = []; }
    Object.assign(n, { pos: { ...at }, path: [], idleUntil: 1e9, affinity: 1, loyal: false, laundry: undefined, favour: 'bag' });
    Object.assign(r, { look: 'worker', current: null, queue: [], path: [], idle: null, sleep: null, hiding: false }); r.pos = gr.nearestWalkable({ x: at.x + 3, y: at.y + 1 });
    window.__fed = setInterval(() => { s.runner.needs = { hunger: 90, thirst: 90, energy: 90 }; }, 100);
    g.cues.dayCard = null; g.look();
  });
  const until = async (f, ms = 15000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await G(f)) return true; await wait(40); } console.log(tag, 'TIMEOUT', String(f)); return false; };
  const shot = async (n) => {
    // Taking a picture is slow here: what is being said stays up for it.
    await G(() => { for (const b of window.__game.bubbles) b.until += 5000; });
    const m = await G(() => {
      const g = window.__game, m = g.mark(), e = g.s.errand, box = g.view.pill, me = g.meBox();
      return { id: m && [m.step.id, m.target && JSON.stringify(m.target)].join(' '), who: window.__who === undefined ? undefined : [window.__who, JSON.stringify(g.s.npcs[window.__who].pos), JSON.stringify(g.s.runner.pos), e && JSON.stringify(e.park), g.s.npcs[window.__who].affinity], pill: m && [m.step.word, m.step.gain, m.step.loss].join(' | '), phase: e && e.phase, bubbles: g.bubbles.map((x) => x.say), ask: document.querySelectorAll('[aria-live=polite]').length, hit: !!box && !!me && !(box.x > me.x + me.w || box.x + box.w < me.x || box.y > me.y + me.h || box.y + box.h < me.y) };
    });
    console.log(tag, n, JSON.stringify({ ...m, hit: undefined }), m.hit ? 'PILL ON YOU' : ''); await p.screenshot({ path: `${out}/${tag}-${n}.png` });
  };
  const say = async (text) => { const el = p.getByText(text, { exact: true }); await (phone ? el.tap({ timeout: 5000 }) : el.click({ timeout: 5000 })); };
  const answers = () => p.evaluate(() => [...document.querySelectorAll('[aria-live=polite] [role=button]')].map((x) => x.textContent));
  await G(() => { window.__game.setSpeed(1); }); await wait(900); await shot('1-before');
  for (let i = 0; i < 6 && !(await G(() => !!window.__game.s.errand)); i++) { await G(() => { const g = window.__game, s = g.s; if (!s.errand) { s.flow = null; g.stepSince = -1e9; if (!s.talk || !s.talk.on) g.take({ kind: 'npc', id: window.__n.id }); window.__n.snubUntil = 0; } }); await wait(2500); }
  if (PART === 'ask') {
  for (let i = 1; i <= 3; i++) { await wait(700); await shot(`2-line${i}`); const a = await answers(); if (!a.length) { console.log('no answers'); break; } await say(a[0]); }
  await shot('2-last'); await until(() => !!window.__game.overview); await G(() => { window.__hold = setInterval(() => { const g = window.__game; g.overview = { phase: 'out', t0: g.frameNow - 900, kind: 'bed' }; }, 15); }); await wait(900); await shot('3-zoom'); await G(() => clearInterval(window.__hold)); await until(() => !window.__game.overview, 8000); await wait(500); await shot('4-off');
    await b.close(); srv.close(); return;
  }
  await G(() => { const g = window.__game; for (let i = 0; i < 3; i++) g.answer(0); });
  await G(() => { const g = window.__game, s = g.s, r = s.runner, gr = window.__city[s.d].grid; r.pos = gr.nearestWalkable({ x: s.errand.park.x + 3, y: s.errand.park.y + 6 }); r.path = []; r.queue = []; });
  if (PART === 'park') { await wait(4000); await shot('5-park'); await G(() => { const g = window.__game; g.logView = 'log'; g.logOpen = true; g.emit(); }); await wait(700); await shot('5-log'); await G(() => { window.__game.closeLog(); }); }
  await G((who) => { const g = window.__game, s = g.s, gr = window.__city[s.d].grid, id = s.errand.cast.find((x) => (who === 'odd' ? !x.role : x.role === who)).npc, n = s.npcs[id]; window.__who = id; n.path = []; n.idleUntil = 1e9; s.runner.pos = gr.nearestWalkable({ x: n.pos.x + 1, y: n.pos.y + 2 }); g.face = null; }, WHO);
  if (PART === 'park') {
  await wait(1800); await G(() => { const g = window.__game; g.picked = { kind: 'npc', id: window.__who }; g.look(); }); await wait(500); await shot('6-ask');
  await G(() => { const g = window.__game; g.stepSince = -1e9; g.take({ kind: 'npc', id: window.__who }); });
    await wait(WHO === 'odd' ? 1800 : 0); if (WHO === 'odd') await shot('7-odd');
    if (WHO !== 'odd') { await until(() => window.__game.s.errand?.phase === 'reply'); await wait(900); await shot('7-reply'); await say((await answers())[0]); await wait(700); await shot('8-trust'); }
  } else {
    await G(() => { const s = window.__game.s, e = s.errand; e.phase = 'bench'; e.with = -1; s.npcs[window.__who].pos = { ...e.bench }; });
      await until(() => { const s = window.__game.s, n = s.npcs[window.__who], c = (q) => Math.floor(q.x / 8) + ',' + Math.floor(q.y / 8); return !n.path.length && c(n.pos) === c(s.errand.bench); }, 25000); await wait(1500);
      await G(() => { const g = window.__game, s = g.s, n = s.npcs[window.__who]; s.runner.pos = window.__city[s.d].grid.nearestWalkable({ x: n.pos.x + 2, y: n.pos.y + 6 }); }); await wait(800); await G(() => { const g = window.__game; g.picked = { kind: 'npc', id: window.__who }; g.look(); }); await wait(300); await shot('9-sit');
      await G(() => { const g = window.__game; g.stepSince = -1e9; g.take({ kind: 'npc', id: window.__who }); }); await until(() => window.__game.mark()?.step.id === 'bagswap'); await wait(1800); await shot('10-beside');
      // A hunter who looks: the pill says so.
      await G(() => { const g = window.__game, s = g.s, r = s.runner, gr = window.__city[s.d].grid, h = window.__h[0], from = gr.FLOOR.filter((q) => { const d = Math.hypot(q.x - r.pos.x, q.y - r.pos.y); return d > 7 && d < 11 && gr.lineOfSight(q, r.pos); })[0]; Object.assign(h, { district: s.d, mode: 'patrol', pos: { ...from }, path: [], suspicion: 0, blindUntil: 0, idleUntil: 1e9 }); window.__pin = setInterval(() => { h.pos = { ...from }; h.path = []; h.suspicion = 0; h.mode = 'patrol'; h.check = undefined; h.face = Math.atan2(r.pos.y - from.y, r.pos.x - from.x); }, 15); s.hunters = [h]; });
      await wait(700); await shot('11-watched'); await G(() => { clearInterval(window.__pin); window.__game.s.hunters = []; }); await wait(300);
      await G(() => { const g = window.__game; g.stepSince = -1e9; g.act(); }); await wait(700); await shot('12-swap');
      await until(() => !window.__game.s.errand); await wait(150); await shot('13-done'); await wait(1500); await shot('14-after');
  }
  console.log(tag, 'end', JSON.stringify(await G(() => { const s = window.__game.s; return { look: s.runner.look, unfiled: s.unfiled, loyal: window.__n.loyal, said: s.toasts.slice(-5).map((x) => x.say || x.text), warn: s.callWarn }; })), 'errors', JSON.stringify(errs.slice(0, 4)));
  await b.close(); srv.close();
})();
