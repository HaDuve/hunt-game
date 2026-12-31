// The fixer's trade (decision 225): the mark on the street, picking a hack, the reel mid-spin, then each prize landing.
// The reel's CSS animations are paused and stepped by hand, so every frame is exact even on a slow headless GPU.
// `input` trades three times with real input instead: a controller, the keyboard, the mouse or a finger.
// `film` writes f000.jpg… at 20 frames a second: a pick, the whole spin and an implant landing, for a clip.
// node trade.cjs <webDir> <outDir> [w] [h] [dpr] [lang] [only=mark,pick,spin,done,input,film] [reduced=0] [hacks=coffee,badge,flashbang]
const { chromium } = require('playwright');
const fs = require('fs');
const serve = require('./serve.cjs');
const [dir, out, W = 390, H = 844, DPR = 2, LANG = 'en', ONLY = 'mark,pick,spin,done', REDUCED = 0, HACKS = 'coffee,badge,flashbang'] = process.argv.slice(2);
const only = ONLY.split(',');
(async () => {
  const srv = await serve(dir);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: +DPR, hasTouch: +W < 600, isMobile: +W < 600, reducedMotion: +REDUCED ? 'reduce' : 'no-preference' });
  await ctx.addInitScript((lang) => { try { localStorage.setItem('survive.settings', JSON.stringify({ controls: 'tap', lang })); } catch {} }, LANG);
  await ctx.addInitScript(() => {
    const pad = { id: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 02fd)', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    window.__pad = { on: false, press(i, v) { this.on = true; pad.buttons[i] = { pressed: v, value: v ? 1 : 0 }; } };
    navigator.getGamepads = () => (window.__pad.on ? [pad] : []);
  });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  const G = (f, a) => p.evaluate(f, a), shot = (n) => p.screenshot({ path: `${out}/${n}.png` });
  await p.goto(srv.url);
  await p.waitForFunction(() => window.__game, null, { timeout: 30000 });
  await p.waitForTimeout(800);
  await G(() => { const g = window.__game; g.enter(); g.introDone(); g.deploy(); g.skipLineup(); g.breakoutSkip(); });
  await p.waitForTimeout(600);
  await G(() => window.__game.closeControls());
  await p.waitForFunction(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; }, null, { timeout: 30000 });
  await p.waitForTimeout(800);
  await G(() => { const g = window.__game; g.skipTips(); Object.defineProperty(g, 'tip', { get: () => null, set() {} }); g.cues.dayCard = null; g.cues.dayPending = null; });
  await G((hacks) => {
    const g = window.__game, s = g.s, r = s.runner, n = s.npcs.find((x) => x.fixer);
    s.ping.next = 1e9; r.look = 'local'; s.jokers = hacks; r.needs.hunger = 40; r.needs.thirst = 50;
    for (const h of s.hunters) { h.pos = { x: 2, y: 2 }; h.path = []; h.mode = 'patrol'; h.target = null; h.blindUntil = 1e9; }
    for (const q of s.npcs) if (q !== n) { q.pos = { x: 1, y: 1 }; q.path = []; }
    n.path = []; n.idleUntil = 1e9; r.pos = { x: n.pos.x + 2, y: n.pos.y }; r.path = [];
  }, HACKS.split(','));
  await p.waitForTimeout(1500);
  if (only.includes('mark')) await shot('mark');
  await G(() => { const g = window.__game; g.speed = 1; g.take({ kind: 'npc', id: g.s.npcs.find((x) => x.fixer).id }); });
  await p.waitForFunction(() => window.__game.trade, null, { timeout: 9000 });
  await p.waitForTimeout(900);
  console.log('trade', JSON.stringify(await G(() => window.__game.trade)));
  if (only.includes('input')) {
    let bad = 0;
    const wait = (ms) => p.waitForTimeout(ms), st = () => G(() => { const g = window.__game; return g.trade ? `${g.trade.phase}${g.trade.phase === 'pick' ? g.trade.sel : ''}` : 'closed'; });
    const is = async (k, want) => { const ok = await p.waitForFunction((w) => { const g = window.__game, t = g.trade; return (t ? `${t.phase}${t.phase === 'pick' ? t.sel : ''}` : 'closed') === w; }, want, { timeout: 5000 }).then(() => true, () => false); if (!ok) bad++; console.log(ok ? 'ok ' : 'BAD', k, ok ? want : `${await st()}, wanted ${want}`); await wait(700); };
    const again = async () => { await G((h) => { const g = window.__game, s = g.s; s.trade = { npc: s.npcs.find((x) => x.fixer).id }; s.rpg.deals = {}; s.rpg.picks = 0; s.jokers = h; g.lvl = null; }, HACKS.split(',')); await is('opens', 'pick0'); };
    const pad = async (i) => { await G((i) => window.__pad.press(i, true), i); await wait(250); await G((i) => window.__pad.press(i, false), i); await wait(250); };
    const key = async (k) => { await p.keyboard.down(k); await wait(250); await p.keyboard.up(k); await wait(150); };
    // The reel would land on its own before slow frames show it: hold its clock.
    const hold = () => G(() => { window.__game.trade.at = 1e15; });
    const release = () => G(() => { const g = window.__game; if (g.trade) g.trade.at = g.frameNow - 1000; });
    await is('opened', 'pick0');
    for (const [name, right, go] of [['pad', () => pad(15), () => pad(0)], ['keys', () => key('ArrowRight'), () => key('Enter')]]) {
      await right(); await is(`${name} right`, 'pick1');
      await shot(`input-${name}`);
      await go(); await hold(); await is(`${name} trades`, 'spin'); await go(); await is(`${name} stops the reel`, 'done'); await release(); await go(); await is(`${name} takes it`, 'closed');
      await again();
    }
    const box = p.getByRole('button', { name: /flash\.exe:/ }), tap = (l) => (+W < 600 ? l.tap() : l.click());
    await tap(box); await is('tap picks', 'pick2');
    await tap(p.getByRole('button', { name: LANG === 'de' ? /tauschen$/ : /^Trade / }).last()); await hold(); await is('tap trades', 'spin');
    await tap(p.getByRole('button', { name: LANG === 'de' ? 'Walze stoppen' : 'Stop the reel' })); await is('tap stops the reel', 'done'); await release();
    await tap(p.getByRole('button', { name: LANG === 'de' ? /^(Nehmen|Pech gehabt)$/ : /^(Take it|Tough luck)$/ })); await is('tap takes it', 'closed');
    console.log(bad ? `${bad} BAD` : 'all input ok');
    if (errs.length) console.log('page errors', errs);
    await b.close(); srv.close(); return;
  }
  if (only.includes('film')) {
    let i = 0;
    const clip = +W < 600 ? { x: 0, y: Math.max(0, (H - 600) / 2), width: +W, height: Math.min(600, +H) } : undefined;
    const frame = async () => p.screenshot({ path: `${out}/f${String(i++).padStart(3, '0')}.jpg`, quality: 88, clip });
    // Only what the new phase started is stepped: the backdrop has long faded in.
    const mark = () => G(() => { window.__old = new Set(document.getAnimations()); });
    const at = (ms) => G((ms) => { for (const a of document.getAnimations()) if (!window.__old.has(a)) { a.pause(); a.currentTime = ms; } }, ms);
    const name = (n) => `${out}/f${String(n).padStart(3, '0')}.jpg`;
    const hold = async (n) => { await frame(); for (const src = i - 1; i <= src + n - 1;) fs.copyFileSync(name(src), name(i++)); };
    // The city behind stands still while you trade: stop drawing it, so a frame takes a moment instead of a second.
    await G(() => { window.requestAnimationFrame = () => 0; });
    await hold(12);
    for (const sel of [1, 2]) { await G((n) => window.__game.selectTrade(n), sel); await p.waitForTimeout(600); await hold(sel === 2 ? 16 : 10); }
    await mark();
    await G(() => { const g = window.__game; g.trade.at = -1e9; g.nextTrade(); g.trade.at = 1e15; g.s.trade = { ...g.s.trade, prize: 'implant', got: undefined, traced: true }; g.emit(); });
    await p.waitForTimeout(60);
    for (let ms = 0; ms <= 3000; ms += 50) { await at(ms); await frame(); }
    await mark();
    await G(() => window.__game.nextTrade());
    await p.waitForTimeout(60);
    for (let ms = 0; ms <= 1800; ms += 50) { await at(ms); await frame(); }
    await hold(24);
    console.log('frames', i); await b.close(); srv.close(); return;
  }
  if (only.includes('pick')) { await shot('pick'); await G(() => window.__game.selectTrade(2)); await p.waitForTimeout(700); await shot('pick-epic'); }
  await G(() => { const g = window.__game; g.selectTrade(1); });
  await p.waitForTimeout(500);
  const keep = await G(() => JSON.stringify(window.__game.s.trade));
  await G(() => window.__game.nextTrade());
  if (!+REDUCED && only.includes('spin')) {
    await G(() => { window.__game.trade.at = 1e15; });
    await p.waitForTimeout(250);
    for (const ms of [120, 700, 2300]) { await G((ms) => { for (const a of document.getAnimations()) { a.pause(); a.currentTime = ms; } }, ms); await shot(`spin-${ms}`); }
  }
  console.log('kept', keep, 'rolled', JSON.stringify(await G(() => window.__game.s.trade)));
  // Every landing in turn: the roll is put in by hand, the screen lands it itself.
  const all = [['meal'], ['slate', null, true], ['up', 'flashbang'], ['shard'], ['implant'], ['dud', null, true]];
  if (only.includes('done')) for (const [prize, got, traced] of all) {
    await G(([prize, got, traced]) => {
      const g = window.__game; g.s.trade = { ...g.s.trade, gave: 'badge', prize, got: got ?? undefined, traced: !!traced };
      g.trade = { id: g.trade.id + 1, phase: 'spin', sel: 1, at: g.frameNow - 1e6 };
    }, [prize, got, traced]);
    await p.waitForFunction(() => window.__game.trade.phase === 'done');
    await p.waitForTimeout(80);
    if (prize === 'implant') for (const ms of [120, 420]) { await G((ms) => { for (const a of document.getAnimations()) { a.pause(); a.currentTime = ms; } }, ms); await shot(`land-${ms}`); }
    await p.waitForTimeout(+REDUCED ? 100 : 300);
    await G(() => { for (const a of document.getAnimations()) { try { a.finish(); } catch { a.play(); } } });
    await p.waitForTimeout(250);
    await shot(`got-${prize}`);
  }
  await G(() => window.__game.closeTrade());
  await p.waitForTimeout(300);
  console.log('closed', await G(() => window.__game.trade), 'sim', await G(() => window.__game.s.trade));
  if (errs.length) console.log('page errors', errs);
  await b.close(); srv.close();
})();
