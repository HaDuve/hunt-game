// The two ending films, on real runs: the bot plays each seed to its end in Node, the browser stages that very moment, and the
// clock is stepped by hand, so every still is at the same millisecond on any machine.
// node endings.cjs <webDir> <outDir> [w] [h] [seeds: 1000,2002] [ms: 100,900,1800,2700]
// CALM=1: reduced motion. LOOK=classic: the old look. SHED=1: an escape by a corner without a house. DPR=2: sharper stills.
const { chromium } = require('playwright'), path = require('path');
const serve = require('./serve.cjs');
const [dir, out, W = 390, H = 844, SEEDS = '1000', AT = '100,900,1800,2700'] = process.argv.slice(2);
const root = path.join(__dirname, '../../..'), esbuild = require(path.join(root, 'node_modules/esbuild'));
const src = (f) => JSON.stringify(path.join(root, 'src/survival', f));
(async () => {
  const js = esbuild.buildSync({ stdin: { contents: `import { playRun } from ${src('bot.ts')}; import { CITY, buildCity } from ${src('city.ts')}; import { newSim } from ${src('sim.ts')};
    window.__play = (seed, shed) => { if (shed) { const s = newSim(seed); buildCity(['campus', 'yards', 'suburbs', 'civic']); const g = CITY[0].grid; s.t += 4 * 1440 + 300; s.runner.clues = 3; s.exit = { d: 0, at: g.nearestWalkable({ x: 172, y: 236 }) }; s.d = 0; s.runner.pos = { x: s.exit.at.x + 1, y: s.exit.at.y - 1 }; s.runner.path = []; s.result = { kind: 'win', text: '' }; return { s, city: CITY }; } let s = null; playRun(seed, undefined, (x) => { s = x; }); return { s, city: CITY }; };`, resolveDir: root, loader: 'ts' }, bundle: true, write: false, format: 'iife', target: 'es2022' }).outputFiles[0].text;
  const srv = await serve(dir), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const calm = process.env.CALM === '1';
  await Promise.all(SEEDS.split(',').map(async (seed) => {
    const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: +(process.env.DPR || 1), hasTouch: +W < 600, isMobile: +W < 600, reducedMotion: calm ? 'reduce' : 'no-preference' });
    const p = await ctx.newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.clock.install();
    await p.goto(srv.url + (process.env.LOOK ? `?look=${process.env.LOOK}` : '')); await p.waitForFunction(() => window.__game, null, { timeout: 60000 });
    await p.clock.pauseAt(await p.evaluate(() => Date.now() + 15000));
    const step = async (ms, by = 50) => { for (let t = 0; t < ms; t += by) await p.clock.fastForward(Math.min(by, ms - t)); };
    const G = (f, a) => p.evaluate(f, a);
    await step(600, 150); await G(() => { const g = window.__game; g.enter(); g.introDone(); g.deploy(); }); await step(1200, 100);
    await G(() => { const g = window.__game; g.skipLineup(); g.breakoutSkip(); g.closeControls(); g.dayPending = null; }); await step(1500, 100);
    await p.addScriptTag({ content: js });
    const info = await G(([seed, shed]) => {
      const g = window.__game, { s, city } = window.__play(+seed, shed), res = s.result;
      window.__city.splice(0, window.__city.length, ...city);
      g.breakout = null; g.skipTips(); g.tip = null; g.dayCard = null; g.beat = null; s.result = null; s.spotted = null; s.toasts = []; g.s = s; g.setSpeed(0); window.__res = res;
      return { kind: res?.kind, by: res?.by, d: city[s.d].name, hour: Math.round((s.t / 60) % 24), z: s.runner.z, hiding: s.runner.hiding, doing: s.runner.current?.action.verb };
    }, [seed, process.env.SHED === '1']);
    // People's bodies arrive over the (real) network, everything else on the stepped clock.
    for (let i = 0; i < 8; i++) { await step(300, 100); await p.waitForTimeout(250); }
    await G(() => { const g = window.__game; g.tip = null; g.beat = null; g.s.result = window.__res; g.speed = 1; });
    await step(20, 20);
    let now = 0;
    for (const at of AT.split(',').map(Number)) { await step(at - now, 34); now = at; await p.screenshot({ path: `${out}/${seed}-${W}-${String(at).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 88 }); }
    console.log(seed, JSON.stringify(info), errs.length ? JSON.stringify(errs.slice(0, 3)) : 'no errors');
    await ctx.close();
  }));
  await b.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
