// What you see from the roofs, and closed places from outside (decision 329). One page, one picture per scene.
// node roofview.cjs <webDir> <outDir> <tag> [scene,scene]
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, tag] = process.argv.slice(2);
const only = process.argv[5]?.split(',');
const SCENES = [
  ...[['low', 2, 13], ['mid', 4, 19], ['high', 7, 13], ['behind', 0, 13], ['behind-south', 0, 13], ['behind-far', 0, 23], ['night', 4, 23], ['ladder', 4, 13], ['den', 0, 13]].map(([name, storeys, hour]) => ({ name, storeys, hour })),
  ...[['shut-in', 'inside'], ['shut-behind', 'behind']].map(([name, shop]) => ({ name, shop, hour: 3 })), { name: 'open-in', shop: 'inside', hour: 12 },
].filter((s) => !only || only.includes(s.name));
(async () => {
  const srv = await serve(dir), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await (await b.newContext({ viewport: { width: 1200, height: 760 }, deviceScaleFactor: +(process.env.DPR ?? 1) })).newPage(); p.on('pageerror', (e) => console.log('ERR', e.message));
  const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms);
  await p.goto(srv.url); await p.waitForFunction(() => window.__game, null, { timeout: 30000 }); await wait(1000);
  await G(() => window.__game.introDone()); await wait(500); await G(() => window.__game.skipLineup()); await wait(500); await G(() => window.__game.breakoutSkip());
  for (let i = 0; i < 40 && !(await G(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; })); i++) await wait(300);
  for (const sc of SCENES) {
    const at = await G((sc) => {
      const g = window.__game, s = g.s, r = s.runner, C = window.__city; let pick = null;
      const roofs = (i) => window.__roofs({ ...s, d: i }), ok = (x, y, R) => x > 6 && y > 6 && x < R.CW - 6 && y < R.CH - 6;
      if (sc.shop) {
        for (let i = 0; i < C.length && !pick; i++) { const gr = C[i].grid; for (let y = 6; y < gr.CH - 6 && !pick; y++) for (let x = 6; x < gr.CW - 6 && !pick; x++) if (C[i].key === 'downtown' && gr.rows[y][x] === 'i' && gr.rows[y][x - 1] === '.') pick = { d: i, x, y }; }
        if (!pick) for (let i = 0; i < C.length && !pick; i++) { const gr = C[i].grid; for (let y = 6; y < gr.CH - 6 && !pick; y++) for (let x = 6; x < gr.CW - 6 && !pick; x++) if (gr.rows[y][x] === 'i') pick = { d: i, x, y }; }
        const gr = C[pick.d].grid, c = { x: pick.x * 8 + 4, y: pick.y * 8 + 4 };
        pick.npc = c; pick.pos = gr.nearestWalkable(sc.shop === 'inside' ? { x: c.x + 14, y: c.y + 12 } : { x: c.x - 9, y: c.y - 5 }); pick.z = 0;
      } else if (sc.name === 'den') {
        // Asleep on a mattress with a taller building in front.
        for (let i = 0; i < C.length; i++) { const R = roofs(i); for (const n of R.dens) { const { x, y } = n.cell, h = R.h[y * R.CW + x], up = Math.max(...[[1, 0], [0, 1], [1, 1]].map(([a, b]) => R.st[(y + b) * R.CW + x + a] ?? 0)) - h; if (up >= 1 && (!pick || up > pick.up)) pick = { up, d: i, pos: { ...n.at }, z: 1, h }; } }
      } else if (sc.name.startsWith('behind')) {
        // A roof with a much taller building right in front of it: to the east, to the south, or across the corner.
        for (let i = 0; i < C.length; i++) { const R = roofs(i); for (let y = 6; y < R.CH - 6; y++) for (let x = 6; x < R.CW - 6; x++) { const h = R.h[y * R.CW + x], at = (a, b) => R.h[(y + b) * R.CW + x + a], up = !h ? 0 : (sc.name === 'behind' ? at(1, 0) : sc.name === 'behind-south' ? at(0, 1) : at(1, 0) <= h && at(0, 1) <= h ? at(1, 1) : 0) - h; if (up >= 2 && (!pick || up > pick.up)) pick = { up, d: i, pos: { x: x * 8 + 5, y: y * 8 + 5 }, z: 1, h }; } }
      } else for (let i = 0; i < C.length; i++) {
        const R = roofs(i);
        for (const l of R.ladders) {
          const { x, y } = l.cell, h = R.h[y * R.CW + x]; if (!ok(x, y, R)) continue;
          const k = Math.abs(h - sc.storeys) + i * 0.01;
          if (!pick || k < pick.k) pick = { k, d: i, pos: { ...l.top }, z: 1, h };
        }
      }
      s.d = pick.d; g.closeControls?.(); g.skipTips(); g.tip = null; s.ping.next = 1e9; s.leads = []; s.wanted = 0; s.rivals = []; g.cues.dayPending = 0;
      s.t = Math.floor(s.t / 1440) * 1440 + sc.hour * 60; s.clues = []; s.goal = null;
      s.npcs.forEach((n, i) => { if (n) { n.path = []; if (sc.shop) n.pos = i ? { x: 2, y: 2 } : { ...pick.npc }; } });
      s.hunters.forEach((h) => { h.pos = { x: 2, y: 2 }; h.path = []; h.mode = 'patrol'; h.blindUntil = 1e9; h.district = s.d; });
      Object.assign(r, { current: null, idle: null, queue: [], path: [], pos: { ...pick.pos }, z: pick.z, needs: { hunger: 90, thirst: 90, energy: 90 } });
      if (sc.name === 'ladder') { const l = window.__roofs(s).ladders.find((q) => q.top.x === r.pos.x && q.top.y === r.pos.y); r.pos = { ...l.foot }; r.z = 0; r.queue = [{ kind: 'spot', spot: 'ladder', verb: 'climb', dest: l.id, at: l.foot, land: l.top }]; }
      r.sleep = sc.name === 'den' ? { quality: 'rough' } : null;
      s.heat = 0; g.zoom = 0; g.setSpeed(1); return { d: C[pick.d].key, h: pick.h, pos: pick.pos };
    }, sc);
    await wait(2600);
    await p.screenshot({ path: `${out}/${tag}-${sc.name}.jpg`, type: 'jpeg', quality: 88 });
    console.log(tag, sc.name, JSON.stringify(at));
  }
  await b.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
