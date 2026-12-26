// The chase scene's proof shots (slop audit, Dec 2026): each moment of a chase, staged at the same spot, before and after.
// node chase.cjs <webDir> <outDir> [prefix] [w] [h] [lang] [reduced: 1] [only: moment,moment]
const { chromium } = require('playwright');
const fs = require('fs');
const serve = require('./serve.cjs');
const [dir, out, pre = '', W = 390, H = 844, lang = 'en', reduced = '', only = ''] = process.argv.slice(2);
const want = (m) => !only || only.split(',').includes(m);
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const srv = await serve(dir);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const phone = +W < 600, ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: phone ? 2 : 1, hasTouch: phone, isMobile: phone, reducedMotion: reduced === '1' ? 'reduce' : 'no-preference' });
  // Software rendering is slow, so a picture is taken with the page held: no frame runs and no animation moves meanwhile.
  await ctx.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window), q = [];
    window.requestAnimationFrame = (f) => (window.__held ? (q.push(f), 0) : raf(f));
    window.__hold = (on) => { window.__held = on; for (const a of document.getAnimations()) { if (on && a.playState === 'running') { a.pause(); a.__was = 1; } else if (!on && a.__was) { a.play(); a.__was = 0; } } if (!on) for (const f of q.splice(0)) raf(f); };
  });
  await ctx.addInitScript((l) => { try { localStorage.setItem('survive.settings', JSON.stringify({ controls: 'tap', lang: l })); } catch { /* private mode */ } }, lang);
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (/NOT STAGED/.test(m.text())) console.log(pre, m.text()); });
  const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms);
  const shot = async (n) => { await G(() => window.__hold(true)); await p.screenshot({ path: `${out}/${pre}${n}.png`, animations: 'allow' }); await G(() => window.__hold(false)); };
  /** Hold the page `ms` after `f` ran in it, timed inside the page. */
  const holdAfter = (ms) => G((t) => new Promise((ok) => { const t0 = performance.now(), id = setInterval(() => { const g = window.__game; if (window.__from && performance.now() - window.__from >= t) { clearInterval(id); window.__hold(true); window.__from = 0; ok(); } else if (performance.now() - t0 > 12000) { console.log('NOT STAGED', JSON.stringify({ t: g.s.t, paused: g.paused(), screen: g.screen, speed: g.speed, me: g.s.runner.pos, h: g.s.hunters.slice(0, 1).map((h) => [h.pos, h.mode, h.suspicion, h.district, h.blindUntil, h.climb]) })); clearInterval(id); ok(); } }, 15); }), ms);
  await p.goto(srv.url);
  await p.waitForFunction(() => window.__game, null, { timeout: 30000 });
  await wait(1000);
  await G(() => window.__game.introDone()); await wait(400); await G(() => window.__game.skipLineup()); await wait(400); await G(() => window.__game.breakoutSkip());
  for (let i = 0; i < 60 && !(await G(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; })); i++) await wait(300);
  await G(() => { const g = window.__game; g.skipTips(); g.closeControls(); g.tipsOff = true; }); await wait(1500);
  // The same city on both sides of a comparison.
  await G(([PLAN, START]) => { const g = window.__game; g.clk.seed = () => 4242; g.runSeed = 4242; g.setup = { run: 1, keys: PLAN, mirror: false, start: +START, perks: [], nemesis: null, nemesisAt: 1, contacts: [] }; g.loadRun(4242, g.setup); g.started = true; g.screen = 'none'; g.view.cam = { x: g.s.runner.pos.x / 8, y: g.s.runner.pos.y / 8 }; g.emit(); }, [['oldtown', 'downtown', 'harbor', 'riverside'], process.env.START ?? 3]); await wait(500);
  await G(() => { const g = window.__game; g.introDone(); g.skipLineup(); g.breakoutSkip(); g.skipTips(); g.closeControls(); g.tipsOff = true; g.s.rivals = []; }); await wait(1500);
  // A long open street: you in its middle, a hunter up the road from you. `hold` pins everyone every frame.
  await G(() => {
    const g = window.__game, s = g.s, grid = window.__city[s.d].grid, r = s.runner;
    s.leads = []; s.ping.next = 1e9;
    let best = null;
    for (const q of grid.FLOOR) {
      let n = 0;
      for (const [dx, dy] of [[-1, 0], [0, -1], [1, 0], [0, 1]]) { let k = 0; while (k < 18 && grid.walkable({ x: q.x + dx * k, y: q.y + dy * k })) k++; n += k; }
      const d = Math.hypot(q.x - r.pos.x, q.y - r.pos.y);
      if (!best || n - d / 30 > best.n) best = { q, n: n - d / 30 };
    }
    const st = window.__stage = { me: { ...best.q }, hour: 13, on: null };
    const far = (h, i) => { h.pos = { x: 2 + i, y: 2 }; h.path = []; h.mode = 'patrol'; h.suspicion = 0; h.blindUntil = 1e9; h.target = null; };
    // `d`: that far off, up the screen where the street is open and in sight.
    const at = (o) => {
      if (o.d === undefined || o.x !== undefined) return o;
      for (const [x, y] of [[-1, -1], [-1, -0.6], [-0.6, -1], [-1, -0.2], [-0.2, -1], [-1, 0], [0, -1], [1, -1], [-1, 1], [1, 0], [0, 1], [1, 1]]) { const k = o.d / Math.hypot(x, y), q = { x: Math.round(st.me.x + x * k), y: Math.round(st.me.y + y * k) }; if (grid.walkable(q) && grid.lineOfSight(q, st.me)) return Object.assign(o, { x: q.x - st.me.x, y: q.y - st.me.y }); }
      return Object.assign(o, { x: -9, y: -9 });
    };
    const D = Math.floor(s.t / 1440) * 1440; let t0 = null;
    const tick = () => {
      const S = g.s; r.needs.thirst = r.needs.hunger = r.needs.energy = 90; g.tip = null; g.lvl = null; if (g.dayCard) g.dayCard = null; g.dayPending = null;
      if (S.t - D > (st.hour + 1) * 60 || S.t - D < st.hour * 60) { S.t = D + st.hour * 60; S.ping.next = S.t + 500; }
      if (st.free) return requestAnimationFrame(tick);
      S.rivals = []; S.ping.next = S.t + 500; if (!st.ping) S.ping.last = null; r.pos = { ...st.me }; r.path = []; r.queue = []; S.result = null;
      S.hunters.forEach((h, i) => { if (!st.on || !st.on[i]) return far(h, i); const o = at(st.on[i]); h.district = S.d; h.pos = { x: st.me.x + o.x, y: st.me.y + o.y }; h.path = []; h.climb = null; if (o.live) { h.blindUntil = 0; if (h.mode !== 'chase') h.suspicion = 100; return; } h.mode = o.mode; h.suspicion = o.susp; h.saw = !!o.saw; h.blindUntil = 1e9; h.chaseUntil = S.t + 99; h.giveUpAt = S.t + 99; h.target = { ...st.me }; });
      requestAnimationFrame(tick);
    };
    tick(); g.setSpeed(1);
  });
  const stage = (on, more) => G(([o, m]) => { Object.assign(window.__stage, { on: o, free: false }, m ?? {}); }, [on, more]);
  const calm = async () => { await stage(null, { hour: 13 }); await G(() => { const s = window.__game.s; s.wanted = 0; s.chase = null; s.spotted = null; s.runner.breath = 100; s.runner.winded = false; s.leads = []; s.knownLook = null; window.__game.pops = []; window.__game.beat = null; window.__game.stop?.(); }); await wait(1800); };
  // The jump to the night sets off a ping: its words and ring go before the picture.
  const quiet = async () => { await G(() => { window.__game.pops = []; window.__game.s.ping.last = null; }); await wait(3500); };
  if (want('notice')) { await calm(); await stage([{ d: 13, mode: 'investigate', susp: 70 }]); await wait(2500); await shot('1-notice'); }
  if (want('spotted')) {
    await calm();
    // For real: a hunter with eyes on you makes up their mind.
    await G(() => { const g = window.__game; g.spottedThisRun = false; g.s.runner.look = 'hacker'; });
    await stage([{ d: 13, live: true }]);
    await G(() => { const id = setInterval(() => { if (window.__game.alert) { clearInterval(id); window.__from = performance.now(); } }, 10); });
    await holdAfter(650); await shot('2-spotted');
    await wait(+(process.env.RUN ?? 1600)); await shot('3-running'); // while the old WANTED card stood
    await G(() => { window.__game.s.runner.look = 'worker'; });
  }
  if (want('second')) {
    // Seen again later in the same run: shorter, no big sign.
    await calm();
    await G(() => { const g = window.__game; g.spottedThisRun = true; g.s.runner.look = 'hacker'; });
    await stage([{ d: 13, live: true }]);
    await G(() => { const id = setInterval(() => { if (window.__game.s.hunters[0].mode === 'chase') { clearInterval(id); window.__from = performance.now(); } }, 10); });
    await holdAfter(700); await shot('2b-second');
    await G(() => { window.__game.s.runner.look = 'worker'; });
  }
  if (want('breath')) { await calm(); await G(() => { const s = window.__game.s; s.runner.breath = 45; }); await stage([{ d: 10, mode: 'chase', susp: 100, saw: true }]); await wait(900); await shot('3b-breath'); await G(() => { window.__game.s.runner.breath = 1; window.__game.s.runner.winded = true; }); await wait(300); await shot('3c-winded'); }
  if (want('hidden')) { await calm(); await stage([{ x: -40, y: -6, mode: 'chase', susp: 12, saw: false }]); await wait(1800); await shot('4-out-of-sight'); }
  if (want('reach')) { await calm(); await stage([{ d: 6, mode: 'chase', susp: 100, saw: true }]); await wait(1500); await shot('5-reach'); }
  if (want('escaped')) {
    await calm(); await stage([{ d: 13, mode: 'chase', susp: 100, saw: true }]); await wait(1200);
    await G(() => {
      const g = window.__game, s = g.s; window.__stage.on = null; for (const h of s.hunters) { h.mode = 'patrol'; h.suspicion = 0; }
      s.log.push({ t: s.t, d: s.d, kind: 'escaped', text: 'You lost them', mins: 33, near: 10, grade: 1 });
      const n = Math.max(0, ...s.rpg.fx.map((e) => e.n)) + 1; s.rpg.fx.push({ n, kind: 'grade', v: 55, text: 'B', at: { ...s.runner.pos } }, { n: n + 1, kind: 'level', v: 2, at: { ...s.runner.pos } });
      s.toasts.push({ t: s.t, text: '⚡ Elite Kane unlocked 🔦 Grid sweep: Searches widen 15% faster.' }); window.__from = performance.now();
    });
    await holdAfter(1100); await shot('6-escaped');
  }
  if (want('words')) { await calm(); await stage([{ d: 13, mode: 'chase', susp: 100, saw: true }]); await wait(800); await G(() => { const s = window.__game.s; for (const n of ['Kane', 'Voss']) s.toasts.push({ t: s.t, text: `🛡️ ${n} arrives from next door, answering the radio call.`, at: { ...s.runner.pos } }); s.toasts.push({ t: s.t, text: '😮‍💨 Out of breath.' }); }); await wait(700); await shot('7-words'); }
  if (want('ping')) { await calm(); await G(() => { const s = window.__game.s; window.__stage.ping = true; s.ping.last = { d: s.d, at: { x: s.runner.pos.x + 6, y: s.runner.pos.y + 2 }, r: 12, t: s.t }; }); await stage([{ d: 13, mode: 'chase', susp: 100, saw: true }]); await wait(1500); await shot('9-ping'); await G(() => { window.__game.s.ping.last = null; }); }
  if (want('night')) { await calm(); await G(() => { window.__stage.ping = false; }); await stage([{ d: 13, mode: 'chase', susp: 100, saw: true }], { hour: 23 }); await wait(3000); await quiet(); await shot('8-night'); }
  if (want('torch')) {
    // A flashlight against a wall, a few steps from it.
    await calm();
    await stage([{ d: 9, mode: 'search', susp: 20 }], { hour: 23 });
    await G(() => {
      const s = window.__game.s, h = s.hunters[0], grid = window.__city[s.d].grid;
      const aim = () => { h.torch = true; h.torchUntil = 1e9; let best = null; for (let a = 0; a < 6.28; a += 0.2) for (let d = 1; d < 12; d++) if (grid.blocksSight({ x: Math.floor(h.pos.x + Math.cos(a) * d), y: Math.floor(h.pos.y + Math.sin(a) * d) })) { if (d > 4 && (!best || d < best.d)) best = { a, d }; break; } if (best) h.heading = best.a; requestAnimationFrame(aim); };
      aim();
    });
    await wait(3000); await quiet(); await shot('8b-torch');
  }
  if (errs.length) console.error(pre, errs);
  await b.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
