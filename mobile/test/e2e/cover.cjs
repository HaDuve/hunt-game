// Explaining yourself (decision 335), one shot each: called out, the pill, every question with its answers, a bad answer, believed, a hunter's check
// they speak up at, and the phone in hand. Prints what is on screen, and whether answers, question and you overlap.
// GOOD=1 answers all of them right, END=1 shows only the check, END=far with your friend at the far end of the district.
// node cover.cjs <webDir> <outDir> [lang=en|de] [w=390] [h=844] [keys]
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, lang = 'en', W = 390, H = 844, keys = ''] = process.argv.slice(2);
(async () => {
  const srv = await serve(dir), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), phone = +W < 600 || +H < 500;
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: phone ? 2 : 1, hasTouch: phone, isMobile: phone });
  await ctx.addInitScript((a) => { try { localStorage.setItem('survive.settings', JSON.stringify({ ...(a.phone ? { controls: 'thumbs' } : {}), lang: a.lang })); } catch { /* private mode */ } }, { lang, phone });
  const p = await ctx.newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms), tag = `${lang}-${W}${keys ? '-keys' : ''}`;
  await p.goto(srv.url); await p.waitForFunction(() => window.__game, null, { timeout: 30000 }); await wait(800);
  await G(() => window.__game.introDone()); await wait(400); await G(() => window.__game.skipLineup()); await wait(400); await G(() => window.__game.breakoutSkip());
  for (let i = 0; i < 60 && !(await G(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; })); i++) await wait(200);
  await G(() => { const g = window.__game; g.skipTips(); g.closeControls(); g.tipsOff = true; }); await wait(2500);
  /** One wary person three steps off on an open street at one o'clock, nobody else near. */
  await G(() => {
    const g = window.__game, s = g.s, r = s.runner, gr = window.__city[s.d].grid, at = { ...window.__city[s.d].streets.filter((q) => q.x > 50 && q.y > 60 && q.x < 180 && q.y < 190).sort((a, c) => Math.hypot(a.x - 110, a.y - 130) - Math.hypot(c.x - 110, c.y - 130))[0] };
    window.__h = s.hunters; s.hunters = []; s.rivals = []; s.clues = []; s.leads = []; s.ping.next = 1e9; s.t = Math.floor(s.t / 1440) * 1440 + 13 * 60;
    const n = window.__n = s.npcs.find((q) => q.role === 'local' && !q.staff && !q.fixer && !q.contact);
    for (const q of s.npcs) if (q !== n && Math.hypot(q.pos.x - at.x, q.pos.y - at.y) < 25) { q.pos = gr.nearestWalkable({ x: 20, y: 20 }); q.path = []; q.idleUntil = 1e9; }
    Object.assign(n, { pos: { ...at }, path: [], idleUntil: 1e9, affinity: 0, loyal: false, laundry: undefined, suspiciousUntil: 0, coverAt: 0 });
    Object.assign(r, { look: 'worker', current: null, queue: [], path: [], idle: null, sleep: null, hiding: false, needs: { hunger: 90, thirst: 90, energy: 90 } }); r.pos = gr.nearestWalkable({ x: at.x + 5, y: at.y + 1 });
    s.nosy = {}; g.cues.dayCard = null; g.look();
  });
  const hold = (on) => G((v) => window.__game.setSpeed(v ? 0 : 1), on);
  const shot = async (n) => {
    const m = await G(() => { const g = window.__game, c = g.s.cover, m = g.mark(); return { pill: m && [m.step.word, m.step.gain, m.step.loss].join(' | '), cover: c && { q: c.plan[c.at], phase: c.phase, say: c.say, answers: c.answers.map((a) => (a.fits ? '✓' : '✗') + a.say) }, says: g.bubbles.map((x) => x.say), pillBox: g.view.pill, me: g.meBox() }; });
    const hit = m.pillBox && m.cover && !(m.pillBox.x > m.me.x + m.me.w || m.pillBox.x + m.pillBox.w < m.me.x || m.pillBox.y > m.me.y + m.me.h || m.pillBox.y + m.pillBox.h < m.me.y);
    await G(() => { for (const b of window.__game.bubbles) b.until += 4000; });
    console.log(tag, n, JSON.stringify({ ...m, pillBox: undefined, me: undefined }), hit ? 'ANSWERS ON YOU' : ''); await p.screenshot({ path: `${out}/${tag}-${n}.png` });
    await G(() => { for (const b of window.__game.bubbles) b.until -= 4000; });
  };
  const until = async (f, ms = 15000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await G(f)) return true; await wait(40); } console.log(tag, 'TIMEOUT', String(f)); return false; };
  // END=1: only a hunter's check, by the name you gave.
  if (process.env.END) { await G((far) => { const s = window.__game.s; s.nosy = { [s.d]: 99 }; s.vouch = { npc: window.__n.id, d: s.d, look: s.runner.look, day: 1, name: 'Robin' }; window.__n.affinity = 1; window.__n.warmUntil = 1e9; if (far) { const r = s.runner.pos; window.__n.idleUntil = 0; window.__n.pos = { ...window.__city[s.d].streets.reduce((x, q) => (Math.hypot(q.x - r.x, q.y - r.y) > Math.hypot(x.x - r.x, x.y - r.y) ? q : x)) }; } }, process.env.END === 'far'); await hold(false); }
  else {
  await hold(false); await until(() => window.__game.bubbles.some((x) => x.who.id === window.__n.id)); await wait(350); await shot('1-called');
  await G(() => { const g = window.__game; g.stepSince = -1e9; g.take({ kind: 'npc', id: window.__n.id }); });
  if (keys) await p.keyboard.press('Shift');
  const pickOne = async (right) => {
    const i = await G((r) => Math.max(0, window.__game.s.cover.answers.findIndex((a) => a.fits === r)), right), say = await G((k) => window.__game.s.cover.answers[k].say, i);
    if (keys) await p.keyboard.press(`Digit${i + 1}`); else await (phone ? p.getByText(say, { exact: true }).tap({ timeout: 5000 }) : p.getByText(say, { exact: true }).click({ timeout: 5000 }));
  };
  for (let k = 0; k < 4; k++) {
    if (!(await until((() => window.__game.s.cover?.phase === 'ask')))) break;
    await wait(500); await shot(`2-question${k + 1}`); const bad = k === 0 && !process.env.GOOD;
    await pickOne(!bad); await until(() => window.__game.s.cover?.phase !== 'ask'); await wait(250); if (k < 2) await shot(`3-heard${k + 1}`);
  }
  await until(() => !window.__game.s.cover); await wait(400); await shot('4-believed');
  }
  console.log(tag, 'vouch', JSON.stringify(await G(() => window.__game.s.vouch)));
  await G(() => { const s = window.__game.s, h = window.__h[0], r = s.runner; const gr = window.__city[s.d].grid;
    // They come walking up to you from where they see you.
    const from = [[9, 0], [0, 9], [-9, 0], [0, -9], [7, 0], [0, 7], [-7, 0], [0, -7]].map(([x, y]) => ({ x: r.pos.x + x, y: r.pos.y + y })).find((q) => gr.walkable(q) && gr.lineOfSight(q, r.pos)) ?? gr.nearestWalkable({ x: r.pos.x + 5, y: r.pos.y + 3 });
    Object.assign(h, { district: s.d, mode: 'patrol', pos: from, path: gr.path(from, r.pos), suspicion: 0, blindUntil: 0 }); s.hunters = [h]; s.street.lullUntil = 0; r.oocUntil = 0; });
  if (process.env.END === 'far' && await until(() => window.__game.s.coming, 12000)) await shot('5-coming');
  if (await until(() => !window.__game.s.vouch, 12000)) { await wait(300); await shot('5-greeted'); await until(() => window.__game.s.street.last?.kind === 'pass'); await wait(300); await shot('6-passed'); }
  await G(() => { const s = window.__game.s, n = window.__n; s.hunters = []; const gr = window.__city[s.d].grid; Object.assign(n, { pos: gr.nearestWalkable({ x: s.runner.pos.x + 3, y: s.runner.pos.y - 3 }), path: [], idleUntil: 1e9, coverAt: 0, warmUntil: 0, hostileUntil: 1e9 }); s.callWarn = { npc: n.id, d: s.d, until: s.t + 20 }; window.__game.look(); });
  await wait(500); console.log(tag, 'warn', JSON.stringify(await G(() => { const s = window.__game.s; return [s.callWarn, s.street, s.runner.queue.length, window.__n.pos, s.runner.pos, s.toasts.slice(-3).map((x) => x.say)]; }))); await shot('7-phone');
  console.log(tag, 'errors', JSON.stringify(errs.slice(0, 5)));
  await b.close(); srv.close();
})();
