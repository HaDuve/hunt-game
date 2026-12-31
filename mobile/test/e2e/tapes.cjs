// The camera tapes (decisions 338 and 363) as a film with every pill and card on it: from the street into the hunters' HQ, where the
// tapes glow, to the shelf, one press of E, and out again. The page's clock is stepped by hand, so a slow computer drops nothing.
// SHOTS=1: only a picture each second. node tapes.cjs <webDir> <outDir> [lang=en|de] [w=1280] [h=720] [seed=7]
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const serve = require('./serve.cjs');
const [dir, out, lang = 'en', W = 1280, H = 720, SEED = 7] = process.argv.slice(2), FPS = 15, MAX = 32, quick = process.env.SHOTS === '1';
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const srv = await serve(dir), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: 1 });
  await ctx.addInitScript((l) => { try { localStorage.setItem('survive.settings', JSON.stringify({ lang: l })); } catch { /* private mode */ } }, lang);
  const p = await ctx.newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms);
  await p.clock.install(); await p.goto(srv.url); await p.waitForFunction(() => window.__game, null, { timeout: 30000 }); await wait(800);
  await G((q) => { const g = window.__game; g.runSeed = q; g.loadRun(q, g.setup); g.introDone(); }, +SEED); await wait(400); await G(() => window.__game.skipLineup()); await wait(400); await G(() => window.__game.breakoutSkip());
  for (let i = 0; i < 60 && !(await G(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; })); i++) await wait(200);
  await G(() => {
    const g = window.__game, s = g.s, r = s.runner, gr = window.__city[s.corp.d].grid, hq = window.__city[s.corp.d].hq, at = (x, y) => gr.nearestWalkable({ x: hq.x * 8 + x, y: hq.y * 8 + y });
    g.skipTips(); g.closeControls(); g.tipsOff = true;
    s.d = s.corp.d; s.npcs = s.people[s.d]; s.t = Math.floor(s.t / 1440) * 1440 + 22 * 60; s.leads = []; s.wanted = 0; s.goal = null; s.errand = null; s.tail = null;
    s.corp.brief = undefined; s.corp.breakAt = 1e9; s.corp.round = 1e9; s.corp.room = undefined; s.corp.jobs = [];
    s.heist = { npc: 0, home: s.d, phase: 'go', line: 0, say: '' };
    Object.assign(r, { look: 'worker', current: null, queue: [], path: [], idle: null, sleep: null, hiding: false, pos: at(12, 33) });
    for (const h of s.hunters) if (!h.op) { h.base = h.road = h.holds = undefined; h.mode = 'patrol'; h.suspicion = 0; h.district = (s.d + 1) % 3; }
    window.__calm = () => { r.needs = { hunger: 90, thirst: 90, energy: 90 }; s.draft = null; if (s.rpg) { s.rpg.picks = 0; s.rpg.offer = null; } s.speed = { day: Math.floor(s.t / 1440) + 1, calls: 99, ready: 1e9, plan: null, hunt: null, judged: {} }; Object.assign(s.ping, { next: 1e9, speed: undefined, last: null, trail: [], skipped: s.t, warned: false }); g.dayPending = null; g.cues.dayCard = null; g.tip = null; g.lvl = null; for (const h of s.hunters) if (h.op) { h.suspicion = 0; h.blindUntil = 1e9; } };
    window.__walk = (x, y) => { r.queue = [{ kind: 'walk', to: at(x, y) }]; r.path = []; };
    window.__calm(); g.look(); g.setSpeed(1);
  });
  await wait(4500);
  await p.clock.pauseAt(await G(() => Date.now() + 20000));
  // At a second, or when the last walk is over: a walk, or the one press.
  const plan = [[1, 'walk', 12, 25], ['+0.8', 'walk', 12, 12], ['+1.5', 'walk', 12, 2], ['+2.5', 'press'], ['+2', 'walk', 12, 30], ['+3', 'end']];
  const frames = fs.mkdtempSync(path.join(os.tmpdir(), 'tapes-'));
  let n = 0, idle = 0;
  for (; n < MAX * FPS; n++) {
    const t = n / FPS, busy = await G(() => { window.__calm(); return window.__game.s.runner.queue.length > 0; });
    idle = busy ? 0 : idle + 1 / FPS;
    const [when, what, x, y] = plan[0];
    if (typeof when === 'number' ? t >= when : idle >= +when) { plan.shift(); idle = 0; if (what === 'end') break; if (what === 'press') await p.keyboard.press('e'); else await G(([a, c]) => window.__walk(a, c), [x, y]); console.log(t.toFixed(1), what, x ?? '', y ?? ''); }
    await p.clock.fastForward(Math.round(1000 / FPS));
    if (!quick || n % FPS === 0) await p.screenshot({ path: `${quick ? `${out}/s` : `${frames}/`}${String(quick ? n / FPS : n).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 92 });
    if (n % FPS === 0) console.log(t, JSON.stringify(await G(() => { const g = window.__game, m = g.shown(); return { pos: g.s.runner.pos, mark: m?.step.id, far: m?.far, tapes: g.s.corp.tapes !== undefined, out: g.s.corp.out !== undefined }; })));
  }
  if (!quick) { const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(frames, '%04d.jpg'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-movflags', '+faststart', path.join(out, `tapes-${lang}.mp4`)], { encoding: 'utf8' }); if (r.status) console.log(r.stderr); }
  fs.rmSync(frames, { recursive: true });
  if (errs.length) { console.log('ERRORS', errs.slice(0, 5).join('\n')); process.exitCode = 1; }
  await b.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
