// The HUD in a real run, posed: calm, crisis, paused, a pill, an acting tip, three hacks with a sprint. Saves a shot of each,
// lists HUD text that is cut with "…" and parts that overlap.
// Scene `names` puts every district's name up with three stars lit; `signs` taps the console, `walk` walks past a dumpster, `learned` knows every swipe,
// `needs` and `low` show the need rings above and below the point where the tube opens.
// `implants`, `implantsmany` and `implantslow` show six, thirteen, and six beside three low needs; the first taps them too.
// node hud.cjs <webDir> <outDir> [scenes=calm,crisis,paused,pill,tip,hacks,crime,names,signs,walk,learned,needs,low] [w=390] [h=844] [controls=tap|thumbs|mouse] [lang=en|de] [ui=] [dpr=2]
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const serve = require('./serve.cjs');
const [dir, out, scenes = 'calm,crisis,paused,pill,tip,hacks', W = 390, H = 844, controls = 'tap', lang = 'en', ui = '', dpr = 2] = process.argv.slice(2);
/** In the page: words cut with "…", words that run into each other, and on a full HD window anything under 16 px. */
const check = () => {
  const bad = [], seen = [];
  for (const e of document.querySelectorAll('div')) {
    if (![...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) || !e.checkVisibility({ opacityProperty: true })) continue;
    if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).textOverflow === 'ellipsis') bad.push(`cut: ${e.textContent}`);
    if (innerWidth >= 1920 && innerHeight >= 1080 && parseFloat(getComputedStyle(e).fontSize) < 16) bad.push(`small: ${e.textContent} ${getComputedStyle(e).fontSize}`);
    const r = document.createRange(); r.selectNodeContents(e); const b = r.getBoundingClientRect();
    if (!b.width || b.top > 130) continue;
    for (const o of seen) if (!o.e.contains(e) && Math.min(o.b.right, b.right) - Math.max(o.b.left, b.left) > 1 && Math.min(o.b.bottom, b.bottom) - Math.max(o.b.top, b.top) > 4) bad.push(`overlap: ${o.e.textContent} / ${e.textContent}`);
    seen.push({ e, b });
  }
  return bad;
};
(async () => {
  const phone = controls !== 'mouse', srv = await serve(dir);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: +dpr, hasTouch: phone, isMobile: phone });
  await ctx.addInitScript(([c, l, ui]) => { try { localStorage.setItem('survive.settings', JSON.stringify({ controls: c === 'mouse' ? 'tap' : c, lang: l, ...(c === 'mouse' ? { mode: 'mouse' } : {}), ...(ui ? { ui: +ui } : {}) })); } catch { /* private mode */ } }, [controls, lang, ui]);
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message));
  const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms);
  await p.goto(srv.url); await p.waitForFunction(() => window.__game, null, { timeout: 30000 }); await wait(1000);
  await G(() => window.__game.introDone()); await wait(400); await G(() => window.__game.skipLineup()); await wait(400); await G(() => window.__game.breakoutSkip());
  for (let i = 0; i < 40 && !(await G(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; })); i++) await wait(300);
  await G(() => { const g = window.__game; g.skipTips(); g.closeControls(); }); await wait(2500);
  for (const scene of scenes.split(',')) {
    await G((scene) => {
      const g = window.__game, s = g.s, r = s.runner, gr = window.__city[s.d].grid;
      clearInterval(window.__walk);
      g.tip = null; g.tipsOff = true; g.speed = 1; g.cues.dayCard = null; g.cues.dayPending = null; g.lvl = null; if (s.rpg) { s.rpg.picks = 0; s.rpg.skills = {}; }
      s.hunters = []; s.leads = []; s.knownLook = null; s.wanted = 0; s.ping.last = null; s.ping.warned = false; s.ping.next = s.t + 503; s.buffs = {};
      Object.assign(s, { flow: null, talk: null, travel: null });
      Object.assign(r, { look: 'worker', oocUntil: 0, current: null, idle: null, sleep: null, hiding: false, queue: [], path: [], needs: { hunger: 90, thirst: 90, energy: 90 }, emptySince: { hunger: null, thirst: null, energy: null } });
      const spot = () => { const c = gr.cells('b')[0]; r.pos = gr.nearestWalkable({ x: c.x * 8 + 12, y: c.y * 8 + 12 }); r.needs.hunger = 40; };
      if (scene === 'crisis') { r.needs.thirst = 0; r.needs.hunger = 0; r.needs.energy = 30; r.emptySince.thirst = s.t - 100; r.emptySince.hunger = s.t - 30; s.wanted = 2; s.knownLook = 'worker'; s.ping.last = { t: s.t, d: s.d, at: { ...r.pos } }; }
      if (scene === 'needs') r.needs = { thirst: 96, hunger: 75, energy: 57 };
      if (scene === 'low') r.needs = { thirst: 50, hunger: 25, energy: 8 };
      if (/^implants/.test(scene)) { const all = { lungs: 0.03, charm: 0.16, luck: 2, afterimage: 1, camo: 1, nullsig: 1 }; s.rpg.level = 7; s.rpg.skills = scene === 'implantsmany' ? { ...all, face: 0.3, cool: 0.3, heat: 0.2, scav: 0.4, cortex: 1, grip: 0.12, kingpin: 1 } : all; }
      if (scene === 'implantslow') { r.needs = { thirst: 50, hunger: 25, energy: 8 }; s.wanted = 2; }
      if (scene === 'paused') g.setSpeed(0);
      if (scene === 'pill') spot();
      if (scene === 'walk') { spot(); r.needs.hunger = 90; window.__walk = setInterval(() => { if (r.queue.length) return; const c = gr.cells('b')[0], y = c.y * 8 + 12; window.__side = !window.__side; r.queue.push({ kind: 'walk', to: gr.nearestWalkable({ x: c.x * 8 + (window.__side ? 24 : 4), y }) }); }, 30); }
      if (scene === 'crime') { const c = gr.cells('i')[0] ?? gr.cells('l')[0]; s.t = Math.floor(s.t / 1440) * 1440 + 3 * 60; s.ping.next = s.t + 503; s.npcs.forEach((n) => { n.pos = { x: 2, y: 2 }; n.path = []; }); r.pos = gr.nearestWalkable({ x: c.x * 8 + 4, y: c.y * 8 + 14 }); }
      if (scene === 'tip') { g.tipsOff = false; g.tip = { key: 'part', at: () => r.pos }; }
      if (scene === 'hacks') { for (const k of ['jacket', 'regen', 'reveal']) s.buffs[k] = s.t + 170; r.breath = 0.4; r.winded = false; }
      if (scene === 'learned') g.profile.swipes = { sprint: 2, hacks: 2, map: 2, back: 2 };
      if (scene === 'names') s.wanted = 3;
      if (g.logOpen) g.closeLog();
      g.emit();
    }, scene);
    // Software rendering is slow: the camera needs a while to settle after the jump.
    await wait(+H < 500 ? 5000 : 2000);
    await p.screenshot({ path: `${out}/${scene}-${W}-${controls}-${lang}${ui ? `-${ui}` : ''}.png` });
    if (scene === 'names') {
      const src = (f) => fs.readFileSync(path.join(__dirname, '../../../src/survival', f), 'utf8'), de = src('i18n.de.ts');
      const names = [...src('city.ts').split('const KINDS')[1].split('\n]')[0].matchAll(/\bname: (['"])(.*?)\1/g)].map((m) => m[2]).map((n) => (lang === 'de' && de.match(new RegExp(`"${n}": "([^"]+)"`))?.[1]) || n);
      console.log('  ', names.length, 'names');
      for (const [i, n] of names.entries()) {
        await G((n) => { const g = window.__game; Object.defineProperty(window.__city[g.s.d], 'name', { get: () => n, configurable: true }); g.emit(); }, n); await wait(120);
        const bad = await G(check); if (bad.length) console.log('  ', n, JSON.stringify(bad));
        await p.screenshot({ path: `${out}/name${i}-${W}-${lang}.png`, clip: { x: 0, y: 0, width: +W, height: 120 } });
      }
      continue;
    }
    if (scene === 'implants') { const c = await p.locator('[aria-label*="one of a kind"], [aria-label*="einzigartig"]').last().boundingBox(); await p.mouse.click(c.x + c.width / 2, c.y + c.height / 2); await wait(700); await p.screenshot({ path: `${out}/implants-sheet-${W}-${controls}-${lang}.png` }); await G(() => window.__game.closeLog()); await wait(300); }
    if (scene === 'signs') { await p.mouse.click(+W < 900 ? +W / 2 : 150, 14); await wait(700); await p.screenshot({ path: `${out}/signs-${W}-${controls}-${lang}.png` }); }
    const bad = await G(check);
    console.log(scene, bad.length ? JSON.stringify(bad) : 'ok');
  }
  await b.close(); srv.close();
})();
