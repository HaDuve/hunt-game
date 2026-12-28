// What hunters see (decisions 319, 320): the street with the setting off and on: the three zones of their cone in a disguise, right after
// digging through a bin, in hacker gear and at night, and the switch in Settings.
// node watch.cjs <webDir> <outDir> [w=390] [h=844] [lang=en|de] [dpr=2] [look=classic]
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, W = 390, H = 844, lang = 'en', dpr = 2, look = ''] = process.argv.slice(2);
(async () => {
  const phone = +W < 900, srv = await serve(dir), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: +dpr, hasTouch: phone, isMobile: phone });
  await ctx.addInitScript(([l, phone]) => { try { localStorage.setItem('survive.settings', JSON.stringify({ controls: 'tap', lang: l, ...(phone ? {} : { mode: 'mouse' }) })); } catch { /* private mode */ } }, [lang, phone]);
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message));
  const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms);
  await p.goto(srv.url + (look ? `/?look=${look}` : '')); await p.waitForFunction(() => window.__game, null, { timeout: 30000 }); await wait(1000);
  await G(() => window.__game.introDone()); await wait(400); await G(() => window.__game.skipLineup()); await wait(400); await G(() => window.__game.breakoutSkip());
  for (let i = 0; i < 40 && !(await G(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; })); i++) await wait(300);
  await G(() => { const g = window.__game; g.skipTips(); g.closeControls(); });
  const set = (hour, outfit, odd = '') => G(([hour, outfit, odd, away]) => {
    const g = window.__game, s = g.s, r = s.runner, gr = window.__city[s.d].grid;
    Object.assign(g, { tip: null, tipsOff: true, lvl: null, gpsPin: null }); g.cues.dayCard = null; g.cues.dayPending = null;
    s.walkers = []; s.leads = []; s.wanted = 0; s.draft = null; s.ping.next = 1e9; s.t = 1440 + hour * 60;
    if (s.rpg) Object.assign(s.rpg, { picks: 0, contractDay: 9, contracts: [] });
    Object.assign(r, { look: outfit, path: [], queue: [], current: null, idle: null, sleep: null, hiding: false, needs: { hunger: 90, thirst: 90, energy: 90 } });
    // You on a crossing in the middle of town, one hunter up the road and one round the corner.
    const mid = { x: 92, y: 124 }, open = gr.FLOOR.filter((q) => gr.cellAt(q) === '.'), far = (a, c) => Math.hypot(a.x - c.x, a.y - c.y);
    r.pos = { ...open.sort((a, c) => far(a, mid) - far(c, mid))[0] };
    const near = (d, seen) => open.filter((q) => gr.lineOfSight(q, r.pos) === seen).sort((a, c) => Math.abs(far(a, r.pos) - d) - Math.abs(far(c, r.pos) - d))[0];
    const at = [near(away, true), near(26, false)];
    s.hunters.forEach((h, i) => { if (at[i]) Object.assign(h, { district: s.d, pos: { ...at[i] }, path: [], mode: 'patrol', suspicion: 0, blindUntil: 0, openUntil: undefined, climb: undefined, sweepAmp: 0, heading: Math.atan2(r.pos.y - at[i].y, r.pos.x - at[i].x) + 0.5 }); else h.district = (s.d + 1) % 4; });
    Object.assign(r, { oocUntil: odd ? s.t + 30 : 0, oocWhat: odd });
    g.setSpeed(0);
  }, [hour, outfit, odd, phone ? 9 : 24]);
  const shot = async (n) => { await p.screenshot({ path: `${out}/${n}-${W}${look && '-' + look}.png` }); console.log(n); };
  await set(13, 'worker'); await wait(3500); await shot('1-off');
  await G(() => window.__game.toggleWatch()); await wait(800); await shot('2-disguised');
  await set(13, 'worker', 'digging through a bin'); await wait(1200); await shot('3-bin');
  await set(13, 'hacker'); await wait(2500); await shot('4-hacker');
  await set(23, 'worker'); await wait(3500); await shot('5-night');
  await G(() => window.__game.openSettings()); await wait(900);
  const sw = p.getByRole('switch', { name: lang === 'de' ? 'Zeigen, was Jäger sehen' : 'Show what hunters see' });
  await sw.scrollIntoViewIfNeeded(); await wait(300); await shot('6-settings');
  await sw.click(); await wait(200); console.log('off after a press:', await G(() => !window.__game.watchShown));
  await b.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
