// In the middle of something in a room (indoor audit): a seat, the shelves, the window, the dance floor, the restroom, a call and an alarm (and a hunter 3 and 8 tiles from the glass), one picture each.
// node stays.cjs <webDir> <outFile.jpg> [de|en] [w] [h] [names]
const serve = require('./serve.cjs');
const { open, enter, load, CITIES, roomsOf, launch, PLACES } = require('./rooms.cjs');
const [dir, out, lang = 'en', W = 360, H = 740, only = ''] = process.argv.slice(2);
/** Each: the kind of room, what you do there (or what happens), and the hour if not the room's own. */
const CASES = [
  ['sit', 'cafeIn', { verb: 'sit', piece: 'stool' }], ['browse', 'shop', { verb: 'browse', piece: 'shelves' }], ['window', 'cafeIn', { verb: 'watch', piece: 'window', hunter: 3 }],
  ['window8', 'cafeIn', { verb: 'watch', piece: 'window', hunter: 8 }],
  ['across', 'cafeIn', { verb: 'watch', piece: 'window', hunter: 6, across: true }],
  ['bed', 'shelter', { bed: true }, 23],
  ['dance', 'club', { verb: 'crowd', piece: 'floor' }], ['restroom', 'cafeIn', { verb: 'restroom', piece: 'restroom' }], ['call', 'shop', { call: true }], ['alarm', 'shop', { alarm: true }, 2],
];
(async () => {
  const srv = await serve(dir), b = await launch(), shots = [], done = new Set();
  await Promise.all(CITIES.map(async (_, i) => {
    const { p, G, wait } = await open(b, srv.url, { lang, w: W, h: H }); await load(G, i); const all = await roomsOf(G); await G(() => window.__hold()); await wait(400);
    for (const [name, kind, what, hour] of CASES) {
      const r = all.find((x) => x.kind === kind); if (!r || done.has(name) || (only && !only.split(',').includes(name))) continue; done.add(name);
      await enter(G, { ...r, ...(name === 'browse' ? { u: 3, v: 5 } : {}), hour: hour ?? PLACES[kind] }); await G(() => window.__step(100, 20));
      const got = await G(([w]) => {
        const g = window.__game, s = g.s, me = s.runner;
        if (w.call) { const n = s.npcs.filter((q) => !q.path.length || q.staff).sort((a, b) => Math.hypot(a.pos.x - me.pos.x, a.pos.y - me.pos.y) - Math.hypot(b.pos.x - me.pos.x, b.pos.y - me.pos.y))[0]; s.callWarn = { npc: n.id, d: s.d, until: s.t + 20 }; n.idleUntil = s.t + 20; n.path = []; return n.id; }
        if (w.bed) { me.needs.energy = 20; me.sleep = { quality: 'couch' }; return 'bed'; }
        if (w.alarm) { s.trespass = { ...(s.trespass ?? {}), since: s.t - 25, sent: false, grace: false }; return s.trespass; }
        const x = g.pieces(me.pos).find((q) => q.ref?.piece === w.piece || (w.verb === 'restroom' && q.ref?.spot === 'restroom'));
        me.queue = [{ kind: 'spot', spot: w.spot, verb: w.verb, piece: w.piece, at: x ? { ...x.p } : { ...me.pos } }];
        return [!!x, g.pieces(me.pos).map((q) => q.ref?.piece)];
      }, [{ ...what, spot: kind === 'cafeIn' ? 'cafeIn' : 'shop' }]);
      for (let k = 0; k < 80 && what.verb && !(await G(() => window.__game.s.runner.idle)); k++) await G(() => window.__step(100, 1));
      await G(() => { const q = window.__game.s.rpg; if (q) q.picks = 0; window.__game.lvl = null; }); await G(() => window.__step(100, 3));
      if (what.hunter) {
        // Up the street from the door, on the near side of the road.
        await G(([n, r, far]) => {
          const s = window.__game.s, h = s.hunters[0], g = window.__city[s.d].grid, D = [[1, 0], [0, 1], [-1, 0], [0, -1]].find(([x, y]) => g.rows[r.y + y][r.x + x] === 'd');
          Object.assign(h, { district: s.d, mode: 'patrol', path: [], blindUntil: 1e9, pos: g.nearestWalkable({ x: (r.x + D[0]) * 8 + 4 + D[0] * (far ? 4 + n : 7) + (far ? 0 : D[1] * n), y: (r.y + D[1]) * 8 + 4 + D[1] * (far ? 4 + n : 7) + (far ? 0 : D[0] * n) }) });
        }, [what.hunter, r, !!what.across]); await G(() => window.__step(100, 8));
      }
      await G(() => { const g = window.__game; if (g.s.rpg) g.s.rpg.picks = 0; g.lvl = null; g.lvlQueue = []; });
      const st = await G(() => { const g = window.__game, m = g.look(); return { idle: g.s.runner.idle?.piece ?? g.s.runner.idle?.verb, warn: g.s.callWarn, cam: [g.view.cam, g.s.runner.pos, g.s.hunters[0].pos], mark: m && [m.step.id, m.step.word, m.progress, m.on?.kind, !!m.stay] }; });
      console.log(name, await G(() => window.__game.s.toasts.slice(-3).map((q) => q.text)), JSON.stringify(got).slice(0, 90), JSON.stringify(st)); for (let k = 0; k < 6; k++) { await wait(70); await G(() => window.__step(50, 1)); } await wait(60);
      shots.push([name, (await p.screenshot({ type: 'jpeg', quality: 88 })).toString('base64')]);
    }
  }));
  shots.sort((x, y) => CASES.findIndex((c) => c[0] === x[0]) - CASES.findIndex((c) => c[0] === y[0]));
  const s = await (await b.newContext()).newPage(); await s.setViewportSize({ width: 4 * W, height: 800 });
  await s.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(4,${W}px);font:13px sans-serif">${shots.map(([n, q]) => `<div>${n}<br><img width=${W} src="data:image/jpeg;base64,${q}"></div>`).join('')}`);
  await s.screenshot({ path: out, type: 'jpeg', quality: 88, fullPage: true }); await b.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
