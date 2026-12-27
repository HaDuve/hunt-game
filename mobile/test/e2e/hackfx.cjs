// Hack looks proof shots (owner QA, Dec 2026): every hack run on its own, with the game paused, cropped round you; then
// several at once. node hackfx.cjs <webDir> <outDir> [w] [h]
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, W = 390, H = 844] = process.argv.slice(2);
const ALL = ['reveal', 'decoy', 'blackout', 'smoke', 'scan', 'regen', 'safehouse', 'adrenaline', 'flashbang', 'caltrops', 'scanner', 'rations', 'pills', 'binmap', 'stash', 'silver', 'gift', 'badge', 'coffee', 'jacket', 'mask', 'scout', 'ticket', 'coldtrail', 'gloves', 'dronejam', 'springs', 'focus', 'coin'];
const LAST = ['datatape', 'implant'];
(async () => {
  const srv = await serve(dir);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: 2, hasTouch: +W < 600, isMobile: +W < 600 });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  const G = (f, a) => p.evaluate(f, a);
  const wait = (ms) => p.waitForTimeout(ms);
  await p.goto(srv.url);
  await p.waitForFunction(() => window.__game, null, { timeout: 30000 });
  await wait(1500);
  await G(() => window.__game.introDone()); await wait(800);
  await G(() => window.__game.skipLineup()); await wait(800);
  await G(() => window.__game.breakoutSkip());
  await p.waitForFunction(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; }, null, { timeout: 30000 });
  await wait(1500);
  await G(() => window.__game.skipTips());
  // Walk a little so the trail looks (streaks, footprints, spikes) have steps to show, then freeze time at noon.
  await G(() => { const g = window.__game; g.setSpeed(1); });
  await wait(2500);
  await G(() => { const g = window.__game, s = g.s; g.setSpeed(0); s.ping.next = 1e9; s.t = Math.floor(s.t / 1440) * 1440 + 12 * 60; for (const h of s.hunters) h.blindUntil = 0; });
  const clip = { x: Math.round(+W / 2 - 130), y: Math.round(+H * 0.5 - 150), width: 260, height: 230 };
  const use = async (j, extra) => {
    // The trail looks need steps: walk first (the trail is kept whatever runs), then run the hack and shoot at once.
    if (['adrenaline', 'springs', 'caltrops'].includes(j)) {
      let moved = 0;
      await G(() => { const s = window.__game.s; for (const h of s.hunters) if (h.district === s.d) { h.pos = { x: 4, y: 4 }; h.mode = 'patrol'; h.blindUntil = s.t + 1e5; } });
      for (const [dx, dy] of [[150, 60], [-150, 60], [150, -80], [-150, -80], [0, 140], [0, -140]]) {
        const a = await G(({ x, y }) => { const g = window.__game; g.speed = 2; g.tap(x, y); return { ...g.s.runner.pos }; }, { x: +W / 2 + dx, y: +H / 2 + dy });
        await wait(1300);
        const b2 = await G(() => ({ ...window.__game.s.runner.pos }));
        moved = Math.hypot(b2.x - a.x, b2.y - a.y);
        if (moved > 6) break;
      }
      await G(() => { window.__game.speed = 0; }); console.log(j, 'walked', moved.toFixed(1)); 
    }
    await G(({ j, extra }) => {
      const g = window.__game, s = g.s, r = s.runner;
      s.hackFx = {}; s.buffs = {}; s.blackoutUntil = 0; s.revealUntil = 0; s.offGridUntil = 0; s.ping.decoy = null; s.escort = null; s.smoke = [];
      // Two hunters near you (one chasing) and the walk trail behind you, for the looks that act on them.
            const hs = ['adrenaline', 'springs'].includes(j) ? [] : s.hunters.filter((h) => h.district === s.d).slice(0, 2);
      hs.forEach((h, i) => { h.pos = { x: r.pos.x + (i ? -14 : 16), y: r.pos.y + (i ? 10 : -6) }; h.mode = i && (j === 'caltrops') ? 'chase' : 'patrol'; h.suspicion = 0; h.blindUntil = j === 'flashbang' ? 0 : s.t + 1e5; });
      if (j === 'decoy') { const at = { ...r.pos }; r.pos = { x: r.pos.x + 22, y: r.pos.y + 6 }; s.jokers = [j]; g.openJokers(); g.toggleUpload(0); g.confirmJoker(); g.uploadFrame(5); g.speed = 0; s.ping.decoy.at = at; }
      else { s.jokers = [j]; g.openJokers(); g.toggleUpload(0); g.confirmJoker(); g.uploadFrame(5); g.speed = 0; }
      if (j === 'safehouse') { r.path = []; }
      s.t += extra; g.overview = null; g.lvl = null; g.lvlQueue = []; if (s.rpg) s.rpg.picks = 0;
      g.emit();
    }, { j, extra });
    await wait(300);
    await G(() => { const g = window.__game; g.overview = null; g.lvl = null; g.lvlQueue = []; if (g.s.rpg) g.s.rpg.picks = 0; g.speed = 0; });
    await wait(400);
  };
  for (const [i, j] of ALL.entries()) {
    const flash = ['rations', 'stash', 'gift', 'coldtrail', 'datatape', 'implant', 'smoke', 'flashbang'].includes(j);
    await use(j, ['adrenaline', 'caltrops', 'springs'].includes(j) ? 9 : j === 'flashbang' ? 3 : j === 'rations' ? 10 : flash ? 9 : 20);
    await p.screenshot({ path: `${out}/${String(i + 1).padStart(2, '0')}-${j}.png`, clip: j === 'safehouse' ? undefined : clip });
  }
  // Several at once (set straight on the state: the hack menu can be locked by then): radio, halo, PRESS card, footprints and steam read apart.
  await G(() => { const g = window.__game, s = g.s; g.lvl = null; g.lvlQueue = []; if (s.rpg) s.rpg.picks = 0; s.hackFx = {}; s.buffs = {}; for (const j of ['scanner', 'focus', 'badge', 'springs', 'coffee']) { s.buffs[j] = s.t + 100; s.hackFx[j] = { at: s.t - 20, until: s.t + 100 }; } g.overview = null; g.lvl = null; g.emit(); });
  await wait(700);
  await p.screenshot({ path: `${out}/29-stacked.png`, clip });
  // At night, a blackout with the radar running.
  await G(() => { const g = window.__game, s = g.s; g.lvl = null; g.lvlQueue = []; if (s.rpg) s.rpg.picks = 0; s.hackFx = {}; s.buffs = {}; s.t = Math.floor(s.t / 1440) * 1440 + 22 * 60; s.blackoutUntil = s.revealUntil = s.t + 40; for (const j of ['blackout', 'reveal']) s.hackFx[j] = { at: s.t - 20, until: s.t + 40 }; g.overview = null; g.lvl = null; g.emit(); });
  await wait(900);
  await p.screenshot({ path: `${out}/30-night-blackout-radar.png`, clip });
  // The XP hacks open a level-up, so they go last.
  for (const [i, j] of LAST.entries()) { await use(j, 9); await p.screenshot({ path: `${out}/${31 + i}-${j}.png`, clip }); }
  console.log('errors', JSON.stringify(errs.slice(0, 10)));
  await b.close(); srv.close();
})();
