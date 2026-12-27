// The in-run overlays, posed: the Today sheet, the map (plain, with a spot picked, with a waypoint, on a trip), a level-up, the
// hacks with an offer, the radar shot, the message lane, a headline, the day card and the settings' preview. Saves a shot of
// each and lists words cut with "…".
// node overlays.cjs <webDir> <outDir> [scenes] [w=390] [h=844] [controls=tap|mouse] [lang=en|de] [dpr=2]
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const ALL = 'day,lane,danger,shard,lost,today,map,spot,pin,trip,level,levelpick,hacks,swap,radar,settings';
const [dir, out, scenes = ALL, W = 390, H = 844, controls = 'tap', lang = 'en', dpr = 2] = process.argv.slice(2);
const cut = () => [...document.querySelectorAll('div')].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && e.checkVisibility({ opacityProperty: true }) && !e.closest('[aria-hidden="true"]') && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).textOverflow === 'ellipsis').map((e) => `cut: ${e.textContent}`);
(async () => {
  const phone = controls !== 'mouse', srv = await serve(dir);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: +dpr, hasTouch: phone, isMobile: phone });
  await ctx.addInitScript(([c, l]) => { try { localStorage.setItem('survive.settings', JSON.stringify({ controls: 'tap', lang: l, ...(c === 'mouse' ? { mode: 'mouse' } : {}) })); } catch { /* private mode */ } }, [controls, lang]);
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message));
  const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms);
  await p.goto(srv.url); await p.waitForFunction(() => window.__game, null, { timeout: 30000 }); await wait(800);
  await G(() => window.__game.introDone()); await wait(300); await G(() => window.__game.skipLineup()); await wait(300); await G(() => window.__game.breakoutSkip());
  for (let i = 0; i < 40 && !(await G(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; })); i++) await wait(250);
  await G(() => { const g = window.__game; g.skipTips(); g.closeControls(); g.tipsOff = true; }); await G(() => { window.__game.s.wanted = 1; }); await wait(1500);
  if (phone) await p.touchscreen.tap(+W / 2, 4);
  for (const scene of scenes.split(',')) {
    await G((scene) => {
      const g = window.__game, s = g.s, r = s.runner, city = window.__city, now = g.frameNow, day = 1440;
      g.tip = null; g.tipsOff = true; g.speed = 1; g.cues.dayCard = null; g.cues.dayPending = null; g.cues.beat = null; g.lvl = null; if (s.rpg) s.rpg.picks = 0;
      if (g.cues.lane) g.cues.lane.clear(); g.pops = [];
      g.mapOpen = g.logOpen = false; g.jOpen = false; g.jSel = null; s.draft = null; g.overview = null; s.travel = null; g.departFx = g.arriveFx = null; g.gpsPin = null; if (g.settingsOpen) g.closeSettings();
      s.hunters.forEach((h) => { h.mode = 'patrol'; h.suspicion = 0; }); s.wanted = 1; if (g.cues.prev) g.cues.prev.wanted = 1; s.talk = null; s.knownLook = null;
      r.look = 'worker'; r.needs = { hunger: 80, thirst: 80, energy: 80 };
      const others = city.map((c) => c.id).filter((d) => d !== s.d), at = (d, fx, fy) => { const gr = city[d].grid; return gr.nearestWalkable({ x: fx * gr.W, y: fy * gr.H }); };
      s.people[others[0]][0].loyal = true;
      s.clues.forEach((c, i) => { c.known = i === 0; });
      (s.rivals ?? []).forEach((x, i) => { x.last = i < 3 ? { t: s.t, d: others[others.length > 1 && i < 2 ? 1 : 0], at: at(others[others.length > 1 && i < 2 ? 1 : 0], 0.5 + i * 0.08, 0.5) } : null; });
      if (s.rivals?.[3]) s.rivals[3].caught = s.t;
      if (scene === 'day') { s.t = day + 8 * 60 + 5; g.cues.dayPending = 2; }
      if (scene === 'lane' || scene === 'danger') {
        const say = (text) => s.toasts.push({ t: s.t, text });
        say('📶 shard signal'); s.rpg.fx.push({ kind: 'set', text: '🧥 Ghost set', v: 2, n: ++s.rpg.fxN }); s.rpg.fx.push({ kind: 'xp', v: 12, at: { ...r.pos }, n: ++s.rpg.fxN });
        if (scene === 'danger') { say('👣 Followed!'); say('⚠️ Parched'); }
      }
      if (scene === 'shard') r.clues = Math.min(2, r.clues + 1);
      if (scene === 'lost') s.log.push({ t: s.t, d: s.d, kind: 'escaped', text: 'x', mins: 7, near: 3, grade: 2 });
      if (scene === 'today') { s.toasts.push({ t: s.t, text: '👣 Followed! A camera saw you. A hunter gets here in 4 min: move away now.' }); g.openLog ? g.openLog() : g.toggleLog(); }
      if (['map', 'spot', 'pin'].includes(scene)) g.toggleMap ? g.toggleMap() : (g.mapOpen = true);
      if (scene === 'pin') g.setPin(others[0], 0.4, 0.4);
      if (scene === 'trip') { const to = city.find((c) => c.hasSubway && c.id !== s.d) ?? city[others[0]], mode = city[s.d].hasSubway ? 'subway' : 'walk'; g.departSeen = s.travel = { from: s.d, to: to.id, mode, depart: s.t - 6, arrive: s.t + 18, at: at(to.id, 0.5, 0.5) }; }
      if (scene.startsWith('level')) { s.rpg.picks = 2; g.openLevelUp(now); g.skipLevelBurst(); g.skipLevelBurst(); }
      if (scene === 'hacks' || scene === 'swap') { s.jokers = ['reveal', 'decoy', 'blackout'].slice(0, g.handInfo().size); s.draft = ['smoke', 'scan', 'regen']; g.openJokers(); }
      if (scene === 'radar') { s.revealUntil = s.t + 60; g.overview = { phase: 'out', t0: now, kind: 'radio' }; }
      if (scene === 'settings') g.openSettings();
      g.emit();
    }, scene).catch((e) => console.log(scene, 'POSE', e.message.split('\n')[0]));
    if (scene === 'day') { await wait(1200); await G(() => { const g = window.__game; g.lvl = null; g.s.rpg.picks = 0; g.cues.lane?.clear(); g.cues.beat = null; g.cues.dayCard = null; g.cues.dayPending = 2; }); }
    if (scene === 'day') await p.waitForFunction(() => window.__game.dayCard, null, { timeout: 8000 }).catch(() => console.log('day: no card'));
    if (scene === 'danger') await p.waitForFunction(() => { const l = window.__game.cues.lane; return !l || l.danger; }, null, { timeout: 4000 }).catch(() => console.log('danger: no line'));
    await wait({ day: 2100, radar: 2600, level: 900, lane: 700, danger: 0, shard: 700, lost: 700 }[scene] ?? 900);
    if (scene === 'spot') { const d = await p.locator('[aria-label*=": "][role="button"]').first().boundingBox(); if (d) await (phone ? p.touchscreen.tap(d.x + d.width * 0.3, d.y + d.height * 0.3) : p.mouse.move(d.x + d.width * 0.3, d.y + d.height * 0.3)); await wait(500); }
    if (scene === 'levelpick') { await G(() => { const g = window.__game; g.selectSkill(1); }); await wait(400); }
    if (scene === 'swap') { await G(() => { const g = window.__game; g.selectJoker('draft', 0); g.confirmJoker(); }); await wait(400); }
    if (scene === 'settings') await wait(500);
    await p.screenshot({ path: `${out}/${scene}-${W}-${controls}-${lang}.png` });
    const bad = await G(cut); console.log(scene, bad.length ? JSON.stringify(bad) : 'ok');
  }
  await b.close(); srv.close();
})();
