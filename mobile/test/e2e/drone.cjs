// The drone after a friend (decision 340), one shot each: it flies in, the friend's two lines, the way home behind it, the blink, its light on you, the
// question what it should do, and a hunter it follows. PART=ask stops after the lines, PART=walk plays it by itself (changes sides when it blinks), PART=own makes it yours and takes it to their door, PART=lit stands in its light.
// node drone.cjs <webDir> <outDir> [lang=en|de] [w=390] [h=844] [seed=7]
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, lang = 'en', W = 390, H = 844, SEED = 7] = process.argv.slice(2), PART = process.env.PART ?? 'walk';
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
  /** A friend two steps off on an open street before noon, a walk away from home, no hunter near. */
  await G(() => {
    const g = window.__game, s = g.s, r = s.runner, gr = window.__city[s.d].grid, nn = s.npcs.find((q) => q.role === 'local' && !q.staff && !q.fixer && !q.contact), door = gr.nearestWalkable(nn.home), far = (q) => (Math.hypot(q.x - door.x, q.y - door.y) < 66 ? gr.path(q, door).length : 0), at = { ...window.__city[s.d].streets.filter((q) => far(q) >= 48 && far(q) <= 68).sort((a, c) => Math.hypot(a.x - 100, a.y - 120) - Math.hypot(c.x - 100, c.y - 120))[0] };
    window.__h = s.hunters; s.hunters = []; s.rivals = []; s.clues = []; s.leads = []; s.ping.next = 1e9; s.t = Math.floor(s.t / 1440) * 1440 + 10 * 60; s.nosy = { [s.d]: 99 };
    const n = window.__n = s.npcs.find((q) => q.role === 'local' && !q.staff && !q.fixer && !q.contact);
    for (const q of s.npcs) if (q !== n && Math.hypot(q.pos.x - at.x, q.pos.y - at.y) < 20) { q.pos = gr.nearestWalkable({ x: 170, y: 20 }); q.path = []; }
    Object.assign(n, { pos: { ...at }, path: [], idleUntil: 1e9, affinity: 1, loyal: false, laundry: undefined, favour: 'tail' });
    Object.assign(r, { look: 'worker', current: null, queue: [], path: [], idle: null, sleep: null, hiding: false }); r.pos = gr.nearestWalkable({ x: at.x + 3, y: at.y + 1 });
    window.__fed = setInterval(() => { s.runner.needs = { hunger: 90, thirst: 90, energy: 90 }; }, 100);
    g.cues.dayCard = null; g.look();
  });
  const until = async (f, ms = 15000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await G(f)) return true; await wait(40); } console.log(tag, 'TIMEOUT', String(f)); return false; };
  const shot = async (n) => {
    // Taking a picture is slow here: what is being said stays up for it.
    await G(() => { for (const b of window.__game.bubbles) b.until += 5000; });
    const m = await G(() => {
      const g = window.__game, m = g.mark(), e = g.s.tail, box = g.view.pill, me = g.meBox();
      return { id: m && [m.step.id, m.target && JSON.stringify(m.target)].join(' '), pill: m && [m.step.word, m.step.gain, m.step.loss].join(' | '), phase: e && [e.phase, e.blink ? 'blink' : e.back ? 'back' : 'ahead', e.link.toFixed(2), e.sure.toFixed(2)].join(' '), bubbles: g.bubbles.map((x) => x.say), ask: document.querySelectorAll('[aria-live=polite]').length, hit: !!box && !!me && !(box.x > me.x + me.w || box.x + box.w < me.x || box.y > me.y + me.h || box.y + box.h < me.y) };
    });
    console.log(tag, n, JSON.stringify({ ...m, hit: undefined }), m.hit ? 'PILL ON YOU' : ''); await p.screenshot({ path: `${out}/${tag}-${n}.png` });
  };
  const say = async (text) => { const el = p.getByText(text, { exact: true }); await (phone ? el.tap({ timeout: 25000 }) : el.click({ timeout: 25000 })); };
  const answers = () => p.evaluate(() => [...document.querySelectorAll('[aria-live=polite] [role=button]')].map((x) => x.textContent));
  await G(() => { window.__game.setSpeed(1); }); await wait(900);
  for (let i = 0; i < 6 && !(await G(() => !!window.__game.s.tail)); i++) { await G(() => { const g = window.__game, s = g.s; if (!s.tail) { s.flow = null; g.stepSince = -1e9; if (!s.talk || !s.talk.on) g.take({ kind: 'npc', id: window.__n.id }); window.__n.snubUntil = 0; } }); await wait(2500); }
  await until(() => window.__game.s.tail?.phase === 'brief', 40000);
  if (PART === 'ask') { for (let i = 1; i <= 2; i++) { await wait(700); await shot(`1-line${i}`); await say((await answers())[0]); } await wait(1500); await shot('2-go'); }
  else for (let i = 0; i < 12 && (await G(() => window.__game.s.tail?.phase)) === 'brief'; i++) {
    const m = await G(() => { const g = window.__game, was = g.s.tail.line; g.answer(0); return { was, now: g.s.tail.line, phase: g.s.tail.phase, paused: g.paused(), screen: g.screen, settings: g.settingsOpen, log: g.logOpen, map: g.mapOpen, lvl: !!g.lvl, leave: g.leaveAsk }; });
    if (m.was === m.now) console.log('no answer taken', JSON.stringify(m)); await wait(200);
  }
  if (PART === 'walk' || PART === 'own') {
    // Behind it, and on the friend's side as soon as it blinks: what a good player does.
    await G(() => { const g = window.__game; window.__pilot = setInterval(() => { const s = g.s, e = s.tail; if (!e || (e.phase !== 'go' && e.phase !== 'free')) return; const n = s.npcs[e.npc], a = Math.atan2(n.pos.y - e.drone.y, n.pos.x - e.drone.x) + (e.back !== (e.blink && e.until - s.t < 1) ? 0 : Math.PI), gr = window.__city[s.d].grid; s.runner.pos = gr.nearestWalkable({ x: e.drone.x + Math.cos(a) * 4, y: e.drone.y + Math.sin(a) * 4 }); s.runner.path = []; s.runner.queue = []; }, 60); });
    if (PART === 'walk') {
    await wait(1200); await shot('3-under'); await until(() => window.__game.s.tail?.blink, 25000); await wait(300); await shot('4-blink'); await until(() => { const e = window.__game.s.tail; return e?.back && !e.blink; }, 9000); await wait(300); await shot('5-back');
    } else {
    await G(() => { const e = window.__game.s.tail; if (e) e.link = Math.max(e.link, 0.7); }); await until(() => (window.__game.s.tail?.link ?? 0) > 0.75, 15000); await wait(200); await shot('6-rotors');
    await G(() => { const g = window.__game, s = g.s, h = window.__h[0], r = s.runner.pos, st = window.__city[s.d].streets.reduce((a, p) => (Math.abs(Math.hypot(p.x - r.x, p.y - r.y) - 30) < Math.abs(Math.hypot(a.x - r.x, a.y - r.y) - 30) ? p : a)); Object.assign(h, { district: s.d, mode: 'patrol', pos: { ...st }, path: [], suspicion: 0, idleUntil: 0 }); s.hunters = [h]; s.tail.link = 0.99; });
    await until(() => window.__game.s.tail?.phase === 'own', 120000); await wait(800); await shot('7-yours'); await say((await answers())[0]); await wait(900); await shot('8-hunter'); await wait(1500); await shot('9-later');
    console.log(await G(() => { const g = window.__game, h = g.s.hunters[0], r = g.s.runner.pos; return JSON.stringify([h.tailUntil, g.s.t, h.pos, r, h.mode, g.view.marks, g.cues.lane?.lines ?? null]); }));
    }
  }
  if (PART === 'lit') {
    await G(() => { const g = window.__game; window.__pilot = setInterval(() => { const s = g.s, e = s.tail; if (!e || e.phase !== 'go') return; const gr = window.__city[s.d].grid; s.runner.pos = gr.nearestWalkable({ x: e.drone.x + Math.cos(e.face) * 4, y: e.drone.y + Math.sin(e.face) * 4 }); s.runner.path = []; s.runner.queue = []; }, 60); });
    await until(() => (window.__game.s.tail?.sure ?? 0) > 0.4); await shot('3-lit'); await until(() => !window.__game.s.tail); await wait(300); await shot('4-filmed');
  }
  console.log(tag, 'end', JSON.stringify(await G(() => { const s = window.__game.s; return { loyal: window.__n.loyal, asked: window.__n.asked, jokers: s.jokers, said: s.toasts.slice(-5).map((x) => x.say || x.text) }; })), 'errors', JSON.stringify(errs.slice(0, 4)));
  await b.close(); srv.close();
})();
