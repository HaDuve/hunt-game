// The backdoor as an object you can point at: at rest, under the mouse (rim and pill), and from the street in front of it,
// while it is shut and once it is open.
// node doorhover.cjs <webDir> <outDir> [w=1280] [h=800] [lang=en|de] [dpr=2]
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, W = 1280, H = 800, lang = 'en', dpr = 2] = process.argv.slice(2);
(async () => {
  const phone = +W < 900, srv = await serve(dir), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: +dpr, hasTouch: phone, isMobile: phone });
  await ctx.addInitScript(([l, phone]) => { try { localStorage.setItem('survive.settings', JSON.stringify({ controls: 'tap', lang: l, ...(phone ? {} : { mode: 'mouse' }) })); } catch { /* private mode */ } }, [lang, phone]);
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message));
  const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms);
  await p.goto(srv.url); await p.waitForFunction(() => window.__game, null, { timeout: 30000 }); await wait(1000);
  await G(() => window.__game.introDone()); await wait(400); await G(() => window.__game.skipLineup()); await wait(400); await G(() => window.__game.breakoutSkip());
  for (let i = 0; i < 40 && !(await G(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; })); i++) await wait(300);
  await G(() => { const g = window.__game; g.skipTips(); g.closeControls(); });
  for (const open of [false, true]) {
    await G((open) => {
      const g = window.__game, s = g.s, r = s.runner, gr = window.__city[s.exit.d].grid, e = s.exit;
      Object.assign(g, { tip: null, tipsOff: true, lvl: null, gpsPin: null }); g.cues.dayCard = null; g.cues.dayPending = null;
      s.d = e.d; s.people[s.d] = s.npcs = []; s.hunters = []; s.clues = []; s.walkers = []; s.leads = []; s.wanted = 0; s.draft = null; s.ping.next = 1e9;
      if (s.rpg) Object.assign(s.rpg, { picks: 0, lockdown: open, contractDay: 9, contracts: [] });
      e.known = e.found = true; r.clues = open ? 3 : 2; s.t = 480 + 4 * 1440 + (open ? 300 : -20 * 60);
      const wall = gr.rows[Math.floor(e.at.y / 8)][Math.floor(e.at.x / 8) - 1] === '#', to = wall ? { x: e.at.x + 5, y: e.at.y + 2 } : { x: e.at.x + 2, y: e.at.y + 5 };
      Object.assign(r, { pos: gr.nearestWalkable(to), path: [], queue: [], current: null, idle: null, sleep: null, hiding: false, needs: { hunger: 90, thirst: 90, energy: 90 } }); g.setSpeed(0);
    }, open);
    await wait(3000);
    // The door's leaf on screen, off the drawn rim where this build has one.
    const q = await G(() => { const g = window.__game, v = g.view, e = g.s.exit, x = (e.at.x + 0.5) / 8, y = (e.at.y + 0.5) / 8, o = g.objectsHere().find((k) => k.spot === 'exit'), c = o ? { x: o.parts[0].reduce((a, k) => a + k.x, 0) / 8, y: o.parts[0].reduce((a, k) => a + k.y, 0) / 8 } : { x: x - 0.5, y }; return { x: v.w / 2 + (c.x - c.y - (v.cam.x - v.cam.y)) * v.tw / 2, y: v.cy + (c.x + c.y - (v.cam.x + v.cam.y)) * v.tw / 4 - v.tw * 0.25, tw: v.tw }; });
    const shot = async (name) => { const m = await G(() => { const m = window.__game.shown(); return m && `${m.step.word} on ${m.on?.spot ?? m.on?.kind}`; }); await p.screenshot({ path: `${out}/${open ? 'open' : 'shut'}-${name}-${W}-${lang}.png` }); console.log(open ? 'open' : 'shut', name, '·', m, JSON.stringify(q)); };
    await shot('rest');
    if (phone) { await p.touchscreen.tap(q.x, q.y); await G(() => window.__game.setSpeed(0)); } else await p.mouse.move(q.x, q.y, { steps: 3 });
    await wait(700); await shot(phone ? 'tap' : 'hover');
    if (!phone) await p.mouse.move(5, +H - 5);
  }
  await b.close(); srv.close?.();
})().catch((e) => { console.error(e); process.exit(1); });
