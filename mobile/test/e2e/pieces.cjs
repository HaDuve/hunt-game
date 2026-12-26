// The outline and the pill's tail for every piece of furniture (indoor audit): you stand inside, tap each piece, and the
// tail must point within 20 px of its middle while the pill itself stays still.
// node pieces.cjs <webDir> <out.jpg> [kinds|all] [de|en] [w] [h]     prints the misses; the sheet shows every piece picked
const serve = require('./serve.cjs');
const { open, enter, load, CITIES, roomsOf, launch, PLACES } = require('./rooms.cjs');
const [dir, out, only = 'all', lang = 'en', W = 360, H = 740] = process.argv.slice(2);
(async () => {
  const srv = await serve(dir), b = await launch(), shots = [], rows = [], seen = new Set();
  const pages = await Promise.all(CITIES.map(async (_, i) => { const o = await open(b, srv.url, { lang, w: W, h: H }); await load(o.G, i); return { ...o, all: await roomsOf(o.G), list: [] }; }));
  for (const o of pages) for (const r of o.all) if ((only === 'all' || only.split(',').includes(r.kind)) && !seen.has(r.kind)) { seen.add(r.kind); o.list.push({ ...r, hour: PLACES[r.kind] ?? 12 }); }
  await Promise.all(pages.map(async ({ p, G, wait, list }) => {
    await G(() => window.__hold()); await wait(400);
    for (const r of list) {
      await enter(G, r); await G(() => { const n = window.__game.s.runner.needs; n.hunger = n.thirst = n.energy = 40; window.__step(100, 24); }); await wait(30);
      const n = await G(() => window.__game.objectsHere().filter((o) => o.piece).length);
      for (let i = 0; i < n; i++) {
        // Shown as the mouse shows it, so nobody walks and every piece gets its turn.
        const got = await G(async (i) => {
          const g = window.__game, o = g.objectsHere().filter((q) => q.piece)[i], ref = { spot: o.spot, p: o.p, piece: o.piece }, x = { kind: 'spot', spot: o.spot, p: o.p, ref };
          window.__was ??= g.shown.bind(g); g.shown = () => { const m = g.markOn(x); return m ? { ...m, on: x } : null; };
          window.__step(33, 3); await new Promise((f) => setTimeout(f, 60)); window.__step(33, 2); await new Promise((f) => setTimeout(f, 60)); window.__step(33, 2);
          const m = g.shown(), at = m && g.markAt(m), pill = g.view.pill, q = g.shapeOf(ref)?.flat() ?? [];
          return { piece: o.piece, x: at?.x, tail: at?.tail, pill: pill && { x: pill.x, w: pill.w }, pts: q.length, shape: g.shapeOf(ref) ?? [] };
        }, i);
        // The outline a mouse would light up, drawn on the picture.
        await G((shape) => {
          document.getElementById('edge')?.remove(); const v = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); v.id = 'edge'; v.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:99';
          for (const l of shape) { const q = document.createElementNS(v.namespaceURI, 'polygon'); q.setAttribute('points', l.map((p) => `${p.x},${p.y}`).join(' ')); q.setAttribute('style', 'fill:none;stroke:#fff;stroke-width:1.5'); v.append(q); }
          document.body.append(v);
        }, got.shape);
        const { pill, tail } = got, e = pill && Math.max(0, pill.x + 14 - tail, tail - (pill.x + pill.w - 14));
        rows.push([r.kind, got.piece, got.pts, pill ? Math.round(pill.x + pill.w / 2) : 'no pill', pill ? Math.round(e) : '-']);
        shots.push([`${r.kind} ${got.piece}`, (await p.screenshot({ type: 'jpeg', quality: 85, clip: { x: 0, y: 150, width: +W, height: 420 } })).toString('base64')]);
      }
      await G(() => { const g = window.__game; g.shown = window.__was; });
    }
  }));
  rows.sort((a, c) => (a[0] < c[0] ? -1 : 1)); shots.sort((a, c) => (a[0] < c[0] ? -1 : 1));
  for (const r of rows) if (r[4] === '-' || r[4] > 20) console.log('MISS', ...r);
  console.log(`${seen.size} kinds, ${rows.length} pieces`);
  const s = await (await b.newContext()).newPage(); await s.setViewportSize({ width: 1600, height: 800 });
  await s.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(8,200px);font:12px sans-serif">${shots.map(([n, q]) => `<div>${n}<br><img width=198 src="data:image/jpeg;base64,${q}"></div>`).join('')}`);
  await s.screenshot({ path: out, type: 'jpeg', quality: 85, fullPage: true });
  await b.close(); srv.close?.(); process.exit(0);
})();
