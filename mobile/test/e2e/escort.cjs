// A couch or a lift walks off by itself: nothing is pressed after the ask. Saves a picture of the look, the walk and the arrival.
// node escort.cjs <webDir> <outDir> [w] [h] [scale] [couch|lift]
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, W = 390, H = 844, DPR = 2, verb = 'couch'] = process.argv.slice(2);
(async () => {
  const srv = await serve(dir), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await (await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: +DPR, hasTouch: +W < 600, isMobile: +W < 600 })).newPage();
  // Software rendering is slow, so a picture is taken with the page held: no frame runs meanwhile.
  await p.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window), q = [];
    window.requestAnimationFrame = (f) => (window.__held ? (q.push(f), 0) : raf(f));
    window.__hold = (on) => { window.__held = on; if (!on) for (const f of q.splice(0)) raf(f); };
  });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms), tag = `${+W < 600 ? 'phone' : 'desktop'}-${verb}`;
  const shot = async (n) => { await G(() => window.__hold(true)); await p.screenshot({ path: `${out}/${tag}-${n}.png` }); await G(() => window.__hold(false)); };
  await p.goto(srv.url); await p.waitForFunction(() => window.__game, null, { timeout: 30000 }); await wait(1000);
  await G(() => window.__game.introDone()); await wait(400); await G(() => window.__game.skipLineup()); await wait(400); await G(() => window.__game.breakoutSkip());
  for (let i = 0; i < 60 && !(await G(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; })); i++) await wait(300);
  await G(() => { const g = window.__game; g.skipTips(); g.closeControls(); g.tipsOff = true; }); await wait(9000);
  await G((verb) => {
    const g = window.__game, s = g.s, r = s.runner; g.skipTips(); g.tip = null;
    s.hunters = []; s.ping.next = 1e9; s.leads = [];
    s.t = Math.floor(s.t / 1440) * 1440 + (verb === 'couch' ? 20 : 13) * 60;
    const d = (n) => Math.hypot(n.pos.x - r.pos.x, n.pos.y - r.pos.y);
    const n = s.npcs.filter((x) => !x.staff && !x.fixer && x.role !== 'cleaner').sort((a, b) => d(a) - d(b))[0];
    n.pos = { x: r.pos.x + 2, y: r.pos.y }; n.path = []; n.loyal = true; n.affinity = 9; n.stock.couch = 1;
    if (verb === 'lift') { const to = s.d ? 0 : 1; s.pin = to; g.gpsPin = { d: to, at: { x: 100, y: 100 }, walk: { x: 100, y: 100 } }; }
    s.talk = { npc: n.id, patience: 9, max: 9, last: s.t }; r.queue = [{ kind: 'npc', npc: n.id, verb }]; window.__n = n.id;
  }, verb);
  const until = async (f, ms) => { const end = Date.now() + ms; while (Date.now() < end) { if (await G(f)) return true; await wait(60); } return false; };
  const at = () => G(() => { const g = window.__game, s = g.s; return { you: { ...s.runner.pos }, host: { ...s.npcs[window.__n].pos }, look: g.overview?.phase, escort: !!s.escort, inside: !!s.stay, car: !!s.onboard || !!s.travel }; });
  console.log(tag, 'look', await until(() => { const g = window.__game, o = g.overview; if (o?.kind !== 'bed' || g.frameNow - o.t0 < 1000) return false; window.__hold(true); return true; }, 20000)); await shot('1-look');
  const from = await at();
  console.log(tag, 'flew back in', await until(() => !window.__game.overview, 12000));
  await wait(6000); await shot('2-walk'); console.log(tag, JSON.stringify({ from, now: await at() }));
  await G(() => { window.__game.setSpeed?.(3); });
  console.log(tag, 'arrived', await until(() => { const s = window.__game.s; return !!(s.stay || s.onboard || s.travel); }, 80000)); await shot('3-there');
  console.log(tag, JSON.stringify(await at()), 'errors', JSON.stringify(errs.slice(0, 5)));
  await b.close(); srv.close();
})();
