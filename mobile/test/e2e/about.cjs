// "Made by Hannes": the title with his face in the corner, his screen as it opens and scrolled to its end, with the tip jar
// as it ships and with stand-in links; what a tip opens; and Esc back to the title. Without all three links: no jar.
// node about.cjs <webDir> <outDir> [scale=1] [size, e.g. 360x640]
const { chromium } = require('playwright');
const fs = require('fs');
const serve = require('./serve.cjs');
const [dir, out, scale = 1, only = ''] = process.argv.slice(2);
const SIZES = [[390, 844, 'de'], [360, 640, 'de'], [390, 844, 'en', 2], [844, 390, 'en'], [820, 1180, 'en'], [1280, 800, 'de']].filter(([w, h]) => `${w}x${h}`.includes(only));
const LINKS = ['small', 'medium', 'large'].map((x) => `https://pay.example/${x}`);
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const srv = await serve(dir), errs = [];
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  await Promise.all(SIZES.map(async ([W, H, lang, ui = 1]) => {
    const touch = W < 1000, ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: +scale, hasTouch: touch, isMobile: touch });
    await ctx.addInitScript(([lang, ui]) => {
      // The city behind is drawn in software here: a few frames a second are plenty for stills.
      window.requestAnimationFrame = (f) => setTimeout(() => f(performance.now()), 200); window.cancelAnimationFrame = clearTimeout;
      window.__opened = []; window.open = (u) => { window.__opened.push(u); return { opener: null }; };
      localStorage.setItem('survive.settings', JSON.stringify({ controls: 'tap', lang, ui })); localStorage.setItem('survive.intro', '1');
    }, [lang, ui]);
    await ctx.route((x) => x.protocol.startsWith('http') && x.hostname !== 'localhost', (r) => r.abort());
    const p = await ctx.newPage(), name = `${W}x${H}${ui > 1 ? `-ui${ui}` : ''}-${lang}`;
    p.setDefaultTimeout(30000);
    p.on('pageerror', (e) => errs.push(`${name}: ${e.message}`));
    await p.goto(srv.url); await p.waitForFunction(() => window.__game); await p.waitForTimeout(1500);
    const shot = async (n) => { await p.waitForTimeout(1200); await p.screenshot({ path: `${out}/${name}-${n}.png` }); };
    const key = p.getByRole('button', { name: lang === 'de' ? 'Von Hannes' : 'Made by Hannes', exact: true }), tips = p.getByRole('link', { name: '€' });
    await p.evaluate(() => window.__game.away()); // the city stands still from here: the CPU is for the shots
    await shot('1-title');
    // As it ships: the jar is there only when the links are.
    const real = await p.evaluate(() => window.__game.tipLinks.every(Boolean));
    await key.click(); await shot('2-as-shipped');
    if ((await tips.count()) !== (real ? 3 : 0)) errs.push(`${name}: ${await tips.count()} tip buttons`);
    await p.evaluate((l) => { window.__game.closeAbout(); window.__game.tipLinks = l; }, LINKS); await p.waitForTimeout(500); await key.click();
    await shot('3-about');
    const wide = await p.evaluate(() => [...document.querySelectorAll('*')].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX === 'auto').length);
    if (wide) errs.push(`${name}: scrolls sideways`);
    if ((await tips.count()) !== 3) errs.push(`${name}: ${await tips.count()} tip buttons with links`);
    for (let i = 0; i < 3; i++) await tips.nth(i).click();
    const opened = await p.evaluate(() => window.__opened);
    if (JSON.stringify(opened) !== JSON.stringify(LINKS)) errs.push(`${name}: opened ${opened}`);
    await p.evaluate(() => { for (const e of document.querySelectorAll('*')) if (getComputedStyle(e).overflowY === 'auto') e.scrollTop = 1e6; }); await p.mouse.move(1, 1);
    await shot('4-end');
    await p.evaluate(() => window.__game.awake()); await p.keyboard.press('Escape');
    await p.waitForFunction(() => !window.__game.aboutOpen && window.__game.screen === 'title', null, { timeout: 15000 }).catch(() => errs.push(`${name}: Esc did not go back to the title`));
    await ctx.close();
  }));
  await b.close(); srv.close();
  console.log(errs.length ? errs.join('\n') : 'no errors'); process.exit(errs.length ? 1 : 0);
})();
