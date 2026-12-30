// The speedhunt in a real run, posed: its headline (it starts with ping 1), the row on the console, a ping
// that brings the hunters in from all sides, the roadblocks, metro and city map with the roads shut, and the end screen after it got you.
// node speedhunt.cjs <webDir> <outDir> [scenes=alert,ping,surround,follow,you,road,pass,metro,map,blame,hacks,signs,caught,spoils] [w=390] [h=844] [controls=tap|mouse] [lang=en|de] [dpr=2]
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, scenes = 'alert,ping,surround,follow,you,road,pass,metro,map,blame,hacks,signs,caught,spoils', W = 390, H = 844, controls = 'tap', lang = 'en', dpr = 2] = process.argv.slice(2);
(async () => {
  const phone = controls !== 'mouse', srv = await serve(dir);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: +dpr, hasTouch: phone, isMobile: phone });
  await ctx.addInitScript(([c, l]) => { try { localStorage.setItem('survive.settings', JSON.stringify({ controls: 'tap', lang: l, ...(c === 'mouse' ? { mode: 'mouse' } : {}) })); } catch { /* private mode */ } }, [controls, lang]);
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message));
  const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms);
  await p.goto(srv.url); await p.waitForFunction(() => window.__game, null, { timeout: 30000 }); await wait(1000);
  await G(() => window.__game.introDone()); await wait(400); await G(() => window.__game.skipLineup()); await wait(400); await G(() => window.__game.breakoutSkip());
  for (let i = 0; i < 40 && !(await G(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; })); i++) await wait(300);
  await G(() => { const g = window.__game; g.skipTips(); g.closeControls(); }); await wait(2500);
  for (const scene of scenes.split(',')) {
    if (scene === 'metro' && !(await G(() => window.__city[window.__game.s.d].grid.cells('S').length))) { console.log('metro: none in this district, run it again'); continue; }
    const info = await G((scene) => {
      const g = window.__game, s = g.s, r = s.runner, gr = window.__city[s.d].grid, near = (dx, dy) => gr.nearestWalkable({ x: r.pos.x + dx, y: r.pos.y + dy });
      g.tip = null; g.tipsOff = true; g.speed = 1; g.cues.dayCard = null; g.cues.dayPending = null; g.lvl = null; if (s.rpg) s.rpg.picks = 0;
      if (g.logOpen) g.closeLog(); g.mapOpen = false;
      s.t = Math.floor(s.t / 1440) * 1440 + 12 * 60; s.ping.next = 1e9; s.ping.last = null; s.leads = []; s.knownLook = null; s.wanted = 0; s.toasts = []; s.buffs = {}; s.spotted = null; s.chase = null;
      Object.assign(r, { look: 'worker', oocUntil: 0, current: null, idle: null, sleep: null, hiding: false, queue: [], path: [], needs: { hunger: 90, thirst: 90, energy: 90 } });
      window.__all ??= s.hunters; s.hunters = [];
      const hunt = (o) => { s.speed = { day: 1, calls: 1, ready: 0, plan: null, judged: {}, hunt: { target: 'you', d: s.d, since: s.t - 60, until: s.t + 400, used: 1, hits: 1, next: 1e9, ...o } }; };
      // The roads are only shut if Custom Mode says so: these scenes show that.
      const shut = ['road', 'pass', 'metro', 'map', 'hacks'].includes(scene), rules = window.__game.rules;
      s.setup.custom = shut ? { ...rules, speedShuts: true } : undefined;
      if (scene === 'alert') s.speed = { ...s.speed, hunt: null };
      else if (scene === 'ping' || scene === 'surround') {
        s.hunters = window.__all.slice(0, 5).map((h, i) => ({ ...h, id: i, district: s.d, mode: 'patrol', path: [], pos: near([-34, 40, 30, -38, 4][i], [-22, -26, 30, 26, 52][i]), blindUntil: 1e9 }));
        hunt({ next: s.t + 1 });
      } else if (scene === 'follow') {
        // You got out: the crew is still next door when the ping finds you here.
        const next = (s.d + 1) % window.__city.length;
        s.hunters = window.__all.map((h, i) => ({ ...h, id: i, district: next, mode: 'patrol', path: [], blindUntil: 1e9 }));
        hunt({ d: next, next: s.t + 1 });
      } else if (scene === 'blame') hunt({ target: 1, heard: true, used: 3 });
      else hunt({ used: 2, heard: scene === 'you' });
      if (scene === 'you') s.wanted = 2;
      if (scene === 'road' || scene === 'pass') { const e = gr.cells('G').sort((a, b) => a.y - b.y || a.x - b.x), c = e[Math.floor(e.length / 2)], mid = { x: gr.W / 2, y: gr.H / 2 }, a = { x: c.x * 8 + 4, y: c.y * 8 + 4 }, side = Math.abs(a.x - mid.x) / gr.W > Math.abs(a.y - mid.y) / gr.H; r.pos = gr.nearestWalkable({ x: a.x + (side ? Math.sign(mid.x - a.x) * 13 : 0), y: a.y + (side ? 0 : Math.sign(mid.y - a.y) * 13) }); }
      if (scene === 'metro') { const c = gr.cells('S')[0]; r.pos = gr.nearestWalkable({ x: c.x * 8 + 4, y: c.y * 8 + 12 }); }
      if (scene === 'hacks') { s.jokers = ['gatecrash', 'scapegoat', 'decoy']; s.buffs = { gatecrash: s.t + 60 }; }
      if (scene === 'pass') s.buffs = { gatecrash: s.t + 60 };
      if (scene === 'map') g.mapOpen = true;
      if (scene === 'signs') g.openSigns();
      if (scene === 'caught') {
        const h = { ...window.__all[0], id: 0, district: s.d, mode: 'chase', chaseUntil: 1e9, blindUntil: 0, suspicion: 100, path: [], pos: near(9, 4) };
        s.hunters = [h]; r.look = 'hacker';
      }
      g.emit();
      return { t: s.t, d: s.d };
    }, scene);
    if (scene === 'alert') {
      await wait(1200);
      // The boss has the crew together and gives the word; the boss is next door, so nobody walks into the picture.
      await G(() => { const s = window.__game.s; s.track = undefined; s.hunters = window.__all.filter((h) => h.rank === Math.max(...window.__all.map((x) => x.rank ?? 0))).map((h) => ({ ...h, id: 0, district: (s.d + 1) % window.__city.length })); s.speed = { day: 1, calls: 0, ready: 0, judged: {}, hunt: null, plan: { target: 'you', d: s.d, at: { ...s.runner.pos }, since: s.t - 30, need: 0, answered: true } }; });
      await p.waitForFunction(() => window.__game.s.speed.hunt?.used === 1, null, { timeout: 20000 }); await wait(150);
    } else if (scene === 'caught') {
      await p.waitForFunction(() => window.__game.s.result, null, { timeout: 60000 });
      await p.waitForFunction(() => window.__game.screen === 'result' && window.__game.resultReady(), null, { timeout: 60000 }); await wait(1500);
    } else if (scene === 'spoils') {
      if ((await G(() => window.__game.screen)) !== 'result') throw new Error('spoils comes after caught');
    } else if (scene === 'follow') {
      await G(() => { window.__game.speed = 3; });
      await p.waitForFunction(() => window.__game.s.toasts.some((t) => /whole crew|ganze Truppe/.test(t.text)), null, { timeout: 60000 });
      await G(() => { window.__game.speed = 1; }); await wait(700);
    } else if (scene === 'ping' || scene === 'surround') {
      await p.waitForFunction(() => window.__game.s.speed.hunt.used === 2, null, { timeout: 20000 });
      if (scene === 'ping') await wait(700);
      else {
        // Fast forward till they stand round you. They are blind, so nobody gives chase.
        await G(() => { window.__game.speed = 3; });
        await p.waitForFunction(() => { const s = window.__game.s; return s.hunters.filter((h) => Math.hypot(h.pos.x - s.runner.pos.x, h.pos.y - s.runner.pos.y) < 18).length >= 4; }, null, { timeout: 60000 });
        await G(() => { window.__game.speed = 1; }); await wait(400);
      }
    } else await wait(2600);
    if (scene === 'spoils') { await G(() => window.__game.afterResult()); await wait(2500); }
    await p.screenshot({ path: `${out}/${scene}-${W}-${lang}.png` });
    console.log(scene, JSON.stringify(info), JSON.stringify(await G(() => ({ screen: window.__game.screen, hunt: window.__game.s.speed?.hunt ?? null, lane: window.__game.lane?.lines?.map((l) => l.text) }))));
    if (scene === 'spoils') break;
  }
  await b.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
