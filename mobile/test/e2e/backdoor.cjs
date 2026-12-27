// The way out in a real run, posed: a lead to the backdoor, its search area on the street and the map, the door found, the
// key whole, the lockdown, and the escape plan on the Today sheet at each stage. Works on a build from before the search too.
// node backdoor.cjs <webDir> <outDir> [scenes=...] [w=390] [h=844] [lang=en|de] [dpr=2]
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const ALL = 'plan-start,plan-lead,plan-found,plan-last,map-lead,map-found,street-area,street-door,beat-found,beat-key,beat-lockdown,hud-key';
const [dir, out, scenes = ALL, W = 390, H = 844, lang = 'en', dpr = 2] = process.argv.slice(2);
(async () => {
  const phone = +W < 900, srv = await serve(dir);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: +dpr, hasTouch: phone, isMobile: phone });
  await ctx.addInitScript(([l, phone]) => { try { localStorage.setItem('survive.settings', JSON.stringify({ controls: 'tap', lang: l, ...(phone ? {} : { mode: 'mouse' }) })); } catch { /* private mode */ } }, [lang, phone]);
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message));
  const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms);
  await p.goto(srv.url); await p.waitForFunction(() => window.__game, null, { timeout: 30000 }); await wait(1000);
  await G(() => window.__game.introDone()); await wait(400); await G(() => window.__game.skipLineup()); await wait(400); await G(() => window.__game.breakoutSkip());
  for (let i = 0; i < 40 && !(await G(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; })); i++) await wait(300);
  await G(() => { const g = window.__game; g.skipTips(); g.closeControls(); }); await wait(2000);
  for (const scene of scenes.split(',')) {
    await G((scene) => {
      const g = window.__game, s = g.s, r = s.runner, city = window.__city, DAY = 1440, open = 480 + 4 * DAY;
      if (g.logOpen) g.closeLog(); if (g.mapOpen) g.closeMap();
      Object.assign(g, { tip: null, tipsOff: true, speed: 1, lvl: null, gpsPin: null }); g.cues.dayCard = null; g.cues.dayPending = null;
      window.__clues ??= s.clues; s.clues = window.__clues.slice(); s.draft = null;
      const street = scene.startsWith('street') || scene.startsWith('beat') || scene.startsWith('hud'), stage = scene.split('-')[1];
      // On the street you are at the door; for the sheet and the map you are a district away, so the plan has a way to give.
      s.d = street ? s.exit.d : (s.exit.d + 1) % city.length; s.npcs = s.people[s.d];
      const gr = city[s.exit.d].grid; if (!street) r.pos = city[s.d].grid.nearestWalkable({ x: 90, y: 120 });
      const lead = { start: 0, lead: 1, area: 1 }[stage] ?? 2;
      if ('hint' in s.exit) Object.assign(s.exit, { hint: gr.nearestWalkable({ x: s.exit.at.x + 14, y: s.exit.at.y - 20 }), r: 48, known: lead > 0, found: lead > 1, trail: stage === 'last' ? s.d : undefined, called: 0 });
      r.clues = { start: 0, lead: 1, area: 1, found: 2 }[stage] ?? 3; s.clues = window.__clues.slice(0, 3 - Math.min(3, r.clues));
      s.clues.forEach((c, i) => { c.known = i === 0 && stage !== 'start'; });
      s.t = open - ({ start: 90, lead: 58, area: 58, found: 34, door: 34, last: 9, key: 20, lockdown: 0.02 }[stage] ?? 20) * 60 - 1;
      s.hunters.forEach((h, i) => { h.district = (s.d + 1 + (i % (city.length - 1))) % city.length; }); s.leads = []; s.wanted = 0; s.knownLook = null; s.ping.last = { t: s.t - 30, d: -1, at: { x: 0, y: 0 } }; s.ping.warned = false; s.ping.next = s.t + 503; s.hunters.forEach((h) => { h.mode = 'patrol'; }); s.npcs.forEach((n) => { if (street && n) { n.pos = { x: 100, y: 100 }; n.path = []; } });
      if (s.rpg) { s.rpg.picks = 0; s.rpg.lockdown = false; s.rpg.contractDay = 9; s.rpg.leveledAt = s.t; s.rpg.xp = 0; s.rpg.contracts = []; }
      Object.assign(r, { look: 'worker', oocUntil: 0, current: null, idle: null, sleep: null, hiding: false, queue: [], path: [], needs: { hunger: 90, thirst: 90, energy: 90 }, emptySince: { hunger: null, thirst: null, energy: null } });
      if (street) r.pos = gr.nearestWalkable({ x: s.exit.at.x + (stage === 'area' ? 26 : 7), y: s.exit.at.y + (stage === 'area' ? -30 : 7) });
      g.cues.prev = null;
      g.emit();
    }, scene);
    await wait(scene.startsWith('beat') ? 1500 : 2500);
    const kind = scene.split('-')[0];
    if (kind === 'plan') await G(() => window.__game.toggleLog());
    if (kind === 'map') await G(() => window.__game.toggleMap());
    if (scene === 'beat-found') await G(() => { const s = window.__game.s; s.exit.found = false; });
    if (scene === 'beat-key') await G(() => { const g = window.__game, s = g.s; g.cues.prev && (g.cues.prev.clues = 2); if ('hint' in s.exit) { s.exit.found = false; s.runner.pos = window.__city[s.d].grid.nearestWalkable({ x: 184 - s.exit.at.x, y: 248 - s.exit.at.y }); } });
    await wait(kind === 'beat' ? 900 : 1500);
    await p.screenshot({ path: `${out}/${scene}-${W}-${lang}.png` });
    const cut = await G(() => [...document.querySelectorAll('div')].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && e.checkVisibility({ opacityProperty: true }) && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).textOverflow === 'ellipsis').map((e) => e.textContent));
    console.log(scene, cut.length ? `cut: ${cut.join(' | ')}` : 'ok');
  }
  await b.close(); srv.close?.();
})().catch((e) => { console.error(e); process.exit(1); });
