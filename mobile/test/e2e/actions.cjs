// Action animations in the running game (pose.ts): forces the runner into each action and saves a close crop.
// node actions.cjs <webDir> <outDir> [2d|3d] [w] [h]
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, gfx = '3d', W = 390, H = 844] = process.argv.slice(2);
(async () => {
  const srv = await serve(dir);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: 2, hasTouch: true, isMobile: +W < 600 });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.addInitScript((g) => { try { if (g === '2d') localStorage.setItem('stc_gfx', '2d'); } catch {} }, gfx);
  const G = (f, a) => p.evaluate(f, a);
  const wait = (ms) => p.waitForTimeout(ms);
  await p.goto(srv.url);
  await p.waitForFunction(() => window.__game, null, { timeout: 30000 });
  await wait(1500);
  await p.mouse.click(+W / 2, +H * 0.5);
  await wait(1200);
  await p.getByRole('button', { name: 'Skip' }).click();
  await wait(900); await p.keyboard.press('Enter');
  await wait(3500);
  await G(() => window.__game.skipTips());
  // Daylight, no hunters, closest zoom, paused (the pose keeps looping on the frame clock).
  await G(() => {
    const g = window.__game, s = g.s;
    s.hunters = []; s.ping.next = 1e9; s.leads = [];
    s.t = Math.floor(s.t / 1440) * 1440 + 13 * 60;
    g.zoom = 2; g.setSpeed(0);
  });
  await wait(800);
  const at = await G(() => ({ ...window.__game.s.runner.pos }));
  const crop = { x: +W / 2 - 110, y: +H / 2 - 150, width: 220, height: 220 };
  const clear = () => G(() => { const r = window.__game.s.runner; r.current = null; r.idle = null; r.sleep = null; r.hiding = false; r.queue = []; });
  const DUR = { search: 12, pickup: 3, tip: 4, drink: 5 };
  const spot = (verb, spotKind, u, dx = 4) => G(([verb, spotKind, u, at, dx, dur]) => {
    const s = window.__game.s, r = s.runner;
    r.current = { action: { kind: 'spot', verb, spot: spotKind, at: { x: at.x + dx, y: at.y - dx } }, left: dur * (1 - u) };
  }, [verb, spotKind, u, at, dx, DUR[verb]]);
  const shots = [
    ['01-chat', async () => G((at) => {
      const s = window.__game.s, r = s.runner, i = s.npcs.findIndex((n) => !n.staff);
      const n = s.npcs[i]; n.pos = { x: at.x + 3.5, y: at.y - 3.5 }; n.path = []; n.idleUntil = 1e9;
      r.current = { action: { kind: 'npc', npc: i, verb: 'chat' }, left: 5 };
    }, at)],
    ['02-search', () => spot('search', 'bin', 0.5)],
    ['03-pickup', () => spot('pickup', 'clue', 0.47)],
    ['04-tip', () => spot('tip', 'phone', 0.5)],
    ['05-drink', () => spot('drink', 'fountain', 0.6)],
    ['06-copy', () => G((at) => {
      const s = window.__game.s, r = s.runner, i = s.npcs.findIndex((n) => !n.staff);
      s.npcs[i].pos = { x: at.x + 3.5, y: at.y - 3.5 }; s.npcs[i].path = []; s.npcs[i].idleUntil = 1e9;
      r.current = { action: { kind: 'npc', npc: i, verb: 'copy' }, left: 6 * 0.4 };
    }, at)],
    ['07-sit-cafe', () => G((at) => { window.__game.s.runner.idle = { verb: 'sit', spot: 'cafe', at: { x: at.x + 6, y: at.y }, since: window.__game.s.t }; }, at)],
    ['08-pigeons', () => G((at) => { window.__game.s.runner.idle = { verb: 'pigeons', spot: 'park', at: { x: at.x + 6, y: at.y }, since: window.__game.s.t }; }, at)],
    ['09-sleep', () => G(() => { const r = window.__game.s.runner; r.needs.energy = 2; r.sleep = { quality: 'rough' }; })],
  ];
  for (const [name, set] of shots) {
    await clear(); await wait(700);
    await set(); await wait(name === '03-pickup' ? 450 : 1300);
    await p.screenshot({ path: `${out}/${gfx}-${name}.png`, clip: crop });
    console.log('shot', gfx, name);
  }
  if (errs.length) console.log('errors', errs);
  await b.close(); srv.close();
})();
