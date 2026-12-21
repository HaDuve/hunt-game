// Level-up wait proof shots: a level-up banked mid-chat and mid-chase must not take the screen until it's over.
// node levelwait.cjs <webDir> <outDir> [w] [h]  →  chat-1-during, chat-2-after, chase-1-during, chase-2-after
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, W = 390, H = 844] = process.argv.slice(2);
(async () => {
  const srv = await serve(dir);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: 2, hasTouch: true, isMobile: +W < 600 });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  const G = (f, a) => p.evaluate(f, a);
  const wait = (ms) => p.waitForTimeout(ms);
  const shot = (name) => p.screenshot({ path: `${out}/${name}.png` });
  const state = () => G(() => { const g = window.__game, s = g.s; return { lvl: !!g.lvl, picks: s.rpg.picks, talk: !!s.talk, chase: s.hunters.some((h) => h.district === s.d && h.mode === 'chase') }; });
  await p.goto(srv.url);
  await p.waitForFunction(() => window.__game, null, { timeout: 30000 });
  await wait(1500);
  await G(() => window.__game.introDone()); await wait(800);
  await G(() => window.__game.skipLineup()); await wait(800);
  await G(() => window.__game.breakoutSkip());
  await p.waitForFunction(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; }, null, { timeout: 30000 });
  await wait(1500);
  await G(() => window.__game.skipTips());
  // Calm street, daytime, hunters away; a local stands next to you.
  await G(() => {
    const g = window.__game, s = g.s, r = s.runner;
    s.ping.next = 1e9;
    s.t = Math.floor(s.t / 1440) * 1440 + 13 * 60;
    for (const h of s.hunters) { h.pos = { x: 2, y: 2 }; h.path = []; h.mode = 'patrol'; h.target = null; h.blindUntil = 1e9; }
    const n = s.npcs.filter((x) => x.district === s.d).sort((a, b) => Math.hypot(a.pos.x - r.pos.x, a.pos.y - r.pos.y) - Math.hypot(b.pos.x - r.pos.x, b.pos.y - r.pos.y))[0];
    n.pos = { x: r.pos.x + 3, y: r.pos.y }; n.path = []; n.mood = 'friendly';
    g.zoom = 0; g.setSpeed(1);
    r.queue = [{ kind: 'npc', npc: n.id, verb: 'chat' }];
  });
  await p.waitForFunction(() => !!window.__game.s.talk, null, { timeout: 20000 });
  // Bank a level mid-chat (as the chat's own XP would).
  await G(() => { const rp = window.__game.s.rpg; rp.level++; rp.picks++; });
  await wait(900);
  console.log('chat during', await state());
  await shot('chat-1-during');
  // Walk off: the chat ends, then the level-up opens.
  await G(() => { const s = window.__game.s; s.talk = null; });
  await wait(2500);
  console.log('chat after', await state());
  await shot('chat-2-after');
  if (await G(() => !!window.__game.lvl)) { await G(() => { const g = window.__game; g.skipLevelBurst(); g.takeSkill(0); }); await wait(800); }
  // A chase: a hunter a few steps off, held in chase pose (and out of reach) while a level is banked.
  await G(() => {
    const s = window.__game.s, r = s.runner, h = s.hunters[0];
    window.__hold = setInterval(() => { h.district = s.d; h.pos = { x: r.pos.x + 22, y: r.pos.y }; h.path = []; h.mode = 'chase'; h.target = { ...r.pos }; }, 30);
  });
  await wait(600);
  await G(() => { const rp = window.__game.s.rpg; rp.level++; rp.picks++; });
  await wait(900);
  console.log('chase during', await state());
  await shot('chase-1-during');
  await G(() => { clearInterval(window.__hold); const s = window.__game.s; for (const h of s.hunters) { h.mode = 'patrol'; h.target = null; h.pos = { x: 2, y: 2 }; h.blindUntil = 1e9; } });
  await wait(2500);
  console.log('chase after', await state());
  await shot('chase-2-after');
  if (errs.length) console.log('page errors', errs);
  await b.close(); srv.close();
})();
