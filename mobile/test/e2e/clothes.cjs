// The ways to new clothes (decision 331) as you play them: the clothes shop from the street and at its rack by day, its lock at night, a washing
// line by day (empty) and at night, and the card of your outfit, which says what people in it do.
// node clothes.cjs <webDir> <outDir> [de|en] [w] [h] [city 0..2] [quick]     quick: the shop only
const serve = require('./serve.cjs');
const { open, load, launch } = require('./rooms.cjs');
const [dir, out, lang = 'en', W = 390, H = 844, city = 0, quick] = process.argv.slice(2);
(async () => {
  const srv = await serve(dir), b = await launch(), { p, G, wait } = await open(b, srv.url, { lang, w: W, h: H, dpr: 2 });
  await load(G, +city);
  /** Stands you at tile `at` of district `d` at `hour`, dressed as `look`, with nobody after you. */
  const put = (d, at, hour, look) => G(([d, at, hour, look]) => {
    const g = window.__game, s = g.s, me = s.runner; s.d = d; s.npcs = s.people[d]; s.t = Math.floor(s.t / 1440) * 1440 + hour * 60;
    g.closeControls(); g.skipTips(); g.tip = null; s.ping.next = 1e9; s.leads = []; s.wanted = 0; s.flow = null; s.warn = null; s.jam = null; s.callWarn = null;
    s.hunters.forEach((h) => { h.pos = { x: 2, y: 2 }; h.path = []; h.mode = 'patrol'; h.blindUntil = 1e9; h.district = (d + 1) % 4; });
    if (s.rpg) s.rpg.picks = 0; Object.assign(me, { look, current: null, idle: null, queue: [], path: [], hiding: false, needs: { hunger: 90, thirst: 90, energy: 90 }, pos: { ...at } });
    g.setSpeed(1);
  }, [d, at, hour, look]);
  const shot = async (n) => { await G(() => window.__step(100, 24)); await wait(60); await G(() => window.__step(33, 2)); await p.screenshot({ path: `${out}/clothes-${lang}-${n}.jpg`, type: 'jpeg', quality: 90 }); };
  const at = await G(() => { for (const [d, D] of window.__city.entries()) for (const [i, k] of D.places) if (k === 'boutique') { const x = i % D.grid.CW, y = Math.floor(i / D.grid.CW), south = D.grid.rows[y + 1][x] === 'd'; return { d, x, y, south, lines: window.__lines?.(D) }; } return null; });
  const tile = (u, v) => (at.south ? { x: Math.round(at.x * 8 + v * 8), y: Math.round(at.y * 8 + u * 8) } : { x: Math.round(at.x * 8 + u * 8), y: Math.round(at.y * 8 + v * 8) });
  await G(() => window.__hold()); await wait(400);
  await put(at.d, tile(2.4, 0.5), 13, 'hacker'); await shot('1-shop-street'); await put(at.d, tile(1.37, 0.4), 13, 'hacker'); await shot('2-shop-rack'); console.log(JSON.stringify(await G(() => { const g = window.__game, m = g.shown(); return m && [m.step.id, m.step.word]; })));
  await put(at.d, tile(2.15, 0.5), 23, 'hacker'); await shot('3-shop-night');
  if (!quick) for (const [i, q] of at.lines.entries()) { await put(at.d, q.at, 23, 'hacker'); await shot(`4-line-night-${i}`); if (!i) { await put(at.d, q.at, 13, 'hacker'); await shot('5-line-day'); } }
  await put(at.d, tile(2.4, 0.5), 13, 'local'); await shot('6-before-card'); await p.locator('[aria-label*="."]').first().click({ timeout: 3000 }).catch((e) => console.log(e.message)); await shot('6-card');
  await b.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
