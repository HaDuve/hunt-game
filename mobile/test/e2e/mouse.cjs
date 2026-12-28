// Mouse controls (QA round 7) in a real browser: left click walks, holding the left button keeps picking the
// spot under the cursor (more in hold.cjs), right click takes the step of the mark on screen (no browser menu), wherever the mouse is: on bare ground, on
// the pill itself, and with the left button held. A double left click with the clock running: on a person or a thing it takes the
// step at a walk, on bare ground it runs there.
// node mouse.cjs <webDir> <outDir>
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out] = process.argv.slice(2);

(async () => {
  const srv = await serve(dir);
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  const G = (f, a) => p.evaluate(f, a);
  const wait = (ms) => p.waitForTimeout(ms);
  await p.goto(srv.url);
  await p.waitForFunction(() => window.__game, null, { timeout: 30000 });
  await wait(1500);
  await G(() => { const g = window.__game; g.enter(); g.introDone(); }); await wait(2000);
  await G(() => window.__game.deploy()); await wait(4200);
  await G(() => { const g = window.__game; if (g.screen === 'deploy') g.skipLineup(); }); await wait(600);
  await G(() => { const g = window.__game; if (g.breakout || g.screen === 'breakout') g.breakoutSkip(); g.closeControls(); }); await wait(2500);
  await G(() => { const g = window.__game; g.skipTips(); g.tip = null; g.s.hunters = []; }); await wait(1200);
  const box = await p.evaluate(() => { const c = [...document.querySelectorAll('canvas')].pop().getBoundingClientRect(); return { x: c.left, y: c.top, w: c.width, h: c.height }; });
  const pos = () => G(() => ({ ...window.__game.s.runner.pos }));
  const menu = () => G(() => window.__game.mark()?.step.word ?? null);
  const far = (a, c) => Math.hypot(a.x - c.x, a.y - c.y);
  const res = {};
  const scan = (want) => G(([b, want]) => {
    const g = window.__game;
    for (let y = 120; y < b.h - 160; y += 12) for (let x = 200; x < b.w - 200; x += 12) {
      const h = g.hover({ x, y });
      const m = g.shown(), word = m?.hover ? m.step.word : null;
      if (want === 'npc' ? word === 'Chat' : want === 'thing' ? word : !word && !h.pointer && g.s.runner && Math.hypot(x - b.w / 2, y - b.h / 2) > 150) { g.hover(null); return { x, y, word }; }
    }
    return null;
  }, [box, want]);
  const freeze = (on) => G((on) => { const g = window.__game; if (on) { g.__sp = g.speed; g.speed = 0; } else g.speed = g.__sp || 1; }, on);
  // A person on screen: left click walks to them (no chat), right click chats (a stranger's only action).
  await freeze(true);
  let hit = await scan('npc') || await scan('thing');
  res.hoverMark = hit?.word;
  await p.mouse.move(box.x + hit.x, box.y + hit.y); await wait(400);
  await p.screenshot({ path: `${out}/0-hover-mark.png` });
  await p.mouse.click(box.x + hit.x, box.y + hit.y); await wait(100);
  res.leftClickMenu = await menu();
  res.leftClickQueue = await G(() => window.__game.s.runner.queue.map((q) => q.kind).join());
  await freeze(true);
  hit = await scan('npc') || await scan('thing');
  res.rightMark = hit?.word;
  await G(() => { window.__ctx = null; window.addEventListener('contextmenu', (e) => { setTimeout(() => { window.__ctx = e.defaultPrevented; }); }, { once: true }); });
  await p.mouse.click(box.x + hit.x, box.y + hit.y, { button: 'right' }); await wait(100);
  res.rightClickMenu = await menu();
  res.rightClickDbg = await G(() => { const g = window.__game; return { q: g.s.runner.queue.map((q) => q.verb ?? q.kind).join(), mode: g.controlMode, ptr: g.lastPointer }; });
  res.contextMenuPrevented = await G(() => window.__ctx);
  await freeze(false); await wait(600);
  await p.screenshot({ path: `${out}/1-right-click-menu.png` });
  // Left click on a far patch of ground: walks.
  const a = await pos();
  // Hold the left button 260px right of the hero for 1.5s.
  await p.mouse.move(box.x + box.w / 2 + 260, box.y + box.h / 2 - 40);
  await p.mouse.down(); await wait(1500);
  res.holdMoved = far(a, await pos());
  res.menuAfterHold = await menu();
  await p.screenshot({ path: `${out}/2-holding.png` });
  await p.mouse.up();
  await p.waitForFunction(() => !window.__game.s.runner.queue.length, null, { timeout: 15000 });
  // The mark of a bin next to you: a right click far off on bare ground, one on the pill, and one with the left button held.
  const d = await pos();
  for (const how of ['ground', 'pill', 'chord']) {
    await freeze(true);
    await G(() => { const g = window.__game; g.hover(null); g.s.npcs = []; g.s.runner.queue = []; g.s.runner.current = null; g.s.flow = null; g.s.runner.hiding = false; g.s.runner.needs.hunger = 100;
      const bin = g.objectsHere().find((o) => o.spot === 'bin'); g.approach(bin.p); const to = g.s.runner.queue[0].to; g.s.runner.queue = []; g.s.runner.pos = { ...to }; g.speed = 0; });
    await p.mouse.move(2, 2); await wait(1500);
    const mark = await menu();
    await G(() => { window.__ctx = null; window.addEventListener('contextmenu', (e) => { setTimeout(() => { window.__ctx = e.defaultPrevented; }); }, { once: true }); });
    if (how === 'pill') { const q = await p.getByText(mark, { exact: true }).first().boundingBox(); await p.mouse.move(q.x + 5, q.y + 5); }
    else { const bare = await scan('ground'); await p.mouse.move(box.x + bare.x, box.y + bare.y); }
    await wait(200);
    if (how === 'chord') { await p.mouse.down(); await wait(400); await G(() => { window.__game.speed = 0; }); }
    const showing = await G(() => { const m = window.__game.shown(); return m && { word: m.step.word, hover: !!m.hover }; });
    await p.mouse.down({ button: 'right' }); await p.mouse.up({ button: 'right' }); await wait(60);
    res[`right_${how}`] = { mark, showing, did: await G(() => { const r = window.__game.s.runner; return (r.queue[0] ?? r.current?.action)?.verb ?? null; }), noMenu: await G(() => window.__ctx) };
    if (how === 'chord') await p.mouse.up();
    if (how === 'ground') await p.screenshot({ path: `${out}/3-right-click-ground.png` });
  }
  for (const [how, gap] of [['thing', 60], ['thing', 220], ['ground', 120]]) {
    await G(() => { const g = window.__game, r = g.s.runner; g.hover(null); g.tip = null; Object.assign(r, { queue: [], path: [], current: null, idle: null }); g.s.flow = null; g.speed = 0; });
    await p.mouse.move(2, 2); await wait(1200);
    // A thing a way off, so you set off (and the city moves) between the two clicks.
    const q = await G(([b, how]) => {
      const g = window.__game, gr = window.__city[g.s.d].grid;
      for (let y = 140; y < b.h - 200; y += 8) for (let x = 200; x < b.w - 200; x += 8) { if (Math.hypot(x - b.w / 2, y - b.h / 2) < 170) continue; const h = g.hover({ x, y }); if (how === 'ground') { if (!h.pointer && gr.walkable(g.tileAt(x, y))) { g.hover(null); return { x, y }; } continue; } const m = g.shown(); if (m?.hover && m.on.kind === 'spot' && m.on.ref?.spot) { g.hover(null); return { x, y, word: m.step.word }; } }
      return null;
    }, [box, how]);
    if (!q) { res[`double_${how}_${gap}`] = 'nothing on screen'; continue; }
    await p.mouse.move(box.x + q.x, box.y + q.y); await wait(200);
    await G(() => { window.__game.speed = 1; });
    // What the mark on screen says as the first click lands: a camera still settling can slip off a thin ladder.
    await G(() => { window.__at = null; window.addEventListener('pointerdown', () => { const m = window.__game.shown(); window.__at = { word: m?.step.word ?? null, onIt: !!m?.hover }; }, { capture: true, once: true }); });
    // Not waiting for the page to answer in between: a hand doesn't either, and software 3D draws a frame in half a second.
    const click = () => [p.mouse.down(), p.mouse.up()], one = click(); await new Promise((f) => setTimeout(f, gap)); await Promise.all([...one, ...click()]); await wait(150);
    res[`double_${how}_${gap}`] = await G((word) => { const g = window.__game, r = g.s.runner, a = r.queue[0] ?? r.current?.action; return { aimedAt: word ?? null, mark: window.__at, did: a?.verb ?? a?.kind ?? null, sprint: !!r.sprint, word: g.mark()?.step.word ?? null }; }, q.word);
    await p.screenshot({ path: `${out}/4-double-${how}-${gap}.png` });
  }
  await freeze(false);
  // Left click: walks.
  const lp = (await scan('ground')) || { x: box.w / 2 - 200, y: box.h / 2 + 60 };
  await freeze(false);
  res.leftTarget = await G((q) => { const g = window.__game; return { tile: g.tileAt(q.x, q.y), at: document.elementFromPoint(q.x, q.y)?.tagName }; }, lp);
  await p.mouse.click(box.x + lp.x, box.y + lp.y); await wait(100);
  res.queueAfterLeft = await G(() => JSON.stringify(window.__game.s.runner.queue).slice(0, 200));
  await wait(1400);
  res.leftClickMoved = far(d, await pos());
  res.mode = await G(() => window.__game.controlMode);
  res.errs = errs;
  console.log(JSON.stringify(res, null, 1));
  await b.close(); srv.close?.();
  process.exit(0);
})();
