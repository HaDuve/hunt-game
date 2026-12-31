// A hunter you can see, on the street behind a building (decision 355): the building goes down, a closed place with its roof on, and nothing
// of them ever lies over a wall. `kind`: house, shut (a closed place, at 3 at night), or roof (you on a roof: they stay hidden).
// node behindwall.cjs <webDir> <outDir> <tag> [hours] [nth] [kind]
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, tag, hours = '13,23', nth = '0', kind = 'house'] = process.argv.slice(2);
(async () => {
  const srv = await serve(dir), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await (await b.newContext({ viewport: { width: 1200, height: 760 }, deviceScaleFactor: +(process.env.DPR ?? 1) })).newPage(); p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => { if (/shader|WebGLProgram/i.test(m.text())) console.log('GL', m.text().slice(0, 600)); });
  const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms);
  await p.addInitScript(() => { Date.now = () => 1767000000000; let a = 7; Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }); // the same city every time
  await p.goto(srv.url); await p.waitForFunction(() => window.__game, null, { timeout: 30000 }); await wait(1000);
  await G(() => window.__game.introDone()); await wait(500); await G(() => window.__game.skipLineup()); await wait(500); await G(() => window.__game.breakoutSkip());
  for (let i = 0; i < 40 && !(await G(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; })); i++) await wait(300);
  for (const hour of hours.split(',').map(Number)) {
    const at = await G(([hour, nth, kind]) => {
      const g = window.__game, s = g.s, r = s.runner, C = window.__city; let pick = null, skip = nth;
      // Him on open ground right behind a low house, you on the street a few cells off with a clear line to him, and nothing before you.
      for (let i = 0; i < C.length && !pick; i++) {
        const gr = C[i].grid, R = window.__roofs({ ...s, d: i }), st = (x, y) => R.st[y * R.CW + x] ?? 0, low = (x, y) => st(x, y) > 0 && st(x, y) < 3 && (kind === 'shut' ? 'icl'.includes(gr.rows[y][x]) : gr.rows[y][x] === '#');
        for (let y = 5; y < gr.CH - 6 && !pick; y++) for (let x = 5; x < gr.CW - 6 && !pick; x++) {
          const h = { x: x * 8 + 5, y: y * 8 + 5 };
          if (st(x, y) || (kind === 'shut' ? !low(x + 1, y + 1) && !low(x + 1, y) && !low(x, y + 1) : !low(x + 1, y + 1) || !(low(x + 1, y) || low(x, y + 1))) || !gr.walkable(h)) continue;
          for (const [a, b] of [[3, 0], [0, 3], [2, 0], [0, 2]]) {
            // On a roof: the one you stand on, with him down in the street behind the next house.
            const me = { x: (x + a) * 8 + 5, y: (y + b) * 8 + 5 };
            if (kind === 'roof' ? R.h[(y + b) * R.CW + x + a] > 2 && skip-- <= 0 : !st(x + a, y + b) && gr.walkable(me) && gr.lineOfSight(h, me) && skip-- <= 0) { pick = { d: i, me, h, st: st(x + 1, y + 1) }; break; }
          }
        }
      }
      if (!pick) return null;
      s.d = pick.d; g.closeControls?.(); g.skipTips(); g.tip = null; s.ping.next = 1e9; s.leads = []; s.wanted = 0; s.rivals = []; g.cues.dayPending = 0;
      s.t = Math.floor(s.t / 1440) * 1440 + hour * 60; s.clues = []; s.goal = null; s.npcs.forEach((n) => { if (n) { n.path = []; n.pos = { x: 2, y: 2 }; } });
      const him = s.hunters.find((h) => h.district === s.d && !h.op && !h.road) ?? s.hunters.find((h) => !h.op); window.__him = him.id;
      s.hunters.forEach((h) => { if (h !== him && h.district === s.d) h.pos = { x: 2, y: 2 }; });
      Object.assign(r, { current: null, idle: null, queue: [], path: [], pos: { ...pick.me }, z: kind === 'roof' ? 1 : 0, sleep: null, needs: { hunger: 90, thirst: 90, energy: 90 } });
      s.heat = 0; g.zoom = 0; g.setSpeed(1); window.__pick = pick; return pick;
    }, [hour, +nth, kind]);
    if (!at) throw new Error('no such corner');
    // Held where he is, looking away.
    for (let i = 0; i < 26; i++) { await G(() => { const s = window.__game.s, h = s.hunters.find((x) => x.id === window.__him); s.ping.next = 1e9; s.ping.last = null; Object.assign(h, { pos: { ...window.__pick.h }, path: [], mode: 'patrol', suspicion: 0, district: s.d, road: undefined, climb: undefined, z: 0, blindUntil: 1e9 }); }); await wait(100); }
    await p.screenshot({ path: `${out}/${tag}-${hour}.png` }); console.log(tag, hour, JSON.stringify(at), await G(() => { const s = window.__game.s, h = s.hunters.find((x) => x.id === window.__him), r = s.runner; return JSON.stringify({ d: s.d, hd: h.district, h: h.pos, mode: h.mode, me: r.pos, in: h.in, z: h.z }); }));
  }
  await b.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
