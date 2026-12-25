// The street test (decision 207) in a real browser, straight from its link: the look of each part, a check filling up,
// an opening, what gave you away, the first-time tips, and the end card with "Again".
// node street.cjs <webDir> <outDir>
const { chromium } = require('playwright');
const path = require('path');
const esbuild = require(require.resolve('esbuild', { paths: [path.join(__dirname, '../../node_modules'), path.join(__dirname, '../../../node_modules')] }));
const serve = require('./serve.cjs');
const [dir, out] = process.argv.slice(2);

(async () => {
  const srv = await serve(dir), b = await chromium.launch(), res = { errs: [] };
  const page = async (viewport, extra = {}) => {
    const p = await (await b.newContext({ viewport, deviceScaleFactor: 1, ...extra })).newPage();
    p.on('pageerror', (e) => res.errs.push(e.message));
    p.on('request', (q) => { if (/\/scores/.test(q.url())) res.board = (res.board ?? 0) + 1; });
    await p.goto(srv.url + '/?test=street');
    await p.waitForFunction(() => window.__game?.s?.street, null, { timeout: 30000 });
    await p.waitForTimeout(1500);
    return p;
  };
  // The game's own rules for places, bundled for the page, so this script never guesses where a part fits.
  const rules = (await esbuild.build({
    stdin: { contents: "export { placesFor, partAt } from './src/survival/street';", resolveDir: path.join(__dirname, '../../..'), loader: 'ts' },
    bundle: true, format: 'iife', globalName: '__rules', write: false, logLevel: 'error',
  })).outputFiles[0].text;
  const p = await page({ width: 700, height: 560 });
  await p.evaluate(rules.replace('var __rules', 'window.__rules'));
  const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms), shot = (n) => p.screenshot({ path: `${out}/${n}.png` });
  res.start = await G(() => { const g = window.__game, s = g.s; return { screen: g.screen, runs: g.streetRuns, look: s.runner.look, hunters: s.hunters.length }; });
  await shot('1-start');
  // A headless browser draws slowly: wait for drawn frames, not for time.
  const frames = (n) => G((n) => new Promise((r) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); }), n);
  // (Clearing a tip without seeing it only brings it back.)
  await G(() => { const g = window.__game; if (g.tip) g.dismissTip(true); });
  // Each part as you play it: stand at a place that fits, press Act once.
  res.parts = {};
  for (const [look, place, at] of [['worker', 'cafe', 720], ['worker', 'work', 540], ['cleaner', 'sidewalk', 600], ['visitor', 'park', 720], ['local', 'bench', 660]]) {
    const ok = await G(([look, place, at]) => {
      const g = window.__game, s = g.s, r = s.runner; g.speed = 1; s.t = at; r.look = look;
      const all = window.__rules.placesFor(window.__city[s.d].grid, look, at).filter((x) => x.place === place);
      if (!all.length) return false;
      const d = (q) => Math.hypot(q.at.x - r.pos.x, q.at.y - r.pos.y); all.sort((a, b) => d(a) - d(b));
      r.queue = []; r.current = null; r.idle = null; r.pos = { ...all[0].at };
      s.hunters.forEach((h, i) => { h.pos = { x: 2 + i, y: 2 }; h.path = []; h.mode = 'patrol'; h.check = undefined; });
      return true;
    }, [look, place, at]);
    if (!ok) { res.parts[`${look}:${place}`] = 'no such place in this district'; continue; }
    await frames(15); // the camera and the figure catch up
    await p.keyboard.down('e'); await frames(3); await p.keyboard.up('e');
    await p.waitForFunction(() => window.__game.s.runner.idle?.act, null, { timeout: 8000 }).catch(() => {}); await frames(12);
    res.parts[`${look}:${place}`] = await G(() => window.__game.s.runner.idle?.act ?? null);
    await shot(`2-part-${look}-${place}`);
  }
  // What a hunter shows, held still so each sign can be looked at.
  await G(() => { const g = window.__game; g.speed = 0; });
  const sign = async (name, f) => {
    await G((src) => { const s = window.__game.s, h = s.hunters[0], r = s.runner; h.pos = { x: r.pos.x + 5, y: r.pos.y }; h.path = []; h.check = h.slip = h.openUntil = undefined; h.mode = 'patrol'; new Function('s', 'h', src)(s, h); }, f);
    await frames(3); await shot(name);
  };
  await sign('3-check', 'h.check = { since: s.t - 7, seenAt: s.t };');
  await sign('4-opening', 'h.openUntil = s.t + 20;');
  for (const k of ['walk', 'place', 'stale', 'sprint', 'shard']) await sign(`5-slip-${k}`, `h.slip = { k: '${k}', until: s.t + 9 };`);
  // The end card, and "Again".
  await G(() => { const g = window.__game; g.s.hunters.forEach((h) => { h.check = h.slip = h.openUntil = undefined; h.pos = { x: 2, y: 2 }; }); g.speed = 1; g.s.t = 1199; });
  await p.waitForFunction(() => window.__game.screen === 'result', null, { timeout: 20000 }); await wait(1500);
  await shot('6-too-late');
  await p.getByText('Again').click(); await wait(1500);
  res.again = await G(() => { const g = window.__game; return { screen: g.screen, runs: g.streetRuns, t: Math.round(g.s.t) }; });
  const phone = await page({ width: 390, height: 844 }, { isMobile: true, hasTouch: true });
  await phone.screenshot({ path: `${out}/7-phone.png` });
  console.log(JSON.stringify(res, null, 1));
  await b.close(); srv.close();
  if (res.errs.length || res.board || res.again.runs !== 2) process.exit(1);
})();
