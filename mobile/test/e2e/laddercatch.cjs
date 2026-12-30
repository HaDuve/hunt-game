// The ways to be caught on a ladder (onLadder.ts): the last moment before the grab, held still, and what follows.
// node laddercatch.cjs <webDir> <outDir> <floor|roof|meetdown|meetup|safe> [storeys] [zoom]
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, how, storeys = 5, zoom = 2] = process.argv.slice(2);
(async () => {
  const srv = await serve(dir), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await (await b.newContext({ viewport: { width: 900, height: 900 } })).newPage(); p.on('pageerror', (e) => console.log('ERR', e.message));
  const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms);
  await p.goto(srv.url); await p.waitForFunction(() => window.__game, null, { timeout: 30000 }); await wait(1000);
  await G(() => window.__game.introDone()); await wait(500); await G(() => window.__game.skipLineup()); await wait(500); await G(() => window.__game.breakoutSkip());
  for (let i = 0; i < 40 && !(await G(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; })); i++) await wait(300);
  await G(([how, storeys, zoom]) => {
    const g = window.__game, s = g.s, r = s.runner; let best = null;
    for (let i = 0; i < window.__city.length; i++) { const R = window.__roofs({ ...s, d: i }); for (const l of R.ladders) { const h = R.h[l.cell.y * R.CW + l.cell.x], k = Math.abs(h - storeys) + (l.face === 'S' ? 0 : 0.6); if (!best || k < best.k) best = { k, d: i, l, h }; } }
    s.d = best.d; const l = best.l;
    g.closeControls?.(); g.skipTips(); g.tip = null; s.ping.next = 1e9; s.leads = []; s.rivals = []; g.cues.dayPending = 0; s.t = Math.floor(s.t / 1440) * 1440 + 13 * 60;
    for (const n of s.npcs) if (n) { n.pos = { x: 2, y: 2 }; n.path = []; }
    s.hunters = s.hunters.slice(0, 1); const h = s.hunters[0], hUp = how === 'roof' || how === 'meetup', down = how === 'meetdown' || how === 'roof';
    Object.assign(r, { current: null, idle: null, queue: [], path: [], pos: { ...(down ? l.top : l.foot) }, z: down ? 1 : 0, needs: { hunger: 90, thirst: 90, energy: 90 } });
    const act = { kind: 'spot', spot: 'ladder', verb: down ? 'descend' : 'climb', dest: l.id, at: { ...(down ? l.top : l.foot) }, land: { ...(down ? l.foot : l.top) } }, of = 5 * (best.h + 1);
    // Already on the rungs: `from` of the way along when it starts.
    // Feet at `at` storeys: just inside the hunter's reach, or just past it.
    const H = best.h, K = (at, up) => { const k = (at + 0.4) / (H + 1); return up ? k : 1 - k; };
    const mine = how === 'floor' ? 2.75 : how === 'safe' ? 3.1 : how === 'roof' ? H - 0.55 : how === 'meetdown' ? H - 1 : 1, from = how === 'roof' ? 0.13 : K(mine, !down), hers = how === 'meetdown' ? mine - 2.55 : mine + 2.55;
    Object.assign(h, { district: s.d, z: hUp ? 1 : 0, pos: { ...(hUp ? l.top : l.foot) }, path: [], via: null, climb: null, mode: 'chase', target: { ...(hUp ? l.top : l.foot) }, tz: hUp ? 1 : 0, chaseStart: s.t - 60, chaseUntil: s.t + 99, giveUpAt: s.t + 99, blindUntil: 0, reelUntil: 1e9, suspicion: 100 });
    s.spotted = undefined; g.zoom = zoom; g.setSpeed(0); window.__go = () => {
      r.current = { action: act, left: of * (1 - from), of }; r.queue = [act];
      if (how.startsWith('meet')) h.climb = { from: { ...(hUp ? l.top : l.foot) }, to: { ...(hUp ? l.foot : l.top) }, z: hUp ? 0 : 1, t0: s.t - K(hers, !hUp) * 10 * (H + 1), until: s.t + (1 - K(hers, !hUp)) * 10 * (H + 1) };
      h.reelUntil = 0; g.setSpeed(1);
    };
    window.__info = () => { const c = r.current; return `${best.h} storeys, you ${c ? (1 - c.left / c.of).toFixed(2) : '-'}, z ${r.z}, ${s.result ? s.result.text : 'free'}, screen ${g.screen}`; };
    window.__go(); g.setSpeed(0);
  }, [how, +storeys, +zoom]);
  await wait(4500);
  const clip = { x: 225, y: 150, width: 450, height: 600 }, take = async (n) => { await p.screenshot({ path: `${out}/${how}-${n}.jpg`, clip, type: 'jpeg', quality: 90 }); console.log(how, n, await G(() => window.__info())); };
  await take('before'); await G(() => window.__game.setSpeed(1));
  if (how === 'safe') await wait(3000);
  else { await p.waitForFunction(() => window.__game.s.result, null, { timeout: 40000, polling: 16 }).catch(() => {}); await wait(700); }
  await take('after');
  await b.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
