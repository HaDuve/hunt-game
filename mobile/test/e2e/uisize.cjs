// Interface size (UI sizing pass): every screen at every size, and a check that nothing runs off the screen.
// node uisize.cjs <webDir> <outDir> [w] [h] [sizes=0.9,1,1.3,3.9] [controls=tap]   (sizes: scales; the old names still parse)
// Saves <outDir>/<size>-<nn>-<screen>.png and prints, per shot, any element that pokes past the viewport edge.
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, W = 390, H = 844, sizes = '0.9,1,1.3,3.9', controls = 'tap'] = process.argv.slice(2);
(async () => {
  const srv = await serve(dir);
  const b = await chromium.launch();
  const report = [];
  for (const size of sizes.split(',')) {
    const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: 1, hasTouch: true, isMobile: +W < 600 });
    await ctx.addInitScript(([ui, controls]) => { try { localStorage.setItem('survive.settings', JSON.stringify({ controls, ui })); localStorage.setItem('stc_gfx', '2d'); } catch {} }, [isNaN(+size) ? size : +size, controls]);
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    const G = (f, a) => p.evaluate(f, a);
    const wait = (ms) => p.waitForTimeout(ms);
    // Anything visible whose box leaves the viewport (the world canvas and full-bleed art are allowed to).
    const overflow = () => G(() => {
      const bad = [];
      for (const el of document.querySelectorAll('body *')) {
        if (el.tagName === 'CANVAS' || el.closest('svg') && el.tagName !== 'svg') continue;
        const cs = getComputedStyle(el); if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
        const t = (el.childElementCount === 0 ? el.textContent : '').trim();
        if (!t && el.getAttribute('role') !== 'button') continue;
        const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
        if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) {
          // inside a scroller: fine, it scrolls. The case file's CCTV figure stands partly off the edge on phones by design.
          let sc = el.parentElement, scrolls = false;
          while (sc) { const o = getComputedStyle(sc); if (/(auto|scroll)/.test(o.overflowY + o.overflowX)) { scrolls = true; break; } sc = sc.parentElement; }
          if (!scrolls && !/TARGET LOCKED/.test(t)) bad.push(`${(t || el.getAttribute('aria-label') || el.tagName).slice(0, 30)} @${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}`);
        }
        // text cut by its own box (not an intentional one-line ellipsis)
        if (t && el.scrollHeight > el.clientHeight + 2 && cs.overflow === 'hidden' && !/ellipsis/.test(cs.textOverflow) && +cs.webkitLineClamp !== +cs.webkitLineClamp) bad.push(`clipped: ${t.slice(0, 30)}`);
      }
      return bad;
    });
    let n = 0;
    const shot = async (name) => { n++; const f = `${out}/${size}-${String(n).padStart(2, '0')}-${name}.png`; await p.screenshot({ path: f }); const o = await overflow(); report.push({ size, name, overflow: o }); console.log(size, name, o.length ? `OVERFLOW ${JSON.stringify(o.slice(0, 6))}` : 'ok'); };
    await p.goto(srv.url);
    await p.waitForFunction(() => window.__game, null, { timeout: 30000 });
    await wait(1800); await shot('title');
    await G(() => window.__game.openSettings()); await wait(700); await shot('settings');
    await G(() => window.__game.closeSettings()); await wait(300);
    await G(() => { const g = window.__game; g.enter(); g.introDone(); }); await wait(2600); await shot('threat');
    await G(() => window.__game.deploy()); await wait(4200);
    await G(() => { const g = window.__game; if (g.screen === 'deploy') g.skipLineup(); }); await wait(600);
    await G(() => { const g = window.__game; if (g.breakout || g.screen === 'breakout') g.breakoutSkip(); }); await wait(2500);
    await G(() => window.__game.skipTips()); await wait(1500); await shot('run');
    await G(() => { const g = window.__game; g.npcMenu(g.s.npcs.find((x) => x.district === g.s.d)?.id ?? 0); g.emit(); }); await wait(700); await shot('menu');
    await G(() => { const g = window.__game; g.menu = null; g.toggleMap(); }); await wait(700); await shot('map');
    await G(() => { const g = window.__game; g.closeMap(); g.toggleLog(); }); await wait(700); await shot('log');
    await G(() => { const g = window.__game; g.closeLog(); g.openJokers(); }); await wait(700); await shot('jokers');
    await G(() => { const g = window.__game; g.closeJokers(); g.s.result = { kind: 'caught', by: g.s.hunters.find((h) => h.district === g.s.d)?.id ?? 0 }; });
    await wait(5500); await shot('casefile');
    await G(() => window.__game.toSpoils()); await wait(1500); await shot('spoils');
    if (errs.length) console.log('errors', JSON.stringify(errs.slice(0, 5)));
    await ctx.close();
  }
  require('fs').writeFileSync(`${out}/report.json`, JSON.stringify(report, null, 1));
  await b.close(); srv.close();
})();
