// Story-Mode or Custom Mode (decisions 296, 302, 342): the choice on the title and under an empty save slot, Custom Mode's settings, a
// plain run from its first frame, the mark's pill, the map, a chase, the end, the title of a Custom Mode save, and a run with everything
// switched on. node custom.cjs <webDir> <outDir> [w] [h] [dpr] [lang]
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, W = 390, H = 844, DPR = 1, LANG = 'en'] = process.argv.slice(2);
(async () => {
  const srv = await serve(dir), b = await chromium.launch(), errs = [];
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: +DPR, hasTouch: +W < 1000, isMobile: +W < 600, locale: LANG });
  const p = await ctx.newPage(), G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms);
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  const shot = async (n) => { await p.screenshot({ path: `${out}/${n}.png` }); console.log('shot', n); };
  await p.goto(srv.url); await p.waitForFunction(() => window.__game, null, { timeout: 30000 }); await wait(2000);
  await shot('1-title');
  await G(() => { const g = window.__game; g.meta.you = { alias: 'Moth', hood: 2 }; g.meta.runs = 5; g.saveMeta(); g.openSlots(); g.useSlot(1); g.openSlots(); }); await wait(900); await shot('2-slots');
  await p.getByRole('button', { name: /^Custom Mode/ }).last().click(); await wait(700); await shot('2a-settings');
  await G(() => window.__game.setCustom({ story: true, hacks: true, mods: true, xp: true })); await wait(400);
  await p.getByText(/^(How fast hunters chase|Wie schnell Jäger rennen)$/).first().scrollIntoViewIfNeeded().catch(() => errs.push('no hunter speed slider')); await wait(400); await shot('2b-settings-all');
  await p.getByRole('button', { name: /^(Reset|Zurücksetzen)/ }).click(); await wait(400);
  if (await G(() => window.__game.customNow.hacks)) errs.push('reset did nothing');
  const t0 = Date.now(), key = p.getByRole('button', { name: /^(Start run|Run \d+ starten)/ });
  await key.click(); await p.waitForFunction(() => window.__game.breakout, null, { timeout: 5000 }); console.log('press to count, ms:', Date.now() - t0);
  await wait(250); await shot('3-count');
  await p.waitForFunction(() => !window.__game.breakout, null, { timeout: 45000 }); await wait(120); await shot('4-go');
  await wait(3500); await shot('5-street');
  // What your outfit and the needs mean (decision 312): on a mouse's hover or a finger's tap; the shards stay silent.
  const touch = +W < 1000, info = async (name) => {
    const at = p.getByLabel(name).first(), card = () => p.locator('[style*="z-index: 50"], [style*="z-index:50"]').innerText().catch(() => '');
    if (touch) await at.tap(); else await at.hover();
    await wait(700); return card();
  };
  await G(() => { window.__game.s.hunters.forEach((h) => { h.pos = { x: 2, y: 2 }; h.path = []; }); });
  for (const [n, name] of [['outfit', /^(Hacker|Hoodie).*\. /], ['thirst', /^(Thirst|Durst) /], ['hunger', /^(Hunger) /], ['energy', /^(Energy|Energie) /]]) { const x = await info(name); if (x) await shot(`5a-${n}`); else errs.push(`no card for ${n}`); }
  if (touch) { await wait(3600); }
  const other = await info(/ (shards|Shards)$/); if (other) errs.push(`a card for the shards: ${other}`);
  // The mark's pill (decision 302), of a chat and of a drink: what the step brings and costs, and where it would fill the gauge.
  const home = await G(() => ({ ...window.__game.s.runner.pos }));
  const stand = (at) => G((at) => { const s = window.__game.s, r = s.runner; s.flow = null; s.hunters.forEach((h) => { h.mode = 'patrol'; h.suspicion = 0; h.pos = { x: 2, y: 2 }; h.path = []; }); Object.assign(r, { queue: [], path: [], current: null, idle: null, pos: window.__city[s.d].grid.nearestWalkable(at) }); r.needs.thirst = 35; }, at);
  await stand(home); await G(() => { const s = window.__game.s, at = s.runner.pos, n = s.npcs.find((x) => !x.staff); Object.assign(n, { affinity: 1, path: [], idleUntil: 1e9, pos: { x: at.x + 2, y: at.y } }); });
  await wait(900); await shot('5b-chat');
  const well = await G(() => { const f = window.__city[window.__game.s.d].grid.cells('F')[0]; return f && { x: f.x * 8 + 4, y: f.y * 8 + 10 }; });
  if (well) { await stand(well); await wait(2000); await shot('5c-drink'); await stand(home); await wait(600); } else console.log('no fountain here');
  await G(() => window.__game.toggleMap()); await wait(800); await shot('6-map'); await G(() => window.__game.closeMap());
  // The street's pings: a regular one on you and one on another hacker, then the second of a speedhunt.
  await G(() => { const g = window.__game, s = g.s, at = s.runner.pos, x = s.rivals[0]; s.ping.last = { d: s.d, at: { ...at }, r: 8, t: s.t }; x.last = { d: s.d, at: { x: at.x - 14, y: at.y + 10 }, r: 8, t: s.t }; });
  await wait(250); await shot('6b-ping'); await wait(1500);
  await G(() => { const g = window.__game, s = g.s; s.ping.last = null; s.rivals[0].last = null; s.speed = { ...s.speed, plan: null, hunt: { target: 'you', d: s.d, since: s.t - 60, until: s.t + 400, used: 1, hits: 1, next: s.t + 1 } }; s.wanted = 2; });
  await p.waitForFunction(() => window.__game.s.speed.hunt.used > 1, null, { timeout: 15000 }); await wait(900); await shot('6c-speedhunt');
  await G(() => { const s = window.__game.s; s.speed.hunt = null; s.ping.speed = undefined; s.wanted = 0; });
  // A chase: every hunter here close by and after you.
  await G(() => { const g = window.__game, s = g.s, at = s.runner.pos; s.wanted = 2; s.hunters.filter((h) => h.district === s.d).slice(0, 2).forEach((h, i) => { h.pos = { x: at.x + 14 + i * 5, y: at.y + (i ? 6 : 0) }; h.mode = 'chase'; h.suspicion = 100; }); s.spotted = { hunter: s.hunters.find((h) => h.district === s.d).id, t: s.t }; });
  await wait(700); await shot('7-chase');
  await G(() => { const g = window.__game; g.s.result = { kind: 'caught', by: g.s.hunters.find((h) => h.district === g.s.d).id, text: '' }; });
  await p.waitForFunction(() => window.__game.screen === 'result', null, { timeout: 30000 }); await wait(1500); await shot('8-end');
  await G(() => window.__game.toMenu()); await wait(2200); await shot('9-title-used');
  await p.getByRole('button', { name: /^(Customize|Anpassen)/ }).click(); await wait(800); await shot('9b-customize');
  if (await p.getByText(/^(Leaderboard|Rangliste|Bestenliste)$/).count()) errs.push('a leaderboard on a Custom Mode save');
  await G(() => window.__game.closeCustom()); await wait(400);
  await G(() => window.__game.openSlots()); await wait(900); await shot('10-slots-used');
  // Everything on: hacks in the dock, the level, roads that stay open in a speedhunt.
  await G(() => { const g = window.__game; g.closeSlots(); g.openCustom(); g.setCustom({ hacks: true, xp: true, needs: false, pings: false, speedBlocks: false }); });
  await wait(600); await p.getByRole('button', { name: /^(Start run|Run \d+ starten)/ }).last().click(); await p.waitForFunction(() => window.__game.started && !window.__game.breakout, null, { timeout: 45000 }).catch(() => errs.push('no second run'));
  await wait(1500);
  const r = await G(() => { const { hacks, xp, needs, pings } = window.__game.rules; return [hacks, xp, needs, pings].join(); });
  if (r !== 'true,true,false,false') errs.push(`the run does not follow the settings: ${r}`);
  await shot('11-hacks-xp-no-needs');
  console.log(errs.length ? errs.slice(0, 5) : 'no errors');
  await b.close(); srv.close?.();
})().catch((e) => { console.error(e); process.exit(1); });
