// Every kind of room as you play it (indoor audit): you stand inside at the middle of its opening hours, the camera settles, one picture each,
// pasted into one sheet. The clock is stepped by hand, so slow software GL still shows settled frames.
// node rooms.cjs <webDir> <outDir> [kinds|all] [de|en] [w] [h] [views]     views: every room of the city, not one per kind
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, only = 'all', lang = 'en', W = 360, H = 740, every] = process.argv.slice(2);
const PLACES = { shop: 13, cornerShop: 13, kiosk: 13, coffeeKiosk: 13, ticketHall: 13, arcade: 18, boutique: 13, cafe: 13, cafeIn: 13, bakery: 9, lobbyBar: 20, foodHall: 14, club: 23, library: 13, lectureHall: 13, courthouse: 13, laundromat: 13, shelter: 13, soupKitchen: 13 };
/** The game on `dir`, started, its clock in our hands, hunters and pings out of the way. */
async function open(b, url, { lang = 'en', w = 360, h = 740, dpr = 1 } = {}) {
  const ctx = await b.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: dpr, hasTouch: true, isMobile: true, locale: lang });
  await ctx.addInitScript((lang) => {
    try { localStorage.setItem('survive.settings', JSON.stringify({ controls: 'thumbs', lang })); } catch { /* private mode */ }
    const now = performance.now.bind(performance), date = Date.now, raf = window.requestAnimationFrame.bind(window); let held = null, q = [], d0 = 0;
    performance.now = () => held ?? now(); Date.now = () => (held === null ? date() : d0 + held); window.requestAnimationFrame = (f) => (held === null ? raf((t) => (held === null ? f(t) : q.push(f))) : q.push(f));
    window.__hold = () => { held = now(); d0 = date() - held; };
    window.__step = (ms, n) => { for (let i = 0; i < n; i++) { held += ms; const l = q; q = []; for (const f of l) f(held); } };
  }, lang);
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => { if (/THREE|shader/i.test(m.text()) && m.type() === 'error') console.log(m.text().slice(0, 600)); });
  const wait = (ms) => p.waitForTimeout(ms), G = (f, a) => p.evaluate(f, a);
  await p.goto(url); await p.waitForFunction(() => window.__game, null, { timeout: 60000 }); await wait(1000);
  await G(() => window.__game.introDone()); await wait(500); await G(() => window.__game.skipLineup()); await wait(500); await G(() => window.__game.breakoutSkip());
  for (let i = 0; i < 60 && !(await G(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; })); i++) await wait(300);
  return { p, G, wait };
}
/** Puts you in the room at cell `c` of district `d` at `hour`, and lets the camera settle. `at`: where, in cells of the room. */
const enter = (G, r) => G(([r]) => {
  const g = window.__game, s = g.s, me = s.runner;
  s.d = r.d; s.t = Math.floor(s.t / 1440) * 1440 + r.hour * 60;
  g.closeControls(); g.skipTips(); g.tip = null; s.ping.next = 1e9; s.leads = []; s.wanted = 0; g.cues.dayPending = 0; s.flow = null; s.warn = null; s.jam = null;
  s.hunters.forEach((h) => { h.pos = { x: 2, y: 2 }; h.path = []; h.mode = 'patrol'; h.blindUntil = 1e9; h.district = (r.d + 1) % 12; });
  if (s.rpg) s.rpg.picks = 0; Object.assign(me, { current: null, idle: null, queue: [], path: [], hiding: false, needs: { hunger: 90, thirst: 90, energy: 90 }, pos: { x: r.x * 8 + (r.u ?? 5), y: r.y * 8 + (r.v ?? 4) } });
  g.setSpeed(1);
}, [r]);
/** The twelve districts, four to a city: together they hold every room there is. */
const CITIES = [['oldtown', 'downtown', 'harbor', 'riverside'], ['market', 'campus', 'station', 'yards'], ['suburbs', 'strip', 'civic', 'underpass']];
/** Loads city `i`, and keeps the day and district cards off the pictures. */
const load = (G, i) => G(([keys]) => {
  const g = window.__game; g.loadRun(7, { ...g.setup, layout: undefined, mirror: false, keys, start: 0, nemesisAt: 0, startAt: 540 }); g.screen = 'none'; g.started = true;
  for (const k of ['dayPending', 'dayCard', 'loccard']) Object.defineProperty(g.cues, k, { get: () => null, set() {}, configurable: true });
}, [CITIES[i]]);
const roomsOf = (G) => G(() => { const all = []; window.__city.forEach((D, d) => { for (const ch of 'iclyz') for (const c of D.grid.cells(ch)) all.push({ d, x: c.x, y: c.y, kind: D.places?.get(c.y * D.grid.CW + c.x) ?? { i: 'shop', c: 'cafeIn', l: 'laundromat', y: 'library', z: 'shelter' }[ch] }); }); return all; });
const launch = () => chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
module.exports = { open, enter, load, CITIES, roomsOf, launch, PLACES };

if (require.main === module) (async () => {
  const srv = await serve(dir), b = await launch(), seen = new Set(), shots = []; let total = 0;
  // Three pages at once, a city each. Which page shows a kind is settled first, so each kind is shot once.
  const pages = await Promise.all(CITIES.map(async (_, i) => { const o = await open(b, srv.url, { lang, w: W, h: H }); await load(o.G, i); return { ...o, all: await roomsOf(o.G), list: [] }; }));
  pages.forEach((o, i) => { for (const r of o.all) { total++; if (only !== 'all' && !only.split(',').includes(r.kind)) continue; if (!every && seen.has(r.kind)) continue; seen.add(r.kind); o.list.push({ ...r, hour: PLACES[r.kind], name: `${r.kind} ${CITIES[i][r.d]} ${r.x},${r.y}` }); } });
  await Promise.all(pages.map(async ({ p, G, wait, list }) => {
    await G(() => window.__hold()); await wait(400); if (list[0]) { await enter(G, list[0]); await G(() => window.__step(100, 30)); }
    for (const r of list) {
      await enter(G, r); await G(() => window.__step(100, 24)); await wait(30); await G(() => window.__step(33, 2));
      shots.push([r.name, (await p.screenshot({ type: 'jpeg', quality: 88 })).toString('base64')]);
    }
  }));
  shots.sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const s = await (await b.newContext()).newPage(), cols = every ? 8 : 6, w = every ? 180 : 300; await s.setViewportSize({ width: cols * w, height: 800 });
  await s.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(${cols},${w}px);font:13px sans-serif">${shots.map(([n, q]) => `<div>${n}<br><img width=${w} src="data:image/jpeg;base64,${q}"></div>`).join('')}`);
  await s.screenshot({ path: `${out}/rooms${every ? '-all' : ''}-${lang}.jpg`, type: 'jpeg', quality: 85, fullPage: true });
  console.log(`${shots.length} of ${total} rooms, ${seen.size} kinds`); await b.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
