// Mouse controls (QA round 7) in a real browser: left click walks, holding the left button steers toward the cursor and
// stops on release, right click uses what's under the cursor (its next step; no browser menu), a right click on bare ground stays put.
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
  await p.mouse.up(); await wait(900);
  const c = await pos(); await wait(1000);
  res.afterReleaseDrift = far(c, await pos());
  // Right click on bare ground (top-left corner area far from things): no walk.
  const d = await pos();
  await freeze(true);
  const bare = await scan('ground');
  await p.mouse.click(box.x + bare.x, box.y + bare.y, { button: 'right' }); await wait(100);
  res.rightClickGroundQueue = await G(() => window.__game.s.runner.queue.map((q) => q.kind).join());
  await freeze(false); await wait(1100);
  res.rightClickGroundMoved = far(d, await pos());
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
