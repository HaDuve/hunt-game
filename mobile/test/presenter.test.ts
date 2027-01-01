// The presenter (presenter.ts) on a hand-built sim with a fake sound port, plus the new-day card's turn-taking in Game.
import { beforeEach, describe, expect, it } from 'vitest';
import { doorFx, lackOf, Presenter, SPOT_COOLDOWN_MS, SPOT_SIGN_MS, type PresenterHost, type SoundPort } from '../src/game/presenter';
import { NEED_RED } from '../src/game/pill';
import { CITY } from '../../src/survival/city';
import { Grid, SCALE } from '../../src/survival/world';
import type { PlaceKind } from '../../src/survival/places';
import type { Vehicle } from '../../src/survival/traffic';
import { contactsOf, dayGoals, DAY_GAP, RUNNER_TALL, besideCard, clearOfCard } from '../src/game/dayGoal';
import { BREAKOUT, CINE, DAY_CARD_MS, DEPLOY, Game, LEVEL_CALM_MS as LEVEL_CALM, Store, dayCardText } from '../src/game/game';
import { DAY, START, SURVIVE_DAYS, defaultSetup, newSim, type SimState } from '../../src/survival/sim';
import { setAudioPlatform } from '../../src/survival/audio';
import { setWeather } from '../../src/survival/render';

setAudioPlatform({ makeContext: () => null, load: () => null, save: () => {}, vibrate: () => {}, onHidden: () => {} });

/** A sound port that only writes down what it was asked to play. */
const recorder = () => {
  const calls: { name: string; args: unknown[] }[] = [];
  const port = new Proxy({}, { get: (_, name) => (...args: unknown[]) => { calls.push({ name: String(name), args }); } }) as SoundPort;
  return { port, calls, names: () => calls.map((c) => c.name), last: (n: string) => [...calls].reverse().find((c) => c.name === n) };
};

/** A presenter on a fresh sim: the host is a plain object, timers wait in `timers` until `run(now)`. */
const setup = (seed = 424242) => {
  const s: SimState = newSim(seed);
  const timers: { at: number; f: () => void }[] = [];
  let now = 0, id = 1, paused = false, stops = 0;
  const host: PresenterHost & { paused(): boolean } = {
    s, started: true, cine: null, speed: 1, logOpen: false,
    view: { w: 390, h: 844, tw: 64, cam: { x: 0, y: 0 }, cy: 0, top: 0, bottom: 1 },
    flags: { chased: false, starving: false },
    paused: () => paused, later: (f, ms) => { timers.push({ at: now + ms, f }); }, emit: () => {}, moment: () => { stops++; }, nextId: () => id++,
    levelUp: () => true,
  };
  const snd = recorder();
  const p = new Presenter(host, snd.port);
  return {
    s, p, snd, host,
    pause: (v: boolean) => { paused = v; },
    /** Whether fast forward was told to stop since the last time you asked. */
    stopped: () => { const n = stops; stops = 0; return n > 0; },
    /** Moves the clock to `t`, firing timers on the way. */
    at: (t: number) => { now = t; for (const x of timers.filter((x) => x.at <= t)) { timers.splice(timers.indexOf(x), 1); x.f(); } return t; },
  };
};

describe('the "Spotted! Run!" sign has a cooldown (decision 292)', () => {
  /** Spotted at `t`: whether the sign came up, and what was heard. */
  const spotting = () => {
    const k = setup();
    return { ...k, spot: (t: number) => { const id = k.p.alertbar, n = k.snd.calls.length; k.p.runLane(k.at(t)); k.p.spotted(); return { sign: k.p.alertbar !== id, heard: k.snd.names().slice(n) }; } };
  };
  const full = { sign: true, heard: ['sting', 'buzz'] }, quiet = { sign: false, heard: [] };
  it('repeats neither sign, sound nor buzz within it, and counts from the last sign shown', () => {
    const { spot } = spotting();
    expect(spot(1000)).toEqual(full);
    expect(spot(4000)).toEqual(quiet);
    expect(spot(1000 + SPOT_COOLDOWN_MS - 1)).toEqual(quiet);
    expect(spot(1000 + SPOT_COOLDOWN_MS)).toEqual(full);
  });
  it('without a sign the action pill and the short words have nothing to wait for', () => {
    const { p, spot } = spotting();
    spot(1000);
    expect(p.signUp(1000 + SPOT_SIGN_MS - 1)).toBe(true); expect(p.signUp(1000 + SPOT_SIGN_MS)).toBe(false);
    p.runLane(1100); spot(5000); p.runLane(5100);
    expect(p.signUp(5100)).toBe(false); expect(p.lane.quietUntil).toBeLessThan(5000);
  });
  it('waits behind an open menu, and a new run starts without it', () => {
    const { p, spot } = spotting();
    spot(1000); p.hold(5000);
    expect(spot(1000 + SPOT_COOLDOWN_MS)).toEqual(quiet);
    p.reset();
    expect(spot(1100 + SPOT_COOLDOWN_MS)).toEqual(full);
  });
});

describe('headline beats the game raises carry their meaning (#51)', () => {
  /** Director primed on the sim as it is. */
  const running = () => { const k = setup(); k.p.director(k.at(100)); return k; };
  it('day rollover queues the new-day card, not a beat', () => {
    const { s, p, at } = running();
    s.t = (Math.floor(s.t / DAY) + 1) * DAY + 1;
    p.director(at(200));
    expect(p.beat).toBeNull();
    expect(p.dayPending).toBe(Math.floor(s.t / DAY) + 1);
    p.openDayCard(at(300));
    expect(p.dayCard?.title).toBe(`DAY ${Math.floor(s.t / DAY) + 1}/${SURVIVE_DAYS}`);
  });
  it('every metro stop sounds, the train rolls in between, and your own stop is its two notes', () => {
    const { s, p, snd, at, pause } = running(), heard = () => snd.calls.filter((c) => c.name === 'sfx').map((c) => c.args[0]).filter((x) => ['subway', 'rails', 'station'].includes(x as string));
    s.travel = { mode: 'subway', from: s.d, to: 1, depart: s.t, arrive: s.t + 24, at: { x: 1, y: 1 }, loop: { order: [1, 2, s.d], i: 0, passed: 0, start: s.d } };
    p.director(at(200)); expect(heard()).toEqual(['subway']);
    p.director(at(1000)); expect(heard()).toEqual(['subway']);
    pause(true); p.director(at(2600)); expect(heard()).toEqual(['subway']); pause(false);
    p.director(at(2700)); expect(heard()).toEqual(['subway', 'rails']);
    s.travel.loop!.passed = 1; p.director(at(3000)); expect(heard()).toEqual(['subway', 'rails', 'subway']);
    s.travel = null; p.director(at(3300)); expect(heard()).toEqual(['subway', 'rails', 'subway', 'station']);
  });
  it('a shard pickup is info, with a chime and a hit-stop', () => {
    const { s, p, snd, at } = running();
    s.runner.clues += 1;
    p.director(at(200));
    expect(p.beat?.kind).toBe('clue'); expect(p.beat?.meaning).toBe('info');
    expect(snd.names()).toContain('chime');
    expect(p.hitStopUntil).toBeGreaterThan(200);
  });
  it('wanted rising is a blow for every star and a star on the console, never a card or a flash over the street', () => {
    const { s, p, snd, at } = running();
    s.wanted += 1;
    p.director(at(200)); p.spotted();
    expect(p.beat).toBeNull(); expect(p.fx).toBeNull();
    expect(snd.calls.filter((c) => c.name === 'star').map((c) => c.args[0])).toEqual([s.wanted]);
  });
  it('losing them is good', () => {
    const { s, p, at } = running();
    s.log.push({ t: s.t, d: s.d, kind: 'escaped', text: 'lost them', mins: 3 });
    p.director(at(200));
    expect(p.beat?.kind).toBe('lost'); expect(p.beat?.meaning).toBe('good');
  });
  it('the escape card says the grade, its XP and the minutes, and nothing repeats beside it', () => {
    const { s, p, at } = running();
    s.log.push({ t: s.t, d: s.d, kind: 'escaped', text: 'lost them', mins: 33, near: 4, grade: 1 } as never);
    const n = Math.max(0, ...s.rpg!.fx.map((e) => e.n));
    s.rpg!.fx.push({ n: n + 1, kind: 'grade', v: 55, text: 'B' }, { n: n + 2, kind: 'level', v: 2 });
    p.director(at(200));
    expect(p.beat).toMatchObject({ kicker: 'Grade B +55', title: 'LOST THEM', sub: '33 min on the run' });
    expect(p.pops).toEqual([]);
  });
  it('a rival being caught is info', () => {
    const { s, p, at } = running();
    s.log.push({ t: s.t, d: s.d, kind: 'rival', text: 'Kai got caught' });
    p.director(at(200));
    expect(p.beat?.kind).toBe('rival'); expect(p.beat?.meaning).toBe('info');
  });
  it('a beat raised under the day card waits for it to go', () => {
    const { s, p, at } = running();
    s.t = (Math.floor(s.t / DAY) + 1) * DAY + 1;
    p.director(at(200)); p.openDayCard(at(200));
    s.runner.clues += 1; p.director(at(300));
    expect(p.beat).toBeNull();
    p.runDayCard(at(200 + DAY_CARD_MS));
    expect(p.dayCard).toBeNull(); expect(p.beat).toMatchObject({ kind: 'clue' });
  });
  it('a new run starts clean', () => {
    const { s, p, at } = running();
    s.runner.clues += 1; p.director(at(200));
    p.say({ kind: 'npc', id: 1 }, 'Hi', 200);
    p.reset();
    expect([p.beat, p.dayCard, p.dayPending, p.radio, p.fx]).toEqual([null, null, null, null, null]);
    expect(p.bubbles).toEqual([]); expect(p.pops).toEqual([]);
  });
});

describe('radio flash (#61)', () => {
  it('a hunter radio line flashes for a moment, then clears; a plain line does not', () => {
    const { s, p, snd, at } = setup();
    p.say({ kind: 'npc', id: 1 }, 'Hello there', at(1000));
    expect(p.radio).toBeNull();
    // Only with the 📻 scanner hack (or tapped radios) does the hero hear it (owner's QA round).
    s.buffs = { scanner: s.t + 240 };
    const hu = s.hunters.find((x) => x.id === 1)!;
    hu.district = s.d; hu.pos = { ...s.runner.pos };
    p.say({ kind: 'hunter', id: 1 }, '📻 Hoodie on the run!', 1000);
    expect(p.radio?.text).toBe('Hoodie on the run!');
    expect(p.radio?.call).toBe(`${hu.name.toUpperCase()}-02`);
    expect(p.bubbles.find((b) => b.who.kind === 'hunter')?.at).toBe(1000);
    // In earshot: a squelch and a light tick.
    expect(snd.names()).toContain('squelch');
    at(3600);
    expect(p.radio).toBeNull();
  });
  it('without the scanner, hunter radio stays off screen: no flash, no bubble, no radio toast', () => {
    const { s, p, at } = setup();
    s.buffs = {}; s.revealUntil = 0;
    p.say({ kind: 'hunter', id: 2 }, '📻 Flanking left.', at(1000));
    expect(p.radio).toBeNull();
    expect(p.bubbles.some((b) => b.who.kind === 'hunter' && b.who.id === 2)).toBe(false);
    s.toasts.push({ t: s.t, text: '📻 They\'re searching round where they lost you.' });
    p.updateToasts(at(1100));
    expect(p.radio).toBeNull();
    // A hunter shouting in plain sight is still heard.
    p.say({ kind: 'hunter', id: 3 }, 'Hey, you!', 1100);
    expect(p.bubbles.some((b) => b.who.kind === 'hunter' && b.who.id === 3)).toBe(true);
  });
});

describe('rain (decision 332)', () => {
  it('you hear the weather the street shows, wherever you are, and a pause silences it', () => {
    const { p, snd, pause, at } = setup(), heard = () => snd.last('rain')?.args;
    try {
      setWeather(0); p.director(at(100)); expect(heard()).toEqual([0, 0, false]);
      setWeather(1); p.director(at(200)); expect(heard()).toEqual([1, 1, false]);
      pause(true); p.director(at(300)); expect(heard()).toEqual([1, 1, true]);
      pause(false); p.director(at(400)); expect(heard()).toEqual([1, 1, false]);
    } finally { setWeather(null); }
  });
});

describe('in a dumpster you listen (decision 326)', () => {
  /** You under a shut lid at midday with nobody about; `hunter(dx, dy)` puts one near you. */
  const box = () => {
    const k = setup(), { s, p, snd, at } = k;
    s.npcs = []; s.walkers = []; s.rivals = []; s.leads = [];
    for (const h of s.hunters) h.district = (s.d + 1) % CITY.length;
    s.runner.hiding = true; s.runner.bin = { ...s.runner.pos }; s.runner.peek = null;
    const h = s.hunters[0];
    const hunter = (dx: number, dy: number) => { h.district = s.d; h.pos = { x: s.runner.pos.x + dx, y: s.runner.pos.y + dy }; h.path = []; h.progress = 0; h.mode = 'patrol'; h.climb = null; return h; };
    let now = 0;
    const run = (secs: number, each: (dt: number) => void = () => {}) => { for (const end = now + secs * 1000; now < end;) { now += 1000 / 60; each(1 / 60); p.updateToasts(at(now)); p.director(now); } return snd.calls.splice(0); };
    const of = (calls: typeof snd.calls, n: string) => calls.filter((c) => c.name === n).map((c) => c.args[0] as Record<string, any>);
    return { ...k, h, hunter, run, of };
  };
  it('a hunter walks past: boots from left to right, and a buzz while they are close', () => {
    const { h, hunter, run, of } = box();
    hunter(-14, 14);
    const heard = run(10, (dt) => { h.pos.x += 2.8 * dt; h.pos.y -= 2.8 * dt; }), feet = of(heard, 'footfall');
    expect(feet.length).toBeGreaterThan(10);
    expect(feet.every((f) => f.boots)).toBe(true);
    expect(feet[0].place.pan).toBeLessThan(-0.5); expect(feet.at(-1)!.place.pan).toBeGreaterThan(0.5);
    const buzzes = of(heard, 'buzz').length;
    expect(buzzes).toBeGreaterThan(0); expect(buzzes).toBeLessThan(feet.length);
  });
  it('you hold your breath while they stand at the lid and let it go when they leave; the music makes room', () => {
    const { h, hunter, run, of, snd } = box();
    const calm = run(9);
    // One breath out after the climb, then quiet.
    expect(of(calm, 'breath')).toEqual(['out']);
    const quiet = (c: typeof calm) => Math.max(...of(c, 'hush') as unknown as number[]);
    hunter(3, 0);
    const near = run(6);
    expect(of(near, 'breath')).toEqual(['in']);
    expect(of(near, 'heartbeat').length).toBeGreaterThan(3);
    expect(quiet(near)).toBeGreaterThan(quiet(calm));
    h.pos.x += 20;
    expect(of(run(0.2), 'breath')[0]).toBe('out');
    expect(snd.calls).toEqual([]);
  });
  it('a hunter near by mutters what they are doing; the words stand over the dumpster', () => {
    const { s, p, h, hunter, run, of } = box();
    hunter(8, 0); h.mode = 'investigate';
    const line = () => p.bubbles.find((b) => b.who.kind === 'hunter');
    const search = run(3);
    expect(['They can\'t be far.', 'Where did they go?', 'They went this way.', 'Look in every corner.']).toContain(line()!.say);
    expect(line()!.overheard).toBe(true);
    expect(of(search, 'speak')[0]).toMatchObject({ text: line()!.say, mood: 'search', mumbled: false });
    run(4); h.mode = 'patrol'; run(1);
    expect(['Nobody here. On I go.', 'Gone. Forget it.', 'What a waste of time.']).toContain(line()!.say);
    // Head out: you see them, nothing to guess.
    s.runner.peek = 0; run(5);
    expect(of(run(20), 'speak')).toEqual([]);
  });
  it('a call you can\'t listen in on is a voice without words, and only close by; a scanner has the words, from anywhere', () => {
    const { s, h, hunter, run, of } = box();
    s.buffs = {}; s.revealUntil = 0; h.mode = 'chase';
    const call = () => { s.toasts.push({ t: s.t, text: '', who: { kind: 'hunter', id: h.id }, say: '📻 Flanking left.' }); return of(run(0.1), 'speak'); };
    hunter(6, 0); h.mode = 'chase'; run(0.1);
    expect(call()).toMatchObject([{ mumbled: true }]);
    expect(call()[0].radio).toBeUndefined();
    hunter(24, 0); h.mode = 'chase';
    expect(call()).toEqual([]);
    s.buffs = { scanner: s.t + 240 };
    expect(call()).toMatchObject([{ radio: true, text: 'Flanking left.' }]);
  });
  it('far away something sounds now and then, but never while a hunter is near', () => {
    const { hunter, run, of } = box();
    const calm = of(run(60), 'far').length;
    expect(calm).toBeGreaterThan(2); expect(calm).toBeLessThan(9);
    hunter(5, 0);
    expect(of(run(30), 'far')).toEqual([]);
  });
  it('the lid: up and shut behind you, a creak to look out; nothing of it goes on once you are out', () => {
    const { s, run, snd } = box(), lids = (c: typeof snd.calls) => c.filter((x) => x.name === 'lid').map((x) => x.args);
    expect(lids(run(1))).toEqual([['up'], ['down']]);
    s.runner.peek = 0; expect(lids(run(1))).toEqual([['up', true]]);
    s.runner.peek = null; expect(lids(run(1))).toEqual([['down', true]]);
    s.runner.hiding = false; const out = run(4);
    expect(lids(out)).toEqual([['up'], ['down']]);
    expect(out.some((c) => c.name === 'breath')).toBe(false);
    expect(out.filter((c) => c.name === 'hush').at(-1)!.args[0]).toBe(0);
  });
});

describe('the street and the hour (decision 326)', () => {
  it('a car that drives past is heard passing, and its horn from where it is', () => {
    const { s, p, snd, at } = setup(), me = s.runner.pos, car = { id: 1, kind: 'car', pos: { x: me.x - 12, y: me.y + 12 } } as unknown as Vehicle;
    s.npcs = []; s.walkers = [];
    for (let now = 0; now < 3000; now += 1000 / 60) { s.traffic = { d: s.d, cars: [car], seq: 1, next: 1e9 }; car.pos = { x: car.pos.x + 0.15, y: car.pos.y - 0.15 }; p.updateToasts(at(now)); p.director(now); }
    const gone = snd.calls.filter((c) => c.name === 'pass').map((c) => c.args[0] as { id: number; place: { pan: number } }), sides = snd.calls.filter((c) => c.name === 'steer').map((c) => c.args[0] as { id: number; pan: number });
    expect(gone).toHaveLength(1); expect(gone[0].place.pan).toBeLessThan(0);
    // While it is heard it stands where you see it: every frame, over to the other side.
    expect(sides.length).toBeGreaterThan(60); expect(sides.every((q) => q.id === gone[0].id)).toBe(true); expect(sides[0].pan).toBeLessThan(0); expect(sides.at(-1)!.pan).toBeGreaterThan(0.3);
    s.honkAt = car.honkAt = 77; p.honk(); p.honk();
    const horns = snd.calls.filter((c) => c.name === 'honk');
    expect(horns).toHaveLength(1); expect((horns[0].args[0] as { pan: number }).pan).toBeGreaterThan(0.3);
    car.pos = { x: me.x + 400, y: me.y }; s.honkAt = car.honkAt = 78; p.honk();
    expect(snd.calls.filter((c) => c.name === 'honk')).toHaveLength(1);
  });
  it('the music follows the clock and what is going on', () => {
    const { s, p } = setup(), day = Math.floor(s.t / DAY) * DAY;
    s.walkers = []; for (const h of s.hunters) h.district = (s.d + 1) % CITY.length;
    const at = (h: number) => { s.t = day + h * 60; return p.musicFor(); };
    expect([8, 16, 17, 20, 21, 3, 6].map(at)).toEqual(['day', 'day', 'dusk', 'dusk', 'night', 'night', 'day']);
    s.runner.hiding = true; expect(p.musicFor()).toBe('hidden');
    const h = s.hunters[0]; h.district = s.d; h.mode = 'investigate'; expect(p.musicFor()).toBe('tension');
    h.mode = 'chase'; expect(p.musicFor()).toBe('chase');
  });
  it('what you need most plays along, from when its sign on the console turns red', () => {
    const { s, p, snd, at } = setup(), n = s.runner.needs, lack = (hunger: number, energy = 90) => { Object.assign(n, { thirst: 90, hunger, energy }); return lackOf(s); };
    expect(lack(NEED_RED + 1)).toBeNull(); expect(lack(NEED_RED)).not.toBeNull();
    expect(lack(10)).toMatchObject({ need: 'hunger' }); expect(lack(10)!.much).toBeGreaterThan(0.4); expect(lack(0)!.much).toBe(1); expect(lack(20, 5)!.need).toBe('energy');
    lack(0); p.director(at(100)); expect(snd.last('music')!.args[2]).toEqual({ need: 'hunger', much: 1 });
  });
  it('two needs that are about as low do not take turns', () => {
    const { s } = setup(); Object.assign(s.runner.needs, { thirst: 90, hunger: 11, energy: 10 });
    expect(lackOf(s, 'hunger')!.need).toBe('hunger'); s.runner.needs.energy = 5; expect(lackOf(s, 'hunger')!.need).toBe('energy');
    Object.assign(s.runner.needs, { hunger: 90, energy: 90 }); expect(lackOf(s, 'hunger')).toBeNull();
  });
});

it('people are heard from where they stand, and not from across the district', () => {
  const { s, p, snd, at } = setup(), n = s.npcs[0], me = s.runner.pos;
  n.pos = { x: me.x + 5, y: me.y - 5 };
  p.say({ kind: 'npc', id: n.id }, 'Sure, take this!', at(1000));
  expect(snd.last('speak')!.args[0]).toMatchObject({ text: 'Sure, take this!', mood: 'happy' });
  expect((snd.last('speak')!.args[0] as { place: { pan: number } }).place.pan).toBeGreaterThan(0.4);
  snd.calls.length = 0;
  n.pos = { x: me.x + 90, y: me.y };
  p.say({ kind: 'npc', id: n.id }, 'Hello.', at(9000));
  expect(snd.names()).not.toContain('speak');
});

// ---- The new-day card's turn in the busy queue: Game wires the presenter into it. ----

/** A clock you advance by hand; timers fire in order. */
class FakeClock {
  t = 1000;
  private q: { at: number; f: () => void }[] = [];
  now = () => this.t;
  private seeds = 0;
  seed = () => 424242 + 7919 * this.seeds++;
  setTimeout = (f: () => void, ms: number) => { this.q.push({ at: this.t + ms, f }); this.q.sort((a, b) => a.at - b.at); };
  advance(ms: number, g?: Game, fps = 60) {
    const end = this.t + ms;
    while (this.t < end) {
      this.t = Math.min(end, this.t + 1000 / fps);
      while (this.q.length && this.q[0].at <= this.t) this.q.shift()!.f();
      g?.frame(this.t);
    }
  }
}
const memStore = (): Store => { const m = new Map<string, string>(); return { get: (k) => m.get(k) ?? null, set: (k, v) => { m.set(k, v); } }; };

let clk: FakeClock;
let g: Game;
beforeEach(() => { clk = new FakeClock(); g = new Game(memStore(), clk); g.setLayout(390, 844, 90, 700); });
const deployed = (dayCard = false) => {
  g.enter(); g.introDone(); g.deploy();
  clk.advance(200 + 4 * DEPLOY.step + 1000, g);
  g.skipLineup();
  g.breakoutSkip(); g.closeControls();
  if (!dayCard) g.dayPending = null;
  return g;
};

describe('new-day card: day x/x and the goal for the day (QA round 4)', () => {
  const running = () => { deployed(); clk.advance(CINE.ms + 300, g); g.skipTips(); g.tip = null; };
  const nextDay = () => { g.s.t = (Math.floor(g.s.t / DAY) + 1) * DAY + 1; };
  it('says day x/x and the owner\'s goal for each day, then the backdoor past the last', () => {
    const two = newSim(7); two.t = START + DAY;
    expect(dayCardText(1, two)).toMatchObject({ title: `DAY 1/${SURVIVE_DAYS}`, goals: ['Get new clothes', 'Keep away from hunters'] });
    expect(dayCardText(2, two)).toMatchObject({ title: 'DAY 2/2', kicker: 'Survived day 1', goals: ['Find 1 more shard', 'Find the backdoor', 'Stay free: the backdoor opens in 24h'], pips: { n: 1, of: 2 } });
    // A longer run, as Custom Mode can have it.
    const s = newSim(7, { ...defaultSetup(), days: 4, shards: 3 }), r = s.runner;
    r.needs = { thirst: 20, hunger: 20, energy: 20 };
    expect(dayCardText(1, s)).toMatchObject({ title: 'DAY 1/4', goals: ['Get new clothes', 'Keep away from hunters'] });
    expect(dayCardText(2, s)).toMatchObject({ title: 'DAY 2/4', kicker: 'Survived day 1', goals: ['Get water, food and sleep', 'Keep away from hunters'], pips: { n: 1, of: 4 } });
    expect(dayCardText(3, s).goals).toEqual(['Get contacts', 'Find 3 more shards', 'Find the backdoor']);
    s.t = START + 3 * DAY;
    expect(dayCardText(4, s).goals).toEqual(['Find 3 more shards', 'Find the backdoor', 'Stay free: the backdoor opens in 24h']);
    for (const d of [5, 7]) { expect(dayCardText(d, s).title).toBe(`DAY ${d}`); expect(dayCardText(d, s).pips).toBeUndefined(); }
  });
  it('leaves out what this run has done, and after the last day asks for what is still missing (overlay audit, 1)', () => {
    const s = newSim(7, { ...defaultSetup(), days: 4, shards: 3 }), r = s.runner, late = 5;
    r.look = 'worker';
    expect(dayCardText(1, s).goals).toEqual(['Keep away from hunters']);
    expect(dayGoals(1, s)[0]).toEqual({ text: 'Get new clothes', done: true });
    s.people[1][0].loyal = true;
    expect(dayCardText(3, s).goals).toEqual(['Find 3 more shards', 'Find the backdoor']);
    expect(contactsOf(s)).toEqual([{ name: s.people[1][0].name, d: 1 }]);
    r.clues = 0; expect(dayCardText(late, s).goals).toEqual(['Find 3 more shards', 'Find the backdoor', 'Get out through the backdoor']);
    r.clues = 2; expect(dayCardText(late, s).goals[0]).toBe('Find 1 more shard');
    r.clues = 3; expect(dayCardText(late, s).goals[0]).toBe('Find the backdoor');
    s.exit.known = s.exit.found = true; expect(dayCardText(late, s).goals).toEqual([`Get out through the backdoor in ${CITY[s.exit.d].name}`]);
  });
  it('day 1 shows once the run starts, then goes after DAY_CARD_MS', () => {
    deployed(true); clk.advance(BREAKOUT.bars + 100, g);
    expect(g.tip).toBeNull();
    expect(g.dayCard?.day).toBe(1);
    clk.advance(DAY_CARD_MS + 100, g);
    expect(g.dayCard).toBeNull();
  });
  it('keeps the runner clear of the card: the camera only moves down when the card would come close', () => {
    expect(clearOfCard(358, 0, 148, 544)).toBe(358);
    expect(clearOfCard(358, 245, 148, 544)).toBe(358);
    expect(clearOfCard(375, 304, 145, 518)).toBe(304 + DAY_GAP + 145 * RUNNER_TALL);
    expect(clearOfCard(255, 300, 142, 340)).toBeLessThan(340);
  });
  it('an action pill goes beside the card, or is hidden where there is no room', () => {
    const card = { w: 260, top: 127, bottom: 245 }, pill = { x: 380, y: 130, w: 200, h: 54 };
    expect(besideCard(pill, null, 1100, 8)).toBe(380);
    expect(besideCard({ ...pill, y: 260 }, card, 1100, 8)).toBe(380);
    expect(besideCard(pill, card, 1100, 8)).toBe(420 - 8 - 200);
    expect(besideCard({ ...pill, x: 600 }, card, 1100, 8)).toBe(680 + 8);
    expect(besideCard({ ...pill, x: 100 }, card, 390, 8)).toBeNull();
  });
  it('waits behind a chat and shows a beat after it ends', () => {
    running(); clk.advance(DAY_CARD_MS + 100, g); g.tip = null;
    const talk = { npc: 0 } as never;
    g.s.talk = talk; nextDay(); clk.advance(200, g);
    expect(g.dayCard).toBeNull(); expect(g.dayPending).not.toBeNull();
    g.s.talk = null as never; clk.advance(200, g);
    expect(g.dayCard).toBeNull();
    g.lane.clear(); // the ping's warning would go first
    clk.advance(LEVEL_CALM, g);
    expect(g.dayCard?.day).toBe(Math.floor(g.s.t / DAY) + 1);
  });
  it('waits behind an open menu, and holds headline beats while it is up', () => {
    running(); g.s.hunters = []; g.s.speed = { ...g.s.speed!, ready: 1e9 }; clk.advance(DAY_CARD_MS + 100, g);
    g.mapOpen = true; nextDay(); clk.advance(200, g);
    expect(g.dayCard).toBeNull();
    g.mapOpen = false; g.s.ping.warned = true; g.s.ping.next = g.s.t + 900; g.lane.clear(); clk.advance(LEVEL_CALM + 200, g);
    expect(g.dayCard).not.toBeNull();
    g.beat = null; g.s.runner.clues += 1; clk.advance(100, g);
    expect(g.beat).toBeNull();
    clk.advance(DAY_CARD_MS, g);
    expect(g.dayCard).toBeNull(); expect(g.beat).toMatchObject({ kind: 'clue' });
  });
});

describe('doors', () => {
  const at = (rows: string[], kind?: PlaceKind) => doorFx({ grid: new Grid(rows), places: kind && new Map([[0, kind]]) } as never, { x: 1.5 * SCALE, y: 0.5 * SCALE });
  it('a shop rings, a shelter clanks, and a garden, which has no door, makes no sound', () => {
    expect(at(['id.'])).toBe('door'); expect(at(['zd.'])).toBe('doorMetal'); expect(at(['fd.'])).toBeNull();
  });
  it('only small shops ring: a ticket hall slides, a clothes shop has glass, a club a heavy door', () => {
    expect(at(['id.'], 'cornerShop')).toBe('door');
    expect(at(['he.'])).toBe('doorGlass'); // the hunters' HQ
    expect(at(['id.'], 'ticketHall')).toBe('doorSlide'); expect(at(['id.'], 'boutique')).toBe('doorGlass'); expect(at(['cd.'], 'club')).toBe('doorHeavy');
  });
});

describe('fast forward runs up to the next thing that matters (decision 365)', () => {
  const running = () => {
    const k = setup(); let t = 100;
    k.s.hunters.forEach((h) => { h.mode = 'patrol'; h.suspicion = 0; h.check = undefined; });
    k.p.director(k.at(t)); k.stopped();
    /** One frame later: did it stop? */
    const after = (change: () => void) => { change(); k.p.director(k.at(t += 100)); k.p.updateToasts(t); k.p.nightCues(t); return k.stopped(); };
    return { ...k, after };
  };
  const here = (s: SimState) => { const h = s.hunters[0]; h.district = s.d; return h; };
  const say = (s: SimState, text: string) => { s.toasts.push({ t: s.t, text }); };

  it('stops at pings, hunters, stars, waking up and a new district, once each', () => {
    const { s, after } = running(), h = here(s), nothing = () => {};
    expect(after(nothing), 'nothing going on').toBe(false);
    const cases: [string, () => void][] = [
      ['ping announced', () => { s.ping.warned = true; }],
      ['ping lands', () => { s.ping.warned = false; s.ping.last = { d: s.d, at: { ...s.runner.pos }, r: 10, t: s.t }; }],
      ['a hunter gets sure about you', () => { h.suspicion = 60; }],
      ['the chase starts', () => { h.mode = 'chase'; }],
      ['the chase is over', () => { h.mode = 'patrol'; h.suspicion = 0; }],
      ['a wanted star', () => { s.wanted += 1; }],
      ['a star fades', () => { s.wanted -= 1; }],
      ['a local is about to call', () => { s.callWarn = { npc: 0, d: s.d, until: s.t + 10 }; }],
      ['a shard', () => { s.runner.clues += 1; }],
      ['another district', () => { s.d = (s.d + 1) % CITY.length; }],
    ];
    for (const [name, change] of cases) { expect(after(change), name).toBe(true); expect(after(nothing), `${name}: only once`).toBe(false); }
    expect(after(() => { s.runner.sleep = { quality: 'rough' }; }), 'falling asleep').toBe(false);
    expect(after(() => { s.runner.sleep = null; }), 'waking up').toBe(true);
  });
  it('stops at warnings and leads, not at small news or what you did yourself', () => {
    const { s, after } = running();
    expect(after(() => say(s, '⚠️ Parched! You\'re slower. 6h until you collapse.'))).toBe(true);
    expect(after(() => say(s, '📌 A crew tag scrawled on a flyer narrows the 📶 signal down.'))).toBe(true);
    expect(after(() => say(s, '🗑️ Nothing but wet cardboard.'))).toBe(false);
    expect(after(() => say(s, '👕 You rummage out a new outfit: you look like a worker now.'))).toBe(false);
  });
});
