// Room guests get the Chat mark on a tap, say why not and carry on (docs/decisions.md): one picture per kind of room, pasted into a sheet.
// node guests.cjs <webDir> <outDir> [de|en] [w] [h]
const fs = require('fs');
const serve = require('./serve.cjs');
const { open, enter, load, CITIES, roomsOf, launch, PLACES } = require('./rooms.cjs');
const [dir, out, lang = 'en', W = 360, H = 740] = process.argv.slice(2);
const KINDS = ['club', 'lectureHall', 'cafeIn', 'library', 'arcade', 'shop', 'laundromat', 'ticketHall', 'courthouse'];
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const srv = await serve(dir), b = await launch(), seen = new Set(), shots = [];
  const pages = await Promise.all(CITIES.map(async (_, i) => { const o = await open(b, srv.url, { lang, w: W, h: H }); await load(o.G, i); return { ...o, list: (await roomsOf(o.G)).filter((r) => KINDS.includes(r.kind) && !seen.has(r.kind) && seen.add(r.kind)) }; }));
  await Promise.all(pages.map(async ({ p, G, wait, list }) => {
    await G(() => window.__hold()); await wait(300);
    for (const r of list) {
      await enter(G, { ...r, hour: PLACES[r.kind] }); await G(() => window.__step(100, 24));
      // Tap up and down the bodies until somebody answers.
      const said = await G(() => {
        const g = window.__game, s = g.s, k = g.view.tw / 64; s.toasts.length = 0; g.skipTips(); g.closeControls();
        for (let id = 0; id < 400; id++) { const at = g.markAt({ on: { kind: 'guest', id }, step: { id: 'hail' }, hover: true }); if (!at) continue; for (let y = 4; y <= 30; y += 5) { g.lastTapAt = -1e9; g.tap(at.x, at.y + y * k); const x = s.toasts.at(-1); if (x?.who?.kind === 'guest') return x.say; } }
        return null;
      });
      await G(() => window.__step(100, 5)); await wait(30);
      console.log(r.kind, JSON.stringify(said));
      shots.push([`${r.kind}: ${said}`, (await p.screenshot({ type: 'jpeg', quality: 88 })).toString('base64')]);
    }
  }));
  shots.sort((a, c) => (a[0] < c[0] ? -1 : 1));
  const s = await (await b.newContext()).newPage(); await s.setViewportSize({ width: 5 * 360, height: 800 });
  await s.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(5,360px);font:13px sans-serif">${shots.map(([n, q]) => `<div>${n}<br><img width=360 src="data:image/jpeg;base64,${q}"></div>`).join('')}`);
  await s.screenshot({ path: `${out}/guests-${lang}.jpg`, type: 'jpeg', quality: 85, fullPage: true });
  await b.close(); process.exit(shots.every(([n]) => !n.endsWith('null')) && seen.size === KINDS.length ? 0 : 1);
})();
