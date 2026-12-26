// A shard with a full deck (decision 215): pick a new hack, then replace an old one or skip. Real taps, clicks and keys.
// node fulldeck.cjs <webDir> <outDir> [phone|landscape|desktop]
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, only] = process.argv.slice(2);
const SIZES = [['phone', 390, 844, true], ['landscape', 844, 390, true], ['desktop', 1280, 800, false]];
(async () => {
  const srv = await serve(dir);
  const b = await chromium.launch();
  let bad = 0;
  const check = (name, ok, got) => { console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : JSON.stringify(got)); if (!ok) bad++; };
  await Promise.all(SIZES.filter(([n]) => !only || n === only).map(async ([name, width, height, touch]) => {
    const ctx = await b.newContext({ viewport: { width, height }, deviceScaleFactor: touch ? 2 : 1, hasTouch: touch, isMobile: touch });
    const p = await ctx.newPage(), errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    const wait = (ms) => p.waitForTimeout(ms);
    const state = () => p.evaluate(() => { const g = window.__game; return { hand: g.s.jokers.join(), draft: g.s.draft, open: g.jOpen, sel: g.jSel }; });
    const offer = async (hand = ['smoke', 'reveal', 'decoy'], perks = []) => {
      await p.evaluate(({ hand, perks }) => {
        const g = window.__game, s = g.s;
        g.tip = null; g.closeJokers(); s.perks = perks; s.jokers = hand; s.draft = ['flashbang', 'scan', 'mask']; g.setSpeed(0); g.openJokers();
      }, { hand, perks });
      await wait(600);
    };
    // Keys are read once a frame, and frames are slow here: a tap, then two frames (held longer, an arrow would close the sheet at its edge).
    const frames = async () => { for (let i = 0; i < 2; i++) { const n = await p.evaluate(() => window.__game.frameNow); await p.waitForFunction((x) => window.__game.frameNow > x, n); } };
    const key = async (k) => { await p.keyboard.press(k); await frames(); };
    const inView = async () => p.evaluate(() => [...document.querySelectorAll('[role=button]')].filter((e) => /^(Skip: keep|Replace |Load |flash.exe|smoke.exe|Close$)/.test(e.getAttribute('aria-label') || '')).every((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }));
    await p.goto(srv.url);
    await p.waitForFunction(() => window.__game, null, { timeout: 60000 });
    await wait(1500);
    await p.evaluate(() => { const g = window.__game; g.enter(); g.introDone(); }); await wait(2000);
    await p.evaluate(() => window.__game.deploy()); await wait(4200);
    await p.evaluate(() => { const g = window.__game; if (g.screen === 'deploy') g.skipLineup(); }); await wait(600);
    await p.evaluate(() => { const g = window.__game; if (g.breakout || g.screen === 'breakout') g.breakoutSkip(); g.closeControls(); }); await wait(2500);
    await p.evaluate(() => { const g = window.__game; g.skipTips(); g.s.hunters = []; g.s.ping.next = 1e9; g.dayCard = null; });
    await offer();
    await p.screenshot({ path: `${out}/${name}-1-pick.png` });
    check(`${name}: every button on screen`, await inView());
    const label = (re) => p.getByRole('button', { name: re }).last();
    const go = (re) => (touch ? label(re).tap() : label(re).click());
    await go(/^Load /);
    await wait(600);
    let s = await state();
    check(`${name}: asks what to replace`, s.open && s.sel?.swap !== undefined && s.hand === 'smoke,reveal,decoy', s);
    await p.evaluate(() => window.__game.selectJoker('hand', 1));
    await wait(300);
    await p.screenshot({ path: `${out}/${name}-2-replace.png` });
    check(`${name}: every button on screen while replacing`, await inView());
    const want = s.sel.swap;
    await go(/^Replace /); await wait(400);
    s = await state();
    check(`${name}: replaced`, !s.open && !s.draft && s.hand === `smoke,${['flashbang', 'scan', 'mask'][want]},decoy`, s);
    await offer();
    await go(/^Skip: keep/); await wait(400);
    s = await state();
    check(`${name}: skipped`, !s.open && !s.draft && s.hand === 'smoke,reveal,decoy', s);
    await offer(['smoke', 'reveal', 'decoy', 'coffee'], ['pockets']);
    await p.screenshot({ path: `${out}/${name}-3-four.png` });
    check(`${name}: every button on screen with four hacks`, await inView());
    if (!touch) {
      await offer();
      await key('ArrowRight');
      await key('Enter');
      s = await state();
      check(`${name}: keys reach the replace step`, s.sel?.swap !== undefined, s);
      await key('ArrowRight');
      await p.screenshot({ path: `${out}/${name}-4-keys.png` });
      await key('Enter');
      s = await state();
      check(`${name}: keys replace`, !s.open && !s.draft && s.hand !== 'smoke,reveal,decoy', s);
    }
    check(`${name}: no page errors`, !errs.length, errs);
  }));
  await b.close(); srv.close?.();
  process.exit(bad ? 1 : 0);
})();
