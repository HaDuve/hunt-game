// The one mark in the running game (decision 209): stands the runner by one thing of each kind, saves a shot of the pill and
// of the first tap, and prints what the mark said. With S in the list it also rides the metro's circle and gets off again.
// node flows.cjs <webDir> <outDir> [controls=thumbs|tap|mouse] [things=C,b,l,d,S,ladder,npc,bag]
// Things: a cell letter of the city plan (C café, b bin, l laundromat, i library, z shelter, P park, S metro…), or ladder, npc, bag.
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, controls = 'thumbs', list = 'C,b,l,i,ladder,npc,bag,S'] = process.argv.slice(2);
const phone = controls !== 'mouse', W = phone ? 390 : 1100, H = phone ? 844 : 700;
(async () => {
  const srv = await serve(dir), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: W, height: H }, hasTouch: phone, isMobile: phone });
  await ctx.addInitScript((c) => { try { localStorage.setItem('survive.settings', JSON.stringify({ controls: c })); } catch { /* private mode */ } }, controls);
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message));
  const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms), shot = (n) => p.screenshot({ path: `${out}/${controls}-${n}.png` });
  await p.goto(srv.url); await p.waitForFunction(() => window.__game, null, { timeout: 30000 }); await wait(1000);
  await G(() => window.__game.introDone()); await wait(500); await G(() => window.__game.skipLineup()); await wait(500); await G(() => window.__game.breakoutSkip());
  for (let i = 0; i < 40 && !(await G(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; })); i++) await wait(300);
  await wait(5000);
  const mark = () => G(() => { const g = window.__game, m = g.mark(); g.skipTips(); return m && `${m.on?.kind ?? 'metro'} ${m.step.word} | + ${m.step.gain} | - ${m.step.loss} | ${m.step.seen} | ${m.left} more${m.progress === null ? '' : ' | under way'}`; });
  for (const c of list.split(',')) {
    const found = await G((c) => {
      const g = window.__game, s = g.s, C = window.__city, r = s.runner;
      g.skipTips(); g.tip = null; s.hunters = []; s.ping.next = 1e9; s.leads = []; if (s.rpg) s.rpg.picks = 0; g.lvl = null;
      Object.assign(s, { flow: null, talk: null, travel: null, t: Math.floor(s.t / 1440) * 1440 + 13 * 60 });
      Object.assign(r, { current: null, idle: null, sleep: null, hiding: false, queue: [], path: [], z: 0, needs: { hunger: 35, thirst: 40, energy: 45 } });
      let at;
      if (c === 'npc' || c === 'bag') at = s.npcs.find((n) => (c === 'bag' ? n.laundry : !n.staff && !n.laundry))?.pos;
      else if (c === 'ladder') at = window.__roofs(s).ladders[0]?.foot;
      else {
        const d = C[s.d].grid.cells(c).length ? s.d : C.findIndex((x) => x.grid.cells(c).length);
        if (d >= 0) { s.d = d; const q = C[d].grid.cells(c)[0]; at = { x: q.x * 8 + 4, y: q.y * 8 + 4 }; }
      }
      if (at) r.pos = C[s.d].grid.nearestWalkable({ x: at.x + 1.5, y: at.y + 1.5 });
      return !!at;
    }, c);
    if (!found) { console.log(c, 'none here'); continue; }
    await wait(900); console.log(c, await mark()); await shot(c);
    await G(() => window.__game.act()); await wait(800); console.log('  tap:', await mark()); await shot(`${c}-1`);
    if (c !== 'S') continue;
    for (let i = 0; i < 12 && !(await G(() => window.__game.s.travel?.loop)); i++) await wait(500);
    await wait(2500); console.log('  riding:', await mark()); await shot('S-ride');
    await wait(3000); console.log('  still on:', await mark());
    await G(() => window.__game.act());
    for (let i = 0; i < 20 && (await G(() => !!window.__game.s.travel)); i++) await wait(500);
    console.log('  off:', await G(() => !window.__game.s.travel)); await shot('S-off');
  }
  await b.close(); srv.close();
})();
