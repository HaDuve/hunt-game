// Everything that floats over people and places, in three posed scenes: talk (moods, names, a chat, an action under way),
// strip and sleep (the talk meters; asleep under a radio flash), hunt (ranks, alarms, radio calls, other hackers, edge arrows) and alarm (a local calling you in, asleep, the catch call).
// node bubbles.cjs <webDir> <outDir> [look=dollhouse|today] [w] [h] [hour=13] [scenes=talk,hunt,alarm] [lang=en] [dpr=2]
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, look = 'dollhouse', W = 390, H = 844, hour = 13, scenes = 'talk,hunt,alarm,strip,sleep', lang = 'en', dpr = 2] = process.argv.slice(2);
(async () => {
  const srv = await serve(dir);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: +dpr, hasTouch: +W < 600, isMobile: +W < 600, locale: lang });
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  // An export carries the live leaderboard address: nothing leaves this machine.
  await ctx.route((u) => /^https?:$/.test(u.protocol) && u.hostname !== 'localhost', (r) => { errs.push(`blocked ${r.request().method()} ${r.request().url()}`); return r.abort(); });
  // The same city every time, so two looks can be compared.
  await p.addInitScript(() => { let a = 20261222; Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; Date.now = () => 1.8e12; });
  await p.addInitScript(([look, lang]) => { try { localStorage.setItem('stc_look', look === 'dollhouse' ? look : 'classic'); localStorage.setItem('survive.settings', JSON.stringify({ ui: 'default', lang })); } catch {} }, [look, lang]);
  const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms);
  await p.goto(srv.url);
  await p.waitForFunction(() => window.__game, null, { timeout: 30000 });
  await wait(1200);
  await G(() => window.__game.introDone()); await wait(500);
  await G(() => window.__game.skipLineup()); await wait(500);
  await G(() => window.__game.breakoutSkip());
  await p.waitForFunction(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; }, null, { timeout: 30000 });
  await wait(1200);
  await G(() => window.__game.skipTips());
  for (const scene of scenes.split(',')) {
    await G(([scene, hour, de]) => {
      const g = window.__game, s = g.s, grid = window.__city[s.d].grid, r = s.runner;
      g.setSpeed(0); s.ping.next = 1e9; s.t = Math.floor(s.t / 1440) * 1440 + hour * 60; s.toasts.length = 0; g.bubbles = []; g.radio = null; g.cues.saysLater.clear(); g.cues.saidAt.clear();
      s.callWarn = null; s.ping.last = null; r.current = null; r.sleep = null; r.path = []; r.queue = []; s.traffic && (s.traffic.cars = []);
      const used = [];
      // The walkable tile nearest a wish that you can see and nobody else stands on.
      const spot = (dx, dy) => {
        let best = null, bd = 1e9; const fov = grid.fov(r.pos);
        for (let y = -34; y <= 34; y++) for (let x = -34; x <= 34; x++) {
          const a = { x: Math.round(r.pos.x) + x, y: Math.round(r.pos.y) + y };
          if (!grid.walkable(a) || !fov.has(grid.key(a)) || used.some((u) => Math.hypot(u.x - a.x, u.y - a.y) < 5)) continue;
          const d = Math.hypot(x - dx, y - dy); if (d < bd) { bd = d; best = a; }
        }
        used.push(best); return best;
      };
      used.push(r.pos);
      for (const n of s.npcs) if (n.pos) { n.pos = { x: 1, y: 1 }; n.path = []; n.contact = n.fixer = false; }
      for (const h of s.hunters) { h.district = (s.d + 1) % 7; h.pos = { x: 2, y: 2 }; h.path = []; h.mode = 'patrol'; h.suspicion = 0; h.nemesis = null; h.rank = 0; h.prey = undefined; h.card = false; h.blindUntil = 1e9; h.target = null; }
      for (const x of s.rivals ?? []) x.body = null;
      const say = (kind, id, line, tone) => g.bubbles.push({ who: { kind, id }, say: line, until: g.clk.now() + 1e7, at: g.clk.now() - 5000, ...(tone ? { tone } : {}) });
      const act = (verb, left) => { r.current = { action: { kind: 'spot', verb, at: r.pos }, left }; };
      if (scene === 'talk') {
        const at = [[-11, 3], [10, -4], [2, -14], [-4, 12], [13, 9]];
        at.forEach(([x, y], i) => { const n = s.npcs[i]; n.pos = spot(x, y); n.affinity = [0, 1, 0, 3, 0][i]; n.loyal = i === 3; });
        s.npcs[1].contact = true; s.npcs[1].name = 'Rosa'; s.npcs[2].fixer = true;
        say('npc', 0, de ? '🤨 Hey! Was machst du da?' : '🤨 Hey! What are you doing?');
        say('npc', 1, de ? 'Mein Auto steht gleich um die Ecke.' : 'My car’s round the corner.');
        say('npc', 4, de ? 'Ein Freund sah gestern Nacht ein Signal am Brunnen im Hafenviertel blinken.' : 'A friend saw a signal blinking by the fountain in Harbor last night.');
        act('drink', 2);
      } else if (scene === 'strip') {
        const n = s.npcs[0]; n.pos = spot(-5, 1); n.affinity = 2; s.talk = { npc: n.id, patience: 1, max: 3, last: s.t }; g.take({ kind: 'npc', id: n.id });
      } else if (scene === 'sleep') {
        for (const x of s.rivals ?? []) x.last = null;
        s.talk = null; r.needs.energy = 20; for (const h of s.hunters) h.pos = { x: 2, y: 2 }; s.wanted = 0;
      } else if (scene === 'hunt') {
        const hs = s.hunters.slice(0, 5), at = [[-12, -2], [4, -13], [13, 2], [-3, 13], [12, 14]];
        hs.forEach((h, i) => { h.district = s.d; h.pos = spot(...at[i]); });
        hs[0].rank = 2; hs[0].mode = 'chase'; if (hs[1]) { hs[1].rank = 1; hs[1].mode = 'investigate'; } if (hs[2]) { hs[2].nemesis = { rank: 1, traits: [] }; hs[2].mode = 'chase'; } if (hs[3]) hs[3].suspicion = 60;
        say('hunter', hs[0].id, de ? '📻 Kapuze auf der Flucht!' : '📻 Hoodie on the run!');
        if (hs[2]) say('hunter', hs[2].id, de ? 'Wo willst du denn hin?' : 'Where are you off to?');
        (s.rivals ?? []).forEach((x, i) => { x.d = s.d; x.caught = null; x.body = { pos: spot([-14, 6, 40][i] ?? 0, [9, 10, 40][i] ?? 0), path: [], progress: 0, speed: 0, chaser: null }; x.last = null; });
        if (s.rivals?.[0]) say('rival', s.rivals[0].id, de ? 'Lauf!' : 'Run for it!');
        s.ping.last = { d: s.d, at: { x: 6, y: 6 }, r: 12, t: s.t };
        for (const c of s.clues) if (c.d === s.d) c.known = true;
      } else {
        const n = s.npcs[0]; n.pos = spot(-11, -2); s.callWarn = { npc: n.id, d: s.d, until: s.t + 3 };
        const h = s.hunters[0]; h.district = s.d; h.pos = spot(11, 3); h.rank = 1; h.mode = 'chase';
        say('hunter', h.id, de ? '📻 Hab dich! Ziel gesichert, alle Einheiten zu mir.' : '📻 Got you! Target secured, all units on me.', 'catch');
        if (s.rivals?.[0]) { const x = s.rivals[0]; x.d = s.d; x.last = { d: s.d, at: spot(3, 13), r: 8, t: s.t }; }
      }
      g.emit();
    }, [scene, +hour, lang === 'de']).catch((e) => { throw new Error(`${scene}: ${e.message}`); });
    await wait(scene === 'sleep' ? 800 : 3500);
    // Asleep the clock runs fast and the flash is gone in 2.4 s: hold that one moment still (software GL is slow).
    if (scene === 'sleep') {
      await G((de) => {
        const g = window.__game; g.s.runner.sleep = { quality: 'rough', until: g.s.t + 300 };
        g.radio = { id: 987654, text: de ? 'Kapuze auf der Flucht!' : 'Hoodie on the run!', call: 'VEX-03', look: 'default' }; g.emit();
      }, lang === 'de');
      await wait(900);
      await G(() => { window.requestAnimationFrame = () => 0; for (const a of document.getAnimations()) { a.currentTime = 1500; a.pause(); } });
      await wait(300);
    }
    await p.screenshot({ path: `${out}/${look}-${W}-${hour}-${lang}-${scene}.png` });
  }
  if (errs.length) console.log('ERRORS', errs.slice(0, 5));
  await b.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
