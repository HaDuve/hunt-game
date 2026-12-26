// Menus with a controller (owner, Dec 2026): a direction selects, Ⓐ activates, Ⓑ closes or goes back everywhere, the right
// stick scrolls, tooltips wait.
// node padmenus.cjs <webDir> <outDir>   (SCALE=2 for pictures to show)
// Drives the built game with a fake Xbox pad, prints one line per check and exits 1 if one fails; saves <outDir>/pad-*.png.
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out] = process.argv.slice(2);
const A = 0, B = 1, X = 2, Y = 3, LB = 4, RB = 5, LT = 6, SELECT = 8, START = 9, UP = 12, DOWN = 13, RIGHT = 15;
const PAD = () => {
  const pad = { id: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', index: 0, connected: true, mapping: 'standard', timestamp: 0,
    axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
  window.__pad = { on: false, press(i, v) { this.on = true; pad.buttons[i] = { pressed: v, touched: v, value: v ? 1 : 0 }; }, stick(i, x, y) { this.on = true; pad.axes[i * 2] = x; pad.axes[i * 2 + 1] = y; } };
  navigator.getGamepads = () => (window.__pad.on ? [pad, null, null, null] : [null, null, null, null]);
};
(async () => {
  const srv = await serve(dir), b = await chromium.launch();
  let bad = 0;
  const check = (what, ok, got) => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', what, got === undefined ? '' : JSON.stringify(got)); };
  const open = async (viewport, scale = Number(process.env.SCALE ?? 1)) => {
    const ctx = await b.newContext({ viewport, deviceScaleFactor: scale });
    await ctx.addInitScript(() => { try { localStorage.setItem('survive.settings', JSON.stringify({ controls: 'tap', ui: 1 })); } catch {} });
    await ctx.addInitScript(PAD);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => check('no page error', false, e.message));
    const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms);
    await p.goto(srv.url); await p.waitForFunction(() => window.__game, null, { timeout: 30000 }); await wait(1200);
    // Counted in frames, not in time: drawn in software a frame can take a quarter of a second.
    // The game reads the pad on its own frames, fewer than the screen's while it is paused.
    // Pressed and let go on the page itself: over the wire a slow machine holds it for long enough to repeat a direction.
    const hold = (kind, i, x, y, n, after) => G(async ([kind, i, x, y, n, after]) => {
      const frames = (n) => new Promise((r) => { let was = window.__game.last; const f = () => { if (window.__game.last !== was) { was = window.__game.last; n--; } if (n > 0) requestAnimationFrame(f); else r(); }; f(); });
      const set = (v) => (kind === 'press' ? window.__pad.press(i, v) : window.__pad.stick(i, v ? x : 0, v ? y : 0));
      set(true); await frames(n); set(false); await frames(after);
    }, [kind, i, x, y, n, after]);
    const pad = (i) => hold('press', i, 0, 0, 1, 3), stick = (i, x, y, n) => hold('stick', i, x, y, n, 2);
    // When the tooltip last came up, on the page's own clock.
    await G(() => {
      const card = () => [...document.querySelectorAll('div')].some((d) => d.style.zIndex === '50' || getComputedStyle(d).zIndex === '50' && d.textContent.length > 3);
      window.__tip = 0; let was = false;
      new MutationObserver(() => { const is = card(); if (is && !was) window.__tip = performance.now(); was = is; }).observe(document.body, { childList: true, subtree: true });
      window.__tipOn = card;
    });
    const at = () => G(() => { const g = window.__game; return { screen: g.screen, settings: g.settingsOpen, hacks: g.jOpen, swap: g.jSel?.swap ?? null, log: g.logOpen, map: g.mapOpen, erase: g.erasing, board: !!g.boardOpen }; });
    /** The scrolling panel on top: how far it is and could be. */
    const scrolled = () => G(() => { const e = [...document.querySelectorAll('*')].filter((e) => e.scrollHeight - e.clientHeight > 1 && /auto|scroll/.test(getComputedStyle(e).overflowY)).pop(); return e ? { at: Math.round(e.scrollTop), max: e.scrollHeight - e.clientHeight } : null; });
    return { ctx, p, G, wait, pad, stick, at, scrolled };
  };
  const menus = async () => {
    const { ctx, p, G, wait, pad, stick, at, scrolled } = await open({ width: 1000, height: 560 });
    await pad(DOWN);
    await G(() => window.__game.openSlots()); await wait(500);
    await pad(B); check('Ⓑ on the saves: title', (await at()).screen === 'title');
    await G(() => { const g = window.__game; g.meta.runs = 2; g.meta.perks = ['bottle', 'shoes'].filter(Boolean); g.enter(); if (g.screen === 'intro') g.introDone(); }); await wait(900);
    check('the loadout is open', (await at()).screen === 'brief', await at());
    await pad(SELECT); await wait(400);
    check('View opens the settings', (await at()).settings);
    const was = await scrolled();
    await stick(1, 0, 1, 5); const far = await scrolled();
    check('right stick down scrolls the settings', was && far && far.at > was.at + 100, { was, far });
    await p.screenshot({ path: `${out}/pad-settings-scrolled.png` });
    await stick(1, 0, -1, 12); check('and up again to the top', (await scrolled()).at === 0, await scrolled());
    await pad(B); check('Ⓑ closes the settings, not the screen under them', !(await at()).settings && (await at()).screen === 'brief', await at());
    // The ring on something with a tooltip: nothing at once, the card after a beat.
    let waited = null;
    for (let i = 0; i < 6 && waited === null; i++) {
      const t0 = await G((i) => { window.__tip = 0; window.__pad.press(i, true); return performance.now(); }, UP);
      await wait(150); await G((i) => window.__pad.press(i, false), UP); await wait(1100);
      const t1 = await G(() => window.__tip); if (t1) waited = Math.round(t1 - t0);
    }
    check('a tooltip under the ring waits 300 ms, then shows', waited !== null && waited >= 300, { waited });
    await p.screenshot({ path: `${out}/pad-tooltip.png` });
    await G(() => window.__game.deploy()); await wait(700);
    await p.screenshot({ path: `${out}/pad-briefing.png` });
    await G(() => window.__game.showDropMap()); await wait(500);
    await pad(B); check('Ⓑ on the city map: the hunters', (await at()).screen === 'deploy' && !(await G(() => window.__game.dropMap)), await at());
    await pad(B); check('Ⓑ on the hunters: the loadout', (await at()).screen === 'brief', await at());
    await pad(B); check('Ⓑ on the loadout: the title', (await at()).screen === 'title', await at());
    await ctx.close();
  };
  const street = async () => {
    const { ctx, p, G, wait, pad, stick, at, scrolled } = await open({ width: 1000, height: 620 });
    await pad(DOWN);
    await G(() => { const g = window.__game; g.enter(); g.introDone(); }); await wait(600);
    await G(() => { const g = window.__game; if (g.screen === 'brief') g.deploy(); }); await wait(600);
    await G(() => { const g = window.__game; if (g.screen === 'deploy') g.skipLineup(); }); await wait(600);
    await pad(B); await wait(300);
    await G(() => { const g = window.__game; g.closeControls(); g.skipTips(); g.tip = null; }); await wait(2600);
    check('Ⓑ skips the opening', await G(() => !window.__game.breakout && window.__game.started));
    await G(() => { const g = window.__game; g.s.jokers = ['smoke', 'reveal', 'scan', 'smoke', 'decoy'].slice(0, 5); g.s.draft = null; g.emit(); });
    await pad(X); await wait(500); check('Ⓧ opens the hacks', (await at()).hacks);
    await p.screenshot({ path: `${out}/pad-hacks.png` });
    const n = await G(() => window.__game.s.jokers.length), sel = () => G(() => window.__game.jSel);
    for (const i of [X, Y, LB, RB, LT, START, SELECT]) await pad(i);
    check('nothing but Ⓐ and Ⓑ does anything there', (await at()).hacks && !(await at()).settings && n === (await G(() => window.__game.s.jokers.length)), await at());
    await stick(0, 1, 0, 1); check('the left stick selects the next hack', (await sel()).i === 1, await sel());
    await pad(RIGHT); check('so does the d-pad', (await sel()).i === 2, await sel());
    await p.screenshot({ path: `${out}/pad-hacks-select.png` });
    await pad(B); check('Ⓑ closes the hacks and runs none', !(await at()).hacks && n === (await G(() => window.__game.s.jokers.length)), await at());
    await G(() => { const g = window.__game; g.s.draft = ['smoke', 'reveal', 'scan']; g.draftShown = g.s.draft; g.openJokers(); }); await wait(300);
    await pad(RIGHT); await pad(A); await wait(500);
    check('a full deck asks which to replace', (await at()).swap !== null, await at());
    await p.screenshot({ path: `${out}/pad-replace.png` });
    await pad(B); check('Ⓑ goes back to the new hacks', (await at()).hacks && (await at()).swap === null, await at());
    check('and the new hack is still selected', (await sel()).kind === 'draft' && (await sel()).i === 1, await sel());
    await pad(B); check('Ⓑ again closes them', !(await at()).hacks, await at());
    await G(() => { const g = window.__game; g.s.draft = null; g.s.jokers = ['smoke', 'decoy', 'scan']; g.s.ping.decoy = null; g.emit(); });
    await pad(X); await wait(300); await stick(0, 1, 0, 1); await pad(A); await wait(200);
    check('Ⓐ runs the selected hack', !(await at()).hacks && (await G(() => !!window.__game.s.ping.decoy)), await at());
    await G(() => { const g = window.__game; g.s.toasts = Array.from({ length: 60 }, (_, i) => ({ id: 9000 + i, t: g.s.t, text: `Line ${i}` })); g.toggleLog(); }); await wait(500);
    const was = await scrolled(); await stick(1, 0, 1, 5); const far = await scrolled();
    check('right stick scrolls the log', was && far && far.at > was.at + 80, { was, far });
    await pad(B); check('Ⓑ closes the log', !(await at()).log);
    await G(() => window.__game.toggleMap()); await wait(500);
    await pad(B); check('Ⓑ closes the map', !(await at()).map);
    const from = await G(() => ({ ...window.__game.s.runner.pos }));
    await stick(0, 0.92, 0.38, 12); const to = await G(() => ({ ...window.__game.s.runner.pos }));
    check('the left stick runs', Math.hypot(to.x - from.x, to.y - from.y) > 2, { from, to });
    await ctx.close();
  };
  const mouse = async () => {
    const { ctx, p, G, wait } = await open({ width: 1000, height: 620 });
    await G(() => { const g = window.__game; g.meta.runs = 2; g.meta.perks = ['bottle']; g.enter(); if (g.screen === 'intro') g.introDone(); }); await wait(900);
    const box = await p.getByRole('radio').nth(2).boundingBox();
    await p.mouse.move(20, 20); await p.mouse.move(box.x - 30, box.y - 20, { steps: 6 }); await wait(400);
    await G(() => { window.__tip = 0; window.__over = 0; addEventListener('pointerover', (e) => { if (e.target.closest?.('[role=radio]')) window.__over ||= performance.now(); }, true); });
    await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 }); await wait(1500);
    const m = await G(() => ({ over: window.__over, tip: window.__tip }));
    check('a tooltip under the mouse waits 300 ms, then shows', m.over > 0 && m.tip - m.over >= 295, { waited: Math.round(m.tip - m.over) });
    await ctx.close();
  };
  // ONLY=street runs one part.
  const only = process.env.ONLY, run = (name, f) => (!only || only === name ? f() : null);
  await Promise.all([run('menus', menus), (async () => { await run('street', street); await run('mouse', mouse); })()]);
  await b.close(); srv.close();
  process.exit(bad ? 1 : 0);
})();
