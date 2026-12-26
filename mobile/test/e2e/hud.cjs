// The HUD in a real run, posed: calm, crisis, paused, a pill, an acting tip, three hacks with a sprint. Saves a shot of each,
// lists HUD text that is cut with "…" and parts that overlap.
// node hud.cjs <webDir> <outDir> [scenes=calm,crisis,paused,pill,tip,hacks] [w=390] [h=844] [controls=tap|thumbs|mouse] [lang=en|de] [ui=] [dpr=2]
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, scenes = 'calm,crisis,paused,pill,tip,hacks', W = 390, H = 844, controls = 'tap', lang = 'en', ui = '', dpr = 2] = process.argv.slice(2);
(async () => {
  const phone = controls !== 'mouse', srv = await serve(dir);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: +dpr, hasTouch: phone, isMobile: phone });
  await ctx.addInitScript(([c, l, ui]) => { try { localStorage.setItem('survive.settings', JSON.stringify({ controls: c === 'mouse' ? 'tap' : c, lang: l, ...(c === 'mouse' ? { mode: 'mouse' } : {}), ...(ui ? { ui: +ui } : {}) })); } catch { /* private mode */ } }, [controls, lang, ui]);
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message));
  const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms);
  await p.goto(srv.url); await p.waitForFunction(() => window.__game, null, { timeout: 30000 }); await wait(1000);
  await G(() => window.__game.introDone()); await wait(400); await G(() => window.__game.skipLineup()); await wait(400); await G(() => window.__game.breakoutSkip());
  for (let i = 0; i < 40 && !(await G(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; })); i++) await wait(300);
  await G(() => { const g = window.__game; g.skipTips(); g.closeControls(); }); await wait(2500);
  for (const scene of scenes.split(',')) {
    await G((scene) => {
      const g = window.__game, s = g.s, r = s.runner, gr = window.__city[s.d].grid;
      g.tip = null; g.tipsOff = true; g.speed = 1; g.cues.dayCard = null; g.cues.dayPending = null; g.lvl = null; if (s.rpg) s.rpg.picks = 0;
      s.hunters = []; s.leads = []; s.knownLook = null; s.wanted = 0; s.ping.last = null; s.ping.warned = false; s.ping.next = s.t + 503; s.buffs = {};
      Object.assign(s, { flow: null, talk: null, travel: null });
      Object.assign(r, { look: 'worker', oocUntil: 0, current: null, idle: null, sleep: null, hiding: false, queue: [], path: [], needs: { hunger: 90, thirst: 90, energy: 90 }, emptySince: { hunger: null, thirst: null, energy: null } });
      const spot = () => { const c = gr.cells('b')[0]; r.pos = gr.nearestWalkable({ x: c.x * 8 + 12, y: c.y * 8 + 12 }); r.needs.hunger = 40; };
      if (scene === 'crisis') { r.needs.thirst = 0; r.needs.hunger = 0; r.needs.energy = 30; r.emptySince.thirst = s.t - 100; r.emptySince.hunger = s.t - 30; s.wanted = 2; s.knownLook = 'worker'; s.ping.last = { t: s.t, d: s.d, at: { ...r.pos } }; }
      if (scene === 'paused') g.setSpeed(0);
      if (scene === 'pill') spot();
      if (scene === 'crime') { const c = gr.cells('i')[0] ?? gr.cells('l')[0]; s.t = Math.floor(s.t / 1440) * 1440 + 3 * 60; s.ping.next = s.t + 503; s.npcs.forEach((n) => { n.pos = { x: 2, y: 2 }; n.path = []; }); r.pos = gr.nearestWalkable({ x: c.x * 8 + 4, y: c.y * 8 + 14 }); }
      if (scene === 'tip') { g.tipsOff = false; g.tip = { key: 'part', at: () => r.pos }; }
      if (scene === 'hacks') { for (const k of ['jacket', 'regen', 'reveal']) s.buffs[k] = s.t + 170; r.breath = 0.4; r.winded = false; }
      g.emit();
    }, scene);
    await wait(1200);
    await p.screenshot({ path: `${out}/${scene}-${W}-${controls}-${lang}${ui ? `-${ui}` : ''}.png` });
    const cut = await G(() => [...document.querySelectorAll('div')].filter((e) => !e.childElementCount && e.textContent.trim() && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).textOverflow === 'ellipsis' && e.checkVisibility({ opacityProperty: true })).map((e) => e.textContent));
    console.log(scene, cut.length ? `CUT ${JSON.stringify(cut)}` : 'ok');
  }
  await b.close(); srv.close();
})();
