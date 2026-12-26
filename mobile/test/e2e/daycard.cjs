// The new-day card in its two steps (decision 227): the headline, then the day's goals, in the same slot above the runner.
// Saves a shot of each step and prints where the plates end and where the runner stands.
// node daycard.cjs <webDir> <outDir> [phone|desktop|landscape] [lang=en|de] [ms,ms,...]
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, size = 'phone', lang = 'en', at = '1000,1900,3500'] = process.argv.slice(2);
const [W, H] = { phone: [390, 844], desktop: [1100, 700], landscape: [1180, 820] }[size], touch = size !== 'desktop';
(async () => {
  const srv = await serve(dir), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, hasTouch: touch, isMobile: touch });
  await ctx.addInitScript(([c, l]) => { try { localStorage.setItem('survive.settings', JSON.stringify({ controls: c, lang: l })); } catch { /* private mode */ } }, [touch ? 'thumbs' : 'mouse', lang]);
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message));
  const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms);
  await p.goto(srv.url); await p.waitForFunction(() => window.__game, null, { timeout: 30000 }); await wait(1000);
  await G(() => window.__game.introDone()); await wait(500); await G(() => window.__game.skipLineup()); await wait(500); await G(() => window.__game.breakoutSkip());
  for (let i = 0; i < 40 && !(await G(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; })); i++) await wait(300);
  // Opened by hand, so it stays up while its animations are stepped.
  await G(() => { const g = window.__game; g.closeControls(); g.skipTips(); g.tip = null; g.cues.dayPending = 1; g.cues.openDayCard(1e12); g.setSpeed(0); g.emit(); }); await wait(1500);
  for (const ms of at.split(',').map(Number)) {
    const plates = await G((ms) => {
      const card = document.querySelector('[aria-label^="DAY "], [aria-label^="TAG "]');
      for (const a of card.getAnimations({ subtree: true })) { a.pause(); a.currentTime = ms; }
      return [...card.children].map((e) => { const r = e.getBoundingClientRect(); return { opacity: +(getComputedStyle(e).opacity * getComputedStyle(card).opacity).toFixed(2), top: Math.round(r.top), bottom: Math.round(r.bottom) }; });
    }, ms);
    console.log(size, lang, ms, JSON.stringify(plates));
    await p.screenshot({ path: `${out}/${size}-${lang}-${ms}.png` });
  }
  await b.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
