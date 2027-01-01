// Plays a scene in the real game and records what it sounds like (decision 326): a WAV, a film with that sound, and how loud each
// second is on the left and on the right. The page's clock is stepped by hand and the game's audio runs in an
// OfflineAudioContext that waits for every frame, so a slow computer drops nothing and two builds can be compared.
// node listen.cjs <webDir> <outDir> [scene] [name] [film: 1|0] [lang] [only]
// only: all, music, sound (all but the music), or one layer of it: far (traffic too), steps, voice, breath, lid, rain, splash, doors, need (who plays in the music when
// you are hungry, thirsty or tired), fx (all other effects).
// The scenes table1 to table3 play every effect of the game one after the other and say how loud each is (decision 353): its loudest
// 0.4 s (LUFS), and the same between 2 and 6 kHz, where sound hurts. Run them after you add or change an effect.
// NATIVE=1: mixed as on iOS and Android, which have no compressor.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const serve = require('./serve.cjs');
const [dir, out, scene = 'container', name = scene, film = '1', lang = 'en', only = 'all'] = process.argv.slice(2);
const FPS = 30, EVERY = 2, W = 390, H = 700, RATE = 44100;

/** The scenes `table1` to `table3`: every effect the game has, one after the other in a standing, dry street without music, and how loud each is. */
/** How long each gets before the next one starts: none may ring into another's turn (seconds). */
const turn = (what) => (/^flatline/.test(what) ? 12 : /^(subway|alarm\(\)|triumph|star)/.test(what) ? 7 : 4.2), NEAR = `{ gain: 0.7, pan: 0.3, dull: 0, far: 0.2 }`;
const TABLE = (() => {
  const src = fs.readFileSync(path.join(__dirname, '../../../src/survival/audio.ts'), 'utf8'), fx = src.slice(src.indexOf('const FX = {'), src.indexOf('} satisfies Record<string, Shot[]>'));
  return [
    ...[...fx.matchAll(/(?:^|, |\s)(\w+): \[/g)].map((m) => [m[1], `sfx('${m[1]}')`]),
    ...['boom()', 'tick()', 'glitch()', 'alarm()', 'heartbeat()', 'torchClick()', 'warnSting()', 'smokeBomb()', 'whoosh(1)', 'whoosh(2)', 'sting()', 'fanfare()', 'levelUp()', 'epicDrop(true)', 'chime()', 'pickup(3)', 'relief()', 'squelch()', 'radar()', 'clock()', 'slam()', 'star(1)', 'star(3)', 'triumph()', 'flatline()', 'lid("up")', 'lid("down")', 'breath("out")', "step('street')"].map((f) => [f, f]),
    ['hunter step', `footfall({ boots: true, run: false, ground: 'street', place: ${NEAR} })`], ['hunter runs', `footfall({ boots: true, run: true, ground: 'street', place: ${NEAR} })`], ['shoes', `footfall({ boots: false, run: false, ground: 'street', place: ${NEAR} })`],
    ...['car', 'van', 'bike'].map((k) => [`${k} passes`, `pass({ id: 1, kind: '${k}', place: ${NEAR} })`]), ['a horn there', `honk(${NEAR})`], ['car splash', `carSplash({ id: 1, kind: 'car', place: ${NEAR} })`], ['their car drives', `engine(${NEAR})`], ['their car stops', `engine(null) || X.snd.pullUp?.(${NEAR})`], ['drone', `hover(-1, ${NEAR}, 1)`], ['drone beeps', `chirp(${NEAR})`],
    ['someone talks', `speak({ text: 'Have you seen the news?', who: { voice: 'nova', rate: 1 }, mood: 'flat', place: ${NEAR} })`], ['hunter shouts', `speak({ text: 'Over there!', who: { voice: 'onyx', rate: 1 }, mood: 'alert', place: ${NEAR} })`],
  ];
})();
const PART = Math.ceil(TABLE.length / 3);

/** Runs in the page before the game: a clock that can be stepped, and an audio context that is stepped with it. */
const shim = ([RATE, native, takes, solo]) => {
  const real = { now: performance.now.bind(performance), raf: requestAnimationFrame.bind(window), caf: cancelAnimationFrame.bind(window), st: setTimeout.bind(window), ct: clearTimeout.bind(window), si: setInterval.bind(window), ci: clearInterval.bind(window) };
  let held = false, now = 0, id = 1e7, frames = new Map();
  const timers = new Map();
  performance.now = () => (held ? now : real.now());
  window.requestAnimationFrame = (f) => { if (!held) return real.raf(() => (held ? frames.set(++id, f) : f(performance.now()))); frames.set(++id, f); return id; };
  window.cancelAnimationFrame = (k) => { if (!frames.delete(k)) real.caf(k); };
  window.setTimeout = (f, ms = 0, ...a) => { if (!held || typeof f !== 'function') return real.st(f, ms, ...a); timers.set(++id, { at: now + ms, f: () => f(...a) }); return id; };
  window.clearTimeout = window.clearInterval = (k) => { if (!timers.delete(k)) { real.ct(k); real.ci(k); } };
  window.setInterval = (f, ms = 0, ...a) => { if (!held) return real.si(f, ms, ...a); timers.set(++id, { at: now + ms, every: Math.max(1, ms), f: () => f(...a) }); return id; };
  // One layer by itself: whoever isn't in it never starts. A sound is known by the sheet it is cut from (`takes`: what stands on it, in order).
  const LAYER = { boots: 'steps', grass: 'steps', shoes: 'steps', tile: 'steps', keys: 'steps', splash: 'splash', carSplash: 'splash', corpEngine: 'far', homeOpen: 'doors', homeShut: 'doors', shopChime: 'doors', slide: 'doors', woodDoor: 'doors', woodShut: 'doors', glassDoor: 'doors', heavyDoor: 'doors', metalShut: 'doors', lidUp: 'lid', lidDown: 'lid', cloth: 'lid', breathIn: 'breath', breathOut: 'breath', radio: 'voice', carPass: 'far', vanPass: 'far', bikePass: 'far', horn: 'far', carDoor: 'far', metroFar: 'far', wetTyres: 'far', rainStreet: 'rain', rainPane: 'rain', rainLid: 'rain', need: 'need' };
  let cutting = [];
  const layers = new WeakMap(), files = new WeakMap(), sheets = new WeakMap(), P = BaseAudioContext.prototype, make = P.createBuffer, decode = P.decodeAudioData, get = window.fetch.bind(window), samples = AudioBuffer.prototype.getChannelData;
  window.fetch = async (...a) => { const got = await get(...a), whole = got.arrayBuffer.bind(got); got.arrayBuffer = async () => { const x = await whole(); files.set(x, /\b(foley|cues|voices|hungry|thirsty|tired)\b/.exec(got.url)?.[1]); return x; }; return got; };
  P.decodeAudioData = async function (x) { const name = files.get(x), b = await decode.call(this, x); if (name === 'voices') layers.set(b, 'voice'); else if (name) sheets.set(b, name); return b; };
  AudioBuffer.prototype.getChannelData = function (ch) { if (ch === 0) cutting = sheets.has(this) ? [...takes[sheets.get(this)]] : []; return samples.call(this, ch); };
  P.createBuffer = function (ch, n, sr) { const b = make.call(this, ch, n, sr); if (cutting.length) layers.set(b, LAYER[cutting.shift()] ?? 'fx'); return b; };
  for (const N of [OscillatorNode, AudioBufferSourceNode]) {
    const start = N.prototype.start;
    N.prototype.start = function (at = 0, ...a) {
      if (!solo || ((this.buffer && layers.get(this.buffer)) ?? 'fx') === solo) return start.call(this, at, ...a);
      this.stop = () => {};
    };
  }
  const breathe = () => new Promise((ok) => real.st(ok, 0));
  window.AudioContext = class extends OfflineAudioContext {
    constructor() { super(2, Math.round(RATE * window.__secs), RATE); window.__ctx = this; }
    get state() { return 'running'; }
    resume() { return Promise.resolve(); }
    suspend(t) { return t === undefined ? Promise.resolve() : super.suspend(t); }
    go() { return super.resume(); }
    createDynamicsCompressor() { if (!native) return super.createDynamicsCompressor(); const g = super.createGain(), none = {}; g.gain.value = 1.25; return Object.assign(g, { threshold: none, ratio: none, attack: none, release: none }); }
  };
  window.__listen = {
    hold() { now = real.now(); held = true; },
    wait: (ms) => new Promise((ok) => real.st(ok, ms)),
    /** Plays the whole length: `each(second)` before every frame, `shot(n)` right after it. */
    async play(fps, each, shot) {
      const c = window.__ctx, step = 1 / fps, n = Math.floor(window.__secs * fps) - 1;
      let stop = c.suspend(step);
      const done = c.startRendering();
      for (let k = 1; k <= n; k++) {
        await stop;
        const till = now + 1000 * step;
        for (;;) {
          let next = null;
          for (const [i, q] of timers) if (q.at <= till && (!next || q.at < next[1].at)) next = [i, q];
          if (!next) break;
          const [i, q] = next;
          now = Math.max(now, q.at);
          if (q.every) q.at += q.every; else timers.delete(i);
          q.f();
        }
        now = till;
        each(k * step);
        const due = frames; frames = new Map();
        for (const f of due.values()) f(now);
        await shot(k);
        await breathe();
        if (k < n) stop = c.suspend((k + 1) * step);
        c.go();
      }
      return done;
    },
  };
};

/** The scenes. `cues`: at a second, do something; `s` the sim, `g` the game, `at` the dumpster, `X` helpers. */
const SCENES = {
  // The owner's scene: you hide at night and only hear. One hunter walks their round from left to right, close by; one comes from the right, searches, and gives up.
  container: { secs: 50, hour: 1, cues: [
    [0.3, (X) => X.climbIn()],
    [5, (X) => X.walk(0, [-21, 21], [21, -21])],
    [22, (X) => X.search(1, [17, -17], [6, -2])],
    [27, (X) => X.look(1, [-6, 6])], [31, (X) => X.look(1, [2, 4])], [35, (X) => X.look(1, [5, -4])],
    [39, (X) => X.leave(1, [20, -20])],
  ] },
  // By day in the street: people talk to you from both sides, a hunter passes, you walk on.
  street: { secs: 26, hour: 13, cues: [
    [1, (X) => X.talk(0, -4, 4, 'Sure, take this sandwich!')], [5, (X) => X.talk(1, 5, -4, 'Have you seen the news?')], [9, (X) => X.talk(0, -4, 4, '😤 Leave me alone, I am working.')],
    [10, (X) => X.walk(0, [-14, 16], [16, -14])], [18, (X) => X.stroll()],
  ] },
  // What your own hands do, in the same street with its music: hacking, dialing, smoke, eating, drinking, and then somebody spots you.
  hands: { secs: 26, hour: 13, cues: [
    [2, (X) => X.snd.sfx('joker')], [6, (X) => X.snd.sfx('phone')], [10, (X) => X.snd.smokeBomb()], [14, (X) => X.snd.sfx('eat')], [16, (X) => X.snd.sfx('rummage')], [18, (X) => X.snd.sfx('drink')], [22, (X) => X.snd.sting()],
  ] },
  // The hunters' black car comes from the next district and pulls up near you: in the street, and heard from a dumpster.
  blackcar: { secs: 30, hour: 20, hq: 2, cues: [[0.1, (X) => X.car()]] },
  blackcarlid: { secs: 30, hour: 20, hq: 2, cues: [[0.1, (X) => X.car(true)]] },
  // Doors other people go through: somebody leaves their house and somebody comes home, next to you and next to your dumpster.
  doors: { secs: 14, hour: 13, cues: [[0.1, (X) => X.home()], [2, (X) => X.through('out')], [8, (X) => X.through('in')]] },
  doorslid: { secs: 14, hour: 13, cues: [[0.1, (X) => X.home(true)], [4, (X) => X.through('out')], [9, (X) => X.through('in')]] },
  // You walk about in a room, and a hunter comes in at the door: a small shop, a laundromat, a high hall.
  shopdoor: { secs: 16, hour: 13, cues: [[0.1, (X) => X.roomOf(['shop', 'cornerShop', 'cafe', 'cafeIn', 'bakery', 'boutique'])], [1, (X) => X.about()], [6, (X) => X.comesIn(0)]] },
  barewalls: { secs: 16, hour: 13, cues: [[0.1, (X) => X.roomOf(['laundromat', 'arcade', 'shelter', 'soupKitchen', 'club'])], [1, (X) => X.about()], [6, (X) => X.comesIn(0)]] },
  highhall: { secs: 16, hour: 13, cues: [[0.1, (X) => X.roomOf(['ticketHall', 'library', 'lectureHall', 'courthouse', 'foodHall'])], [1, (X) => X.about()], [6, (X) => X.comesIn(0)]] },
  // What you need most has a player in the music: you get hungry by day and eat, thirsty in the evening and drink, tired at night until a hunter comes.
  hungry: { secs: 34, hour: 13, cues: [[1, (X) => X.need('hunger', 20)], [12, (X) => X.need('hunger', 2)], [28, (X) => { X.need(); X.snd.sfx('eat'); }]] },
  thirsty: { secs: 34, hour: 20, cues: [[1, (X) => X.need('thirst', 20)], [12, (X) => X.need('thirst', 2)], [28, (X) => { X.need(); X.snd.sfx('drink'); }]] },
  tired: { secs: 30, hour: 1, cues: [[1, (X) => X.need('energy', 20)], [12, (X) => X.need('energy', 2)], [22.6, (X) => X.stroll([-90, 60])], [23, (X) => X.hunt(0, [12, 14])]] },
  hungrylid: { secs: 34, hour: 1, cues: [[0.3, (X) => X.climbIn()], [1, (X) => X.need('hunger', 2)]] },
  // A hunter runs after you, shouting.
  chase: { secs: 20, hour: 20, cues: [[0.3, (X) => X.stroll([-90, 60])], [4, (X) => X.hunt(0, [12, 14])]] },
  // A shower on the third day (render.ts `weatherAt`): you walk in it, a hunter passes, you climb into a dumpster and they come by again.
  rain: { secs: 34, day: 2, hour: 15.6, cues: [
    [1, (X) => X.stroll([-22, 22])], [6, (X) => X.walk(0, [-14, 16], [16, -14])], [14, (X) => X.climbIn()], [23, (X) => X.walk(1, [-16, 14], [16, -14])],
  ] },
  // The same shower from the street into a room.
  shower: { secs: 14, day: 2, hour: 15.6, cues: [[0.1, (X) => X.indoors(false)], [3, (X) => X.indoors(true)]] },
  // Nothing happens: what each time of day sounds like by itself.
  dawn: { secs: 24, hour: 6, cues: [] }, day: { secs: 24, hour: 13, cues: [] }, evening: { secs: 24, hour: 20, cues: [] }, night: { secs: 24, hour: 1, cues: [] },
};

for (const n of [1, 2, 3]) {
  let t = 1;
  const part = TABLE.slice((n - 1) * PART, n * PART).map(([what, f]) => { const from = t; t += turn(what); return { what, f, from, to: t }; });
  SCENES[`table${n}`] = { secs: t + 1, hour: 13, table: part, cues: [[0.05, '(X) => X.still()'], ...part.map((p) => [p.from, `(X) => X.snd.${p.f.split('(')[0]} && X.snd.${p.f}`])] };
}
(async () => {
  const S = SCENES[scene];
  if (!S) throw new Error(`no scene "${scene}": ${Object.keys(SCENES).join(', ')}`);
  fs.mkdirSync(out, { recursive: true });
  const srv = await serve(dir), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  const sheet = fs.readFileSync(path.join(__dirname, '../../../src/survival/soundSheet.ts'), 'utf8');
  const on = (name) => [...sheet.split(`export const ${name} = {`)[1].split('\n}')[0].matchAll(/^  (\w+): (\[\[.*\]\]),$/gm)].flatMap(([, k, v]) => JSON.parse(v).map(() => k)), takes = { foley: on('SHEET'), cues: on('CUES'), hungry: ['need'], thirsty: ['need'], tired: ['need'] };
  const solo = ['all', 'music', 'sound'].includes(only) ? null : only;
  await ctx.addInitScript(shim, [RATE, process.env.NATIVE === '1' || !!solo, takes, solo]);
  await ctx.addInitScript(([l, only]) => { try { localStorage.setItem('survive.settings', JSON.stringify({ controls: 'tap', lang: l })); if (only === 'sound') localStorage.setItem('survive.music', '0'); if (only === 'music') localStorage.setItem('survive.sound', '0'); } catch { /* private mode */ } }, [lang, solo === 'need' ? 'music' : solo ? 'sound' : only]);
  const p = await ctx.newPage(), errs = [], G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms);
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (m.type() === 'log' && /^listen:/.test(m.text())) console.log(m.text()); });
  await p.goto(srv.url);
  await p.waitForFunction(() => window.__game, null, { timeout: 30000 });
  await wait(1000);
  // Straight to a run in the same city every time.
  await p.waitForFunction(() => { const g = window.__game; if (g.screen === 'title') g.introDone(); g.skipLineup(); g.closeControls(); g.breakoutSkip(); return g.screen === 'none' && !g.breakout && g.started; }, null, { timeout: 30000, polling: 400 });
  await G((hq) => { const g = window.__game; g.skipTips(); g.closeControls(); g.tipsOff = true; g.clk.seed = () => 4242; g.runSeed = 4242; g.setup = { run: 1, keys: ['oldtown', 'downtown', 'harbor', 'riverside'], mirror: false, start: 1, perks: [], nemesis: null, nemesisAt: 1, contacts: [], hq }; g.loadRun(4242, g.setup); g.started = true; g.screen = 'none'; g.emit(); }, S.hq);
  await wait(600);
  await G(() => { const g = window.__game; g.introDone(); g.skipLineup(); g.breakoutSkip(); g.skipTips(); g.closeControls(); g.tipsOff = true; });
  await wait(1500);
  await G(([hour, day]) => {
    const g = window.__game, s = g.s, r = s.runner, grid = window.__city[s.d].grid, rows = grid.rows;
    let best = null;
    for (let y = 2; y < rows.length - 2; y++) for (let x = 2; x < rows[0].length - 2; x++) {
      if (rows[y][x] !== 'b') continue;
      const at = { x: x * 8 + 4, y: y * 8 + 4 }, open = [[-18, 18], [18, -18], [2, 8]].filter(([dx, dy]) => { const q = grid.nearestWalkable({ x: at.x + dx, y: at.y + dy }); return Math.hypot(q.x - at.x - dx, q.y - at.y - dy) < 6; }).length, d = Math.hypot(at.x - r.pos.x, at.y - r.pos.y);
      if (!best || open - d / 200 > best.k) best = { at, k: open - d / 200 };
    }
    const at = best.at, D = (Math.floor(s.t / 1440) + day) * 1440, near = (dx, dy) => grid.nearestWalkable({ x: at.x + dx, y: at.y + dy });
    s.t = D + hour * 60; s.leads = []; s.rivals = []; g.zoom = 0; g.setSpeed(1);
    r.pos = near(3, 9); r.path = []; r.queue = []; r.hiding = false;
    g.view.cam = { x: r.pos.x / 8, y: r.pos.y / 8 };
    const away = (h) => { h.pos = { x: 2, y: 2 }; h.path = []; h.mode = 'patrol'; h.target = null; h.blindUntil = 1e9; h.suspicion = 0; };
    const cast = s.hunters.filter((h) => h.district === s.d); while (cast.length < 2) { const h = s.hunters.find((x) => !cast.includes(x)); h.district = s.d; cast.push(h); }
    cast.length = 2; const on = new Set();
    window.__X = {
      /** Every frame: nobody but the cast, no pings, no needs, no tips, no level-ups (a jump by days earns some). */
      keep() { if (s.rpg) s.rpg.picks = 0; s.ping.next = s.t + 500; r.needs.thirst = r.needs.hunger = r.needs.energy = 85; if (window.__need) r.needs[window.__need[0]] = window.__need[1]; if (s.result && !window.__over) { window.__over = true; console.log(`listen: THE RUN ENDED ${s.result.text}`); } g.tip = null; g.lvl = null; g.dayCard = null; g.dayPending = null; for (const h of s.hunters) { h.blindUntil = on.has(h.id) && h.live ? 0 : 1e9; if (!on.has(h.id)) away(h); } },
      need(...low) { window.__need = low.length ? low : null; },
      /** Nobody moves, and nothing sounds by itself. */
      still() { g.setSpeed(0); g.cues.farAt = g.cues.nextCooAt = 1e12; g.cues.snd = { ...g.cues.snd, engine() {} }; }, snd: g.cues.snd,
      /** Local `i` says something from that side of you. */
      talk(i, dx, dy, say) { const n = s.npcs[i]; n.pos = grid.nearestWalkable({ x: r.pos.x + dx, y: r.pos.y + dy }); n.path = []; s.toasts.push({ t: s.t, text: '', who: { kind: 'npc', id: n.id }, say }); },
      /** The hunters' car is on its way to a parking place, and you stand near it, by the dumpster next to it or in that. */
      car(hide) {
        const c = s.corp, tr = s.traffic, bins = rows.flatMap((q, y) => [...q].map((k, x) => (k === 'b' ? { x: x * 8 + 4, y: y * 8 + 4 } : null))).filter(Boolean), far = (v, b) => Math.hypot(v.pos.x - b.x, v.pos.y - b.y);
        const [spot, bin] = tr.cars.filter((v) => v.kind !== 'corp' && v.stopUntil !== undefined).flatMap((v) => bins.map((b) => [v, b])).sort((a, b) => far(...a) - far(...b))[0];
        r.pos = grid.nearestWalkable({ x: (spot.pos.x + bin.x * 2) / 3, y: (spot.pos.y + bin.y * 2) / 3 }); r.path = []; g.view.cam = { x: r.pos.x / 8, y: r.pos.y / 8 };
        if (hide) r.queue = [{ kind: 'spot', spot: 'bin', verb: 'hide', at: bin }];
        c.breakAt = c.round = 1e12; c.brief = undefined; c.jobs = []; tr.cars = tr.cars.filter((v) => v.kind !== 'corp');
        Object.assign(c.car, { d: s.d, to: s.d, from: (s.d + 1) % 4, leg: 'in', until: s.t, run: false, job: null, aboard: [], goal: { pos: { ...spot.pos }, dir: spot.dir, cell: { x: Math.floor(spot.pos.x / 8), y: Math.floor(spot.pos.y / 8) } } });
      },
      climbIn() { r.queue = [{ kind: 'spot', spot: 'bin', verb: 'hide', at }]; },
      /** You stand near somebody's front door, or lie in the dumpster nearest to one. */
      home(hide) {
        const bins = rows.flatMap((q, y) => [...q].map((k, x) => (k === 'b' ? { x: x * 8 + 4, y: y * 8 + 4 } : null))).filter(Boolean), far = (n, b) => Math.hypot(n.home.x - b.x, n.home.y - b.y);
        const [n, bin] = s.npcs.filter((q) => !q.staff).flatMap((q) => bins.map((b) => [q, b])).sort((a, b) => far(...a) - far(...b))[0];
        window.__n = n; r.pos = grid.nearestWalkable(hide ? { x: bin.x + 3, y: bin.y + 5 } : { x: n.home.x + 5, y: n.home.y + 5 }); r.path = []; g.view.cam = { x: r.pos.x / 8, y: r.pos.y / 8 };
        if (hide) r.queue = [{ kind: 'spot', spot: 'bin', verb: 'hide', at: bin }];
      },
      through(way) { const n = window.__n; n.pos = { ...n.home }; n.path = []; n.through = { t: s.t, way, at: { ...n.home } }; },
      /** Into the first room of one of these kinds. */
      roomOf(kinds) {
        const D = window.__city[s.d], i = [...(D.places ?? [])].find(([, k]) => kinds.includes(k))?.[0]; if (i === undefined) throw new Error(`no ${kinds} here: ${[...new Set((D.places ?? new Map()).values())]}`);
        const c = { x: (i % rows[0].length) * 8 + 4, y: Math.floor(i / rows[0].length) * 8 + 4 }; window.__room = c; r.pos = grid.nearestWalkable(c); r.path = []; g.view.cam = { x: r.pos.x / 8, y: r.pos.y / 8 };
      },
      about() { const c = window.__room; r.queue = [[2, 2], [-2, -1], [2, -2], [-1, 2]].map(([x, y]) => ({ kind: 'walk', to: grid.nearestWalkable({ x: c.x + x, y: c.y + y }) })); },
      comesIn(i) { const h = cast[i], c = window.__room, all = [[14, 0], [0, 14], [-14, 0], [0, -14]].map(([x, y]) => grid.nearestWalkable({ x: c.x + x, y: c.y + y })).map((p) => [p, grid.path(p, r.pos)]).filter(([, q]) => q.length).sort((a, b) => a[1].length - b[1].length); on.add(h.id); h.pos = all[0][0]; h.mode = 'patrol'; h.path = all[0][1]; },
      /** Out in front of the nearest room, and then into it. */
      indoors(go) { const c = rows.flatMap((q, y) => [...q].map((k, x) => ('icly'.includes(k) ? { x: x * 8 + 4, y: y * 8 + 4 } : null))).filter(Boolean).sort((a, b) => Math.hypot(a.x - at.x, a.y - at.y) - Math.hypot(b.x - at.x, b.y - at.y))[0], path = grid.path(near(0, 9), grid.nearestWalkable(c)); if (go) r.queue = [{ kind: 'walk', to: grid.nearestWalkable(c) }]; else r.pos = path[Math.max(0, path.length - 22)]; r.path = []; },
      stroll(to = [-34, 34]) { r.queue = [{ kind: 'walk', to: near(...to) }]; r.path = []; },
      walk(i, from, to) { const h = cast[i]; on.add(h.id); h.mode = 'patrol'; h.pos = near(...from); h.path = grid.path(h.pos, near(...to)); },
      /** Looks around there, then somewhere else. */
      look(i, to) { const h = cast[i]; h.mode = 'investigate'; h.target = near(...to); h.path = grid.path(h.pos, h.target); h.giveUpAt = s.t + 60; },
      search(i, from, to) { const h = cast[i]; on.add(h.id); h.pos = near(...from); h.mode = 'investigate'; h.target = near(...to); h.path = grid.path(h.pos, h.target); h.giveUpAt = s.t + 60; },
      leave(i, to) { const h = cast[i]; h.mode = 'patrol'; h.target = null; h.path = grid.path(h.pos, near(...to)); },
      hunt(i, from) { const h = cast[i]; on.add(h.id); h.pos = near(...from); h.live = true; h.mode = 'chase'; h.suspicion = 100; h.target = { ...r.pos }; h.chaseUntil = s.t + 200; },
      state: () => ({ t: Math.round(s.t % 1440), ...((v) => (v ? { car: [v.pos.x - r.pos.x | 0, v.pos.y - r.pos.y | 0, v.stopUntil === undefined ? 'drives' : 'stands'].join() } : {}))(s.traffic?.cars.find((q) => q.kind === 'corp')), ...(g.paused() ? { paused: g.screen } : {}), hiding: r.hiding, me: [r.pos.x | 0, r.pos.y | 0], hunters: cast.filter((h) => on.has(h.id)).map((h) => `${h.mode} ${(h.pos.x - r.pos.x) | 0},${(h.pos.y - r.pos.y) | 0}`), say: (g.cues?.bubbles ?? []).filter((x) => x.at > performance.now() - 1000).map((x) => x.say) }),
    };
    for (const h of s.hunters) away(h);
  }, [S.hour, S.day ?? 0]);
  await wait(600);
  const frames = fs.mkdtempSync(path.join(require('os').tmpdir(), 'listen-'));
  await p.exposeFunction('__frame', (n, data) => fs.writeFileSync(path.join(frames, `${String(n).padStart(5, '0')}.jpg`), Buffer.from(data.slice(23), 'base64')));
  const wav = await G(async ([secs, cues, FPS, EVERY, film]) => {
    const L = window.__listen, X = window.__X, todo = cues.map(([t, f]) => [t, (0, eval)(`(${f})`)]);
    window.__secs = secs;
    L.hold(); window.__game.toggleMusic(); window.__game.toggleMusic(); // the first call of either turns the sound on, as a tap does
    await L.wait(1500); // the recordings load
    const cv = document.createElement('canvas'), game = [...document.querySelectorAll('canvas')];
    cv.width = innerWidth; cv.height = innerHeight; const c = cv.getContext('2d');
    let second = 0, frame = 0;
    // The city is drawn only for the frames that are filmed (twice a second without a film: the legs' stride comes from there).
    const g = window.__game, due = g.worldDue.bind(g), t0 = Date.now();
    g.worldDue = (now) => frame % (film ? EVERY : FPS / 2) === 0 && due(now);
    const buf = await L.play(FPS, (t) => {
      frame = Math.round(t * FPS); X.keep();
      while (todo.length && t >= todo[0][0]) todo.shift()[1](X);
      if (t >= second) { console.log(`listen: ${second}s ${JSON.stringify(X.state())} (${((Date.now() - t0) / 1000).toFixed(1)}s)`); second += 1; }
    }, async (k) => {
      if (!film || k % EVERY) return;
      c.fillStyle = '#10131c'; c.fillRect(0, 0, cv.width, cv.height);
      for (const x of game) { c.filter = x.style.filter || 'none'; c.drawImage(x, 0, 0, cv.width, cv.height); }
      await window.__frame(k / EVERY, cv.toDataURL('image/jpeg', 0.85));
    });
    const l = buf.getChannelData(0), r = buf.getChannelData(1), pcm = new Int16Array(l.length * 2), top = Math.max(1, l.reduce((a, x) => Math.max(a, Math.abs(x)), 0), r.reduce((a, x) => Math.max(a, Math.abs(x)), 0));
    for (let i = 0; i < l.length; i++) { pcm[i * 2] = Math.max(-1, Math.min(1, l[i])) * 32767; pcm[i * 2 + 1] = Math.max(-1, Math.min(1, r[i])) * 32767; }
    window.__pcm = new Uint8Array(pcm.buffer);
    return { bytes: window.__pcm.length, top };
  }, [S.secs, S.cues.map(([t, f]) => [t, f.toString()]), FPS, EVERY, film === '1']);
  const parts = [];
  for (let at = 0; at < wav.bytes; at += 3e6) parts.push(Buffer.from(await G(([a, z]) => { const u = window.__pcm.subarray(a, z); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); }, [at, at + 3e6]), 'base64'));
  await b.close(); srv.close();
  const pcm = Buffer.concat(parts), head = Buffer.alloc(44);
  head.write('RIFF', 0); head.writeUInt32LE(36 + pcm.length, 4); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(2, 22); head.writeUInt32LE(RATE, 24); head.writeUInt32LE(RATE * 4, 28); head.writeUInt16LE(4, 32); head.writeUInt16LE(16, 34); head.write('data', 36); head.writeUInt32LE(pcm.length, 40);
  const file = path.join(out, `${name}.wav`);
  fs.writeFileSync(file, Buffer.concat([head, pcm]));
  // How loud each second is, left and right (dB below full scale), and its highest peak.
  const db = (x) => (x ? (20 * Math.log10(x)).toFixed(0) : '-inf').padStart(5), rows = [];
  for (let s = 0; s < Math.floor(pcm.length / 4 / RATE); s++) { const sum = [0, 0]; let peak = 0; for (let i = s * RATE; i < (s + 1) * RATE; i++) for (const ch of [0, 1]) { const x = pcm.readInt16LE((i * 2 + ch) * 2) / 32768; sum[ch] += x ** 2; peak = Math.max(peak, Math.abs(x)); } rows.push(`${String(s).padStart(3)}s L${db(Math.sqrt(sum[0] / RATE))} R${db(Math.sqrt(sum[1] / RATE))} ^${db(peak)}`); }
  for (let i = 0; i < rows.length; i += 6) console.log(rows.slice(i, i + 6).join('  '));
  console.log(`peak ${wav.top > 1 ? `${wav.top.toFixed(2)} CLIPPED` : 'below full scale'}`);
  const lufs = spawnSync('ffmpeg', ['-hide_banner', '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' }).stderr ?? '';
  console.log((lufs.split('Summary:')[1] ?? 'ffmpeg not found: no loudness').replace(/\s+/g, ' ').trim());
  if (film === '1') { const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS / EVERY), '-i', path.join(frames, '%05d.jpg'), '-i', file, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '23', '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', path.join(out, `${name}.mp4`)], { encoding: 'utf8' }); if (r.status) console.log(r.stderr); }
  fs.rmSync(frames, { recursive: true });
  if (S.table) {
    // The loudest 400 ms of each (LUFS), over everything and over what hurts: 2 to 6 kHz.
    const loud = ['', 'highpass=f=2000,lowpass=f=6000,'].map((f) => [...(spawnSync('ffmpeg', ['-hide_banner', '-i', file, '-af', `${f}ebur128=metadata=1,ametadata=print:key=lavfi.r128.M:file=-`, '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1e8 }).stdout ?? '').matchAll(/pts_time:([\d.]+)\s+lavfi\.r128\.M=(-?[\d.]+|nan)/g)].map((m) => [Number(m[1]), Number(m[2])]));
    S.table.forEach(({ what, from, to }) => { const [all, sharp] = loud.map((x) => Math.max(-99, ...x.filter(([t, v]) => t > from && t < to && v === v).map((v) => v[1]))); console.log(`table ${what.padEnd(16)} ${all.toFixed(1).padStart(6)} ${sharp.toFixed(1).padStart(6)}`); });
  }
  if (errs.length) { console.log('errors', errs); process.exitCode = 1; }
})().catch((e) => { console.error(e); process.exit(1); });
