// The mark from the tap until the step starts, and all through a chat (decision 215): stands the runner a walk away from a bin
// and from a person, takes the step, saves shots of the light running round the pill, then each stage of the chat.
// node going.cjs <webDir> <outDir> [controls=thumbs|tap|mouse] [lang=en|de]
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, controls = 'thumbs', lang = 'en'] = process.argv.slice(2);
const phone = controls !== 'mouse', W = phone ? 390 : 1100, H = phone ? 844 : 700;
(async () => {
  const srv = await serve(dir), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, hasTouch: phone, isMobile: phone });
  await ctx.addInitScript(([c, l]) => { try { localStorage.setItem('survive.settings', JSON.stringify({ controls: c, lang: l })); } catch { /* private mode */ } }, [controls, lang]);
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message));
  const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms), shot = (n) => p.screenshot({ path: `${out}/${controls}-${lang}-${n}.png` });
  await p.goto(srv.url); await p.waitForFunction(() => window.__game, null, { timeout: 30000 }); await wait(1000);
  await G(() => window.__game.introDone()); await wait(500); await G(() => window.__game.skipLineup()); await wait(500); await G(() => window.__game.breakoutSkip());
  for (let i = 0; i < 40 && !(await G(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; })); i++) await wait(300);
  await wait(5000); 
  const mark = () => G(() => { const g = window.__game, m = g.mark(); g.skipTips(); return m && { word: m.step.word, progress: m.progress, going: !!m.going, chat: m.chat }; });
  const dash = () => G(() => { const r = [...document.querySelectorAll('svg rect')].find((x) => x.getAttribute('stroke-dasharray') || getComputedStyle(x).strokeDasharray !== 'none'); return r && getComputedStyle(r).strokeDashoffset; });
  for (const what of ['bin', 'npc']) {
    await G((what) => {
      const g = window.__game, s = g.s, r = s.runner, gr = window.__city[s.d].grid;
      g.skipTips(); g.tip = null; s.hunters = []; s.ping.next = 1e9; s.leads = []; if (s.rpg) s.rpg.picks = 0; g.lvl = null;
      Object.assign(s, { flow: null, talk: null, travel: null, t: Math.floor(s.t / 1440) * 1440 + 13 * 60 });
      Object.assign(r, { current: null, idle: null, sleep: null, hiding: false, queue: [], path: [], z: 0, needs: { hunger: 35, thirst: 95, energy: 95 } });
      let at, x;
      if (what === 'bin') { const c = gr.cells('b')[0]; at = { x: c.x * 8 + 4, y: c.y * 8 + 4 }; x = { kind: 'spot', spot: 'bin', p: at }; } else {
        const n = s.npcs.find((q) => !q.staff && !q.bag && !q.fixer); r.needs.hunger = 95; at = n.pos; n.path = []; n.idleUntil = 1e9;
        Object.assign(n, { affinity: 0, warmUntil: 1e9, snubUntil: 0, suspiciousUntil: 0, hostileUntil: 0 }); x = { kind: 'npc', id: n.id }; window.__n = n;
      }
      r.pos = gr.nearestWalkable({ x: at.x + 14, y: at.y + 14 });
      window.__x = x;
    }, what);
    // People fade in after the jump; the pill sits on somebody only once they are drawn.
    await wait(2500); await G(() => { const g = window.__game; g.cues.dayCard = null; g.cues.dayPending = null; g.take(window.__x); }); await wait(60);
    console.log(what, 'tapped', JSON.stringify(await mark()), 'dash', await dash()); await shot(`${what}-1-going`); console.log('  dash', await dash());
    for (let i = 0; i < 60 && (await mark())?.going; i++) await wait(100);
    await wait(150); console.log(what, 'started', JSON.stringify(await mark())); await shot(`${what}-2-started`);
  }
  for (let i = 0; i < 60 && !(await G(() => window.__game.s.talk?.on)); i++) await wait(100);
  for (const [k, set] of [['stranger', { affinity: 0 }], ['last-no', { affinity: 1 }], ['friend', { affinity: 2 }], ['loyal', { affinity: 3, loyal: true, tipped: true }], ['share', { affinity: 1, loyal: false }]]) {
    await G(([k, set]) => { const s = window.__game.s, n = window.__n; Object.assign(n, set); s.talk = { npc: n.id, on: true, last: s.t - 5, max: 3, patience: k === 'last-no' ? 1 : 3 }; if (k === 'share') { s.runner.needs.hunger = 30; n.stock.food = 1; n.favourAt = 0; } window.__game.setSpeed(0); }, [k, set]);
    await wait(450); console.log(k, JSON.stringify(await mark())); await shot(`chat-${k}`);
    await G(() => window.__game.setSpeed(1));
  }
  await b.close(); srv.close();
})();
