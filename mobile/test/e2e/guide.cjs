// The how-to-play guide: the title with its key, the guide as it opens, a rule opened, the end of the list, and Esc out of it.
// node guide.cjs <webDir> <outDir> [scale=1] [size, e.g. 360x640]
const { chromium } = require('playwright');
const fs = require('fs');
const serve = require('./serve.cjs');
const [dir, out, scale = 1, only = ''] = process.argv.slice(2);
const SIZES = [[390, 844, 'de'], [360, 640, 'de'], [390, 844, 'en', 2], [844, 390, 'de'], [820, 1180, 'en'], [1280, 800, 'de']].filter(([w, h]) => `${w}x${h}`.includes(only));
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const srv = await serve(dir), errs = [];
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  await Promise.all(SIZES.map(async ([W, H, lang, ui = 1]) => {
    const touch = W < 1000, ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: +scale, hasTouch: touch, isMobile: touch });
    await ctx.addInitScript(([lang, ui]) => {
      // The city behind is drawn in software here: a few frames a second are plenty for stills.
      window.requestAnimationFrame = (f) => setTimeout(() => f(performance.now()), 200); window.cancelAnimationFrame = clearTimeout;
      localStorage.setItem('survive.settings', JSON.stringify({ controls: 'tap', lang, ui })); localStorage.setItem('survive.intro', '1');
    }, [lang, ui]);
    await ctx.route((x) => x.protocol.startsWith('http') && x.hostname !== 'localhost', (r) => r.abort());
    const p = await ctx.newPage(), name = `${W}x${H}${ui > 1 ? `-ui${ui}` : ''}-${lang}`;
    p.setDefaultTimeout(60000);
    p.on('pageerror', (e) => errs.push(`${name}: ${e.message}`));
    await p.goto(srv.url); await p.waitForFunction(() => window.__game); await p.waitForTimeout(1500);
    const shot = async (n) => { await p.waitForTimeout(1200); await p.screenshot({ path: `${out}/${name}-${n}.png` }); };
    /** Scrolls the sheet's own list, not the page under it. */
    const top = (x) => x.evaluate((e) => { let s = e.parentElement; while (s && getComputedStyle(s).overflowY !== 'auto') s = s.parentElement; s.scrollTop += e.getBoundingClientRect().top - s.getBoundingClientRect().top - 8; });
    const say = lang === 'de' ? { key: 'Spielanleitung', rule: /^Nicht auffallen/, last: /^Das große Ziel/ } : { key: 'How to play', rule: /^Blend in/, last: /^The big goal/ };
    await p.evaluate(() => window.__game.away()); // the city stands still from here: the CPU is for the shots
    await shot('1-title');
    await p.getByRole('button', { name: say.key, exact: true }).click(); await shot('2-guide');
    const check = async (what) => { const wide = await p.evaluate(() => [...document.querySelectorAll('*')].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX === 'auto').length); if (wide) errs.push(`${name}: ${what} scrolls sideways`); };
    await check('guide');
    const rule = p.getByRole('button', { name: say.rule }); await rule.click(); await top(rule); await shot('3-rule'); await check('rule');
    const last = p.getByRole('button', { name: say.last }); await last.click(); await p.waitForTimeout(300); await top(last); await shot('4-end');
    await p.evaluate(() => window.__game.awake()); await p.keyboard.press('Escape');
    await p.waitForFunction(() => !window.__game.guideOpen && window.__game.screen === 'title', null, { timeout: 15000 }).catch(() => errs.push(`${name}: Esc did not go back to the title`));
    await ctx.close();
  }));
  await b.close(); srv.close();
  console.log(errs.length ? errs.join('\n') : 'no errors'); process.exit(errs.length ? 1 : 0);
})();
