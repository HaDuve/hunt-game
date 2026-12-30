// Both openings, still by still: the first intro's beats and a run's opening after each kind of last run. The clock is held
// at each moment, so the same frame comes back every time (docs/cinematics.md).
// node intros.cjs <webDir> <outDir> [w=390] [h=844] [lang=en] [dpr=2] [only=intro,caught,won,…]
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, W = 390, H = 844, lang = 'en', dpr = 2, only = ''] = process.argv.slice(2);
const INTRO = [[0, 1200], [0, 1900], [0, 3600], [0, 5600], [1, 1000], [1, 3000], [1, 4900], [2, 1200], [2, 2900], [2, 5200], [2, 7400], [2, 8450], [2, 8800], [3, 300], [3, 1500], [3, 4600], [4, 3600]];
const PAST = { first: { runs: 0 }, caught: { last: 'caught' }, nemesis: { last: 'caught', nemesis: 'Vex' }, collapsed: { last: 'collapsed' }, won: { last: 'win', copies: 1 }, last: { last: 'win', copies: 2 }, plain: {} };
const VAN = [900, 1900, 2600, 3300, 4400, 5200], COUCH = [1150, 2200, 3800, 5000, 5600], STREET = [600, 1800, 3300, 4400, 5000];
const RUN = { first: STREET, caught: VAN, nemesis: VAN, collapsed: COUCH, won: STREET, last: STREET, plain: STREET };
(async () => {
  const srv = await serve(dir), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: +dpr, locale: lang }), p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await ctx.route((u) => /^https?:$/.test(u.protocol) && u.hostname !== 'localhost', (r) => r.abort());
  await p.addInitScript((lang) => {
    let a = 20261222; Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    try { localStorage.setItem('survive.settings', JSON.stringify({ ui: 'default', lang })); } catch {}
  }, lang);
  // One clock for the page (performance.now and every frame's time), so it can run up to a moment and stop there.
  await p.addInitScript(() => {
    const real = performance.now.bind(performance), raf = window.requestAnimationFrame.bind(window);
    let off = 0; window.__stop = Infinity;
    const now = () => Math.min(real() - off, window.__stop);
    window.__go = (ms) => { off = real() - now(); window.__stop = now() + ms; };
    performance.now = now; window.requestAnimationFrame = (f) => raf(() => f(now()));
  });
  const LEAD = 450; // played live before each still, so people are mid-step and the camera has settled
  const fresh = async () => { await p.goto(srv.url); await p.waitForFunction(() => window.__game, null, { timeout: 30000 }); await p.waitForTimeout(1000); };
  const still = async (name) => { await p.waitForFunction(() => performance.now() >= window.__stop, null, { timeout: 20000 }); await p.waitForTimeout(250); await p.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 88 }); };
  const want = (k) => !only || only.split(',').includes(k);
  if (want('intro')) {
    await fresh();
    await p.evaluate(() => window.__game.enter());
    for (const [k, ms] of INTRO) {
      await p.evaluate(([k, ms, lead]) => { const g = window.__game; window.__go(lead); g.introShow(k); g.introT0 = performance.now() - ms + lead; g.emit(); }, [k, ms, LEAD]);
      await still(`intro-${k}-${String(ms).padStart(4, '0')}`);
    }
  }
  for (const [kind, past] of Object.entries(PAST)) if (want(kind)) {
    await fresh();
    await p.evaluate(([past, kind]) => { const g = window.__game, m = g.meta; g.enter(); g.introRoom = false; m.runs = past.runs ?? 3; m.last = past.last; if (past.nemesis) { m.nemesis = { name: past.nemesis, app: g.s.hunters[0].app, rank: 1, traits: [], caught: 1 }; } m.crew = Array.from({ length: past.copies ?? 0 }, (_, i) => ({ alias: 'Moth', hood: i, run: i + 1 })); g.deploy(); for (let i = 0; i < 50 && g.crewScene().kind !== kind; i++) g.runSeed += 7919; g.skipLineup(); }, [past, kind]);
    for (const ms of RUN[kind]) {
      await p.evaluate(([ms, lead]) => { const g = window.__game; window.__go(lead); g.opening.t0 = performance.now() - ms + lead; }, [ms, Math.min(LEAD, ms)]);
      await still(`run-${kind}-${String(ms).padStart(4, '0')}`);
    }
  }
  console.log(errs.length ? errs : 'no page errors');
  await b.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
