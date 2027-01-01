// What you hear around you (decision 326): sides, distances, walls, whose foot comes down, and that listening changes nothing.
import { describe, expect, it } from 'vitest';
import { toScreen, type View } from './render';
import { Doors, Feet, HEAR, type Pass, STEPS_AT_ONCE, Wheels, carries, doing, earOf, farOff, hear, mutter, walkersNear } from './hearing';
import { grid, huntersHere, newSim, tick, type SimState } from './sim';
import { CITY } from './city';
import type { Vehicle } from './traffic';
import { type Pos, SCALE, dist } from './world';

/** A street with room on both sides, and a dumpster in it. */
const scene = () => {
  const s = newSim(4242), g = grid(s);
  s.npcs = []; s.walkers = []; s.rivals = [];
  for (const h of s.hunters) h.district = (s.d + 1) % CITY.length;
  const me = g.FLOOR.find((q) => g.cellAt(q) === '.' && [[-16, 16], [16, -16], [16, 16]].every(([x, y]) => g.walkable({ x: q.x + x, y: q.y + y }) && g.lineOfSight(q, { x: q.x + x, y: q.y + y })))!;
  s.runner.pos = { ...me }; s.runner.path = []; s.runner.queue = [];
  const at = (x: number, y: number): Pos => ({ x: me.x + x, y: me.y + y });
  const hunter = (p: Pos) => { const h = s.hunters.find((q) => q.district !== s.d)!; h.district = s.d; h.pos = { ...p }; h.path = []; h.progress = 0; h.mode = 'patrol'; h.climb = null; return h; };
  const shut = () => { s.runner.hiding = true; s.runner.bin = { ...me }; s.runner.peek = null; };
  return { s, me, at, hunter, shut };
};

describe('where a sound is', () => {
  it('comes from its side of the screen: right is +x or -y, straight up or down is the middle', () => {
    const { s, at } = scene();
    expect(hear(s, at(8, -8), 30)!.pan).toBeGreaterThan(0.6);
    expect(hear(s, at(-8, 8), 30)!.pan).toBeLessThan(-0.6);
    expect(hear(s, at(8, 8), 30)!.pan).toBeCloseTo(0);
    expect(hear(s, at(0, 0), 30)!.pan).toBeCloseTo(0);
  });
  it('fades with distance and is gone at the end of its reach', () => {
    const { s, at } = scene(), g = [1, 4, 8, 14, 20].map((d) => hear(s, at(d, -d * 0.1), 22)!.gain);
    for (let i = 1; i < g.length; i++) expect(g[i]).toBeLessThan(g[i - 1]);
    expect(g[0]).toBeGreaterThan(0.95);
    expect(hear(s, at(22, 0), 22)).toBeNull();
  });
  it('is duller behind a wall than in the open', () => {
    const { s, me } = scene(), g = grid(s), from = (seen: boolean) => g.FLOOR.find((q) => dist(q, me) > 6 && dist(q, me) < 28 && g.cellAt(q) === '.' && g.lineOfSight(me, q) === seen)!;
    expect(hear(s, from(true), 30)!.dull).toBe(0);
    expect(hear(s, from(false), 30)!.dull).toBeGreaterThan(0.3);
  });
  it('carries further when you sit under a lid, where the tin is no wall', () => {
    const { s, at, shut } = scene(), far = at(24, -2);
    expect([earOf(s), hear(s, far, HEAR.boots)]).toEqual(['street', null]);
    shut();
    expect(earOf(s)).toBe('lid');
    expect(hear(s, far, HEAR.boots)).toMatchObject({ dull: 0 });
    expect(carries(s, HEAR.boots)).toBeGreaterThan(HEAR.boots);
    s.runner.peek = 0;
    expect(earOf(s)).toBe('peek');
  });
});

describe('steps', () => {
  /** Walks everyone in `move` for `secs` at 60 frames a second and collects the steps. */
  const walk = (s: SimState, secs: number, move: (dt: number) => void) => {
    const feet = new Feet(), out: (ReturnType<Feet['next']>[number] & { at: number })[] = [];
    for (let now = 0; now < secs * 1000; now += 1000 / 60) { move(1 / 60); out.push(...feet.next(s, now, 1000 / 60).map((q) => ({ ...q, at: now }))); }
    return out;
  };
  it('a hunter walking past is heard from left to right, loudest as they pass; standing still is silent', () => {
    const { s, at, hunter, shut } = scene(), h = hunter(at(-16, 14));
    shut();
    const v = 4, heard = walk(s, 11, (dt) => { h.pos.x += (v * dt) / Math.SQRT2; h.pos.y -= (v * dt) / Math.SQRT2; });
    expect(heard.length).toBeGreaterThan(12); expect(heard.length).toBeLessThan(32);
    expect(heard.every((q) => q.boots)).toBe(true);
    expect(heard[0].place.pan).toBeLessThan(-0.5); expect(heard[heard.length - 1].place.pan).toBeGreaterThan(0.5);
    const top = heard.reduce((a, q, i) => (q.place.gain > heard[a].place.gain ? i : a), 0);
    expect(top).toBeGreaterThan(heard.length * 0.25); expect(top).toBeLessThan(heard.length * 0.75);
    expect(walk(s, 3, () => {})).toEqual([]);
  });
  it('locals wear soft shoes and are heard only near by', () => {
    const { s, at } = scene();
    s.walkers = [{ id: 1, pos: at(3, 0), path: [], progress: 0, kind: 'local' }, { id: 2, pos: at(HEAR.shoes + 3, 0), path: [], progress: 0, kind: 'local' }] as unknown as SimState['walkers'];
    expect(walkersNear(s).map((w) => [w.key, w.boots])).toEqual([['p1', false]]);
  });
  it('a crowd is a few steps at a time, hunters first', () => {
    const { s, at, hunter } = scene(), h = hunter(at(14, -6));
    s.walkers = Array.from({ length: 12 }, (_, i) => ({ id: i, pos: at(1 + (i % 4), i % 5), path: [], progress: 0, kind: 'local' })) as unknown as SimState['walkers'];
    const all = [h.pos, s.runner.pos, ...s.walkers!.map((w) => w.pos)], heard = walk(s, 4, (dt) => { for (const p of all) p.x += 3 * dt; });
    expect(new Set(heard.map((q) => q.key)).size).toBeLessThanOrEqual(STEPS_AT_ONCE);
    expect(heard.some((q) => q.boots)).toBe(true);
    // As long as you hear a hunter, you hear nobody else walk.
    expect(heard.every((q) => q.boots)).toBe(true);
  });
  it('somebody put elsewhere has not walked there', () => {
    const { s, at, hunter } = scene(), h = hunter(at(-9, 0)), feet = new Feet();
    feet.next(s, 0, 16);
    h.pos = at(9, 0);
    expect(feet.next(s, 16, 16)).toEqual([]);
  });
});

describe('what a hunter mutters', () => {
  it('is what they are doing', () => {
    const { at, hunter } = scene(), h = hunter(at(5, 0));
    expect(doing(h)).toBe('round');
    expect(doing(h, 'investigate')).toBe('leaving');
    h.mode = 'investigate';
    expect(doing(h)).toBe('search');
    const lines = (['round', 'search', 'leaving'] as const).map((w) => Array.from({ length: 12 }, (_, n) => mutter(w, n)));
    expect(new Set(lines.flat()).size).toBe(new Set(lines[0]).size + new Set(lines[1]).size + new Set(lines[2]).size);
  });
});

it('listening changes nothing in the run', () => {
  const a = newSim(77), b = newSim(77), feet = new Feet();
  for (let i = 0; i < 400; i++) { tick(a, 1 / 15); tick(b, 1 / 15); feet.next(b, i * 66, 66); for (const h of huntersHere(b)) hear(b, h.pos, HEAR.talk); }
  expect(JSON.stringify(b)).toBe(JSON.stringify(a));
  expect(SCALE).toBe(8);
});

it('far away: only what the game shows, and the metro only where there is a station', () => {
  expect(new Set(farOff(false))).toEqual(new Set(['traffic', 'car', 'horn'])); expect(farOff(true)).toContain('metro');
});

describe('doors', () => {
  /** You stand near the door of a place, and somebody walks along `line` (cells of the grid, one a quarter second). */
  const city = () => {
    const { s } = scene(), g = grid(s), doors = new Doors(); let now = 0;
    const cells = g.rows.flatMap((q, y) => [...q].map((k, x) => ({ k, x, y }))), mid = (c: { x: number; y: number }): Pos => ({ x: c.x * SCALE + SCALE / 2, y: c.y * SCALE + SCALE / 2 });
    const door = cells.find((c) => c.k === 'd' && [[0, 1], [0, -1], [1, 0], [-1, 0]].some(([x, y]) => 'icly'.includes(g.rows[c.y + y]?.[c.x + x] ?? ' ')))!;
    const by = (k: (v: string) => boolean) => { const [x, y] = [[0, 1], [0, -1], [1, 0], [-1, 0]].find(([x, y]) => k(g.rows[door.y + y]?.[door.x + x] ?? ' '))!; return mid({ x: door.x + x, y: door.y + y }); };
    const walk = (who: { pos: Pos }[], ...to: Pos[]) => to.flatMap((p) => { for (const w of who) { w.pos = { ...p }; } now += 250; return doors.next(s, now); });
    return { s, doors, walk, door: mid(door), room: by((k) => 'icly'.includes(k)), street: by((k) => k === '.') };
  };
  const between = (a: Pos, b: Pos) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  it('somebody goes in and out again: the door sounds each time, once, also when two go in together', () => {
    const { s, walk, door, room, street } = city(), h = s.hunters.slice(0, 2);
    for (const q of h) { q.district = s.d; q.path = []; q.progress = 0; }
    s.runner.pos = { x: street.x + 3, y: street.y + 2 };
    const inside = [street, between(street, door), door, between(door, room), room];
    expect(walk(h, ...inside)).toHaveLength(1);
    expect(walk(h, room, room, room, room)).toHaveLength(0);
    const out = walk(h, ...[...inside].reverse()); expect(out).toHaveLength(1); expect(out[0].home).toBeUndefined();
  });
  it('from inside the room nothing is in between; far away and for whoever is only put there it is silent', () => {
    const { s, doors, walk, door, room, street } = city(), h = s.hunters.slice(0, 1);
    h[0].district = s.d; h[0].path = []; h[0].progress = 0;
    s.runner.pos = { ...room };
    const [heard] = walk(h, street, between(street, door), door); expect(heard.place.dull).toBe(0);
    doors.clear(); expect(walk(h, door)).toHaveLength(0);
    s.runner.pos = grid(s).nearestWalkable({ x: door.x > 90 ? 20 : 170, y: door.y > 90 ? 20 : 170 });
    expect(walk(h, street, between(street, door), door, room)).toHaveLength(0);
  });
  it('a front door opens and falls shut behind them', () => {
    const { s } = scene(), doors = new Doors(), n = s.people[s.d][0], at = n.home;
    s.npcs = [n]; n.path = []; n.progress = 0; n.pos = { ...at }; s.runner.pos = { x: at.x + 4, y: at.y + 4 };
    n.through = { t: s.t, way: 'out', at: { ...at } };
    const heard: { t: number; what?: string }[] = [], from = s.t;
    for (let i = 0; i < 60 * 3; i++) { for (const m of doors.next(s, i * 16)) heard.push({ t: s.t - from, what: m.home }); s.t += 4 / 60; }
    expect(heard.map((q) => q.what)).toEqual(['open', 'shut']);
    expect(heard[0].t).toBeLessThan(0.5); expect(heard[1].t).toBeGreaterThan(5);
  });
});

describe('traffic', () => {
  /** A car on a straight line through the street, `aside` tiles beside you, at `v` tiles a second; `turnAt`: there it turns off. */
  const drive = (aside: number, v = 9, from = -30, to = 30, turnAt = Infinity) => {
    const { s, at } = scene(), wheels = new Wheels(), out: (Pass & { x: number })[] = [], heard: { pan: number; onScreen: number }[] = [], car = { id: 7, kind: 'car', pos: at(from, aside) } as Vehicle, step = (Math.sign(to - from) * v) / 60;
    const view = { w: 400, tw: 32, cy: 300, cam: s.runner.pos } as unknown as View, screenX = (p: { x: number; y: number }) => toScreen(view, p.x, p.y).x;
    s.traffic = { d: s.d, cars: [car], seq: 7, next: 1e9 };
    for (let x = from, off = 0, now = 0; Math.abs(x + off - from) < Math.abs(to - from); now += 1000 / 60) {
      if (x < turnAt) x += step; else off += step;
      car.pos = at(x, aside + off); for (const p of wheels.next(s, now, 1000 / 60)) out.push({ ...p, x });
      for (const q of wheels.sides(s, now)) heard.push({ pan: q.pan, onScreen: screenX(car.pos) - screenX(s.runner.pos) });
    }
    return Object.assign(out, { heard });
  };
  it('a car splashes when it drives into a puddle near you, not all the way through it, and not when it stands in one', () => {
    const { s, at, me } = scene(), wheels = new Wheels(), car = { id: 7, kind: 'car', pos: at(-20, 3) } as Vehicle, out: number[] = [];
    s.traffic = { d: s.d, cars: [car], seq: 7, next: 1e9 };
    // Water from 6 tiles before you to 2 before you, and far away.
    const puddle = (p: Pos) => { const x = p.x - me.x; return (x > -6 && x < -2) || x > 60; };
    let now = 0; const go = (v: number, till: number) => { for (; car.pos.x - me.x < till && now < 60_000; now += 1000 / 60) { car.pos = { x: car.pos.x + v / 60, y: car.pos.y }; wheels.next(s, now, 1000 / 60); for (const w of wheels.splashes(s, now, puddle)) out.push(w.place.pan, car.pos.x - me.x); } };
    go(12, 80);
    expect(out).toHaveLength(2); expect(out[0]).toBeLessThan(0); expect(out[1]).toBeCloseTo(-6, 0);
    wheels.clear(); car.pos = at(-4, 3); out.length = 0;
    for (let i = 0; i < 120; i++, now += 1000 / 60) { wheels.next(s, now, 1000 / 60); out.push(...wheels.splashes(s, now, puddle).map(() => 1)); }
    expect(out).toHaveLength(0);
  });
  it('a car that drives past is heard once, a second before it is beside you, and goes over to the other side', () => {
    const got = drive(3);
    expect(got).toHaveLength(1);
    expect(got[0].x).toBeGreaterThan(-10); expect(got[0].x).toBeLessThan(-7);
    expect(got[0].place.pan).toBeLessThan(-0.3); expect(got.heard.at(-1)!.pan).toBeGreaterThan(0.3);
    const back = drive(3, 9, 30, -30); expect(back[0].place.pan).toBeGreaterThan(0.3); expect(back.heard.at(-1)!.pan).toBeLessThan(-0.3);
  });
  it('all the while it is on the side where you see it, also when it turns off', () => {
    for (const { heard } of [drive(3), drive(3, 9, 30, -30), drive(-2, 14), drive(3, 9, -30, 30, 2)]) {
      expect(heard.length).toBeGreaterThan(60);
      for (const q of heard) if (Math.abs(q.onScreen) > 4) expect(Math.sign(q.pan)).toBe(Math.sign(q.onScreen));
      // Further out on the screen is further out in your ears.
      const by = [...heard].sort((a, b) => a.onScreen - b.onScreen); expect(by.at(-1)!.pan).toBeGreaterThan(by[0].pan + 0.3);
    }
  });
  it('the hunters\' black car is heard as long as it drives near you, wherever it turns, and further away than any other', () => {
    const { s, at, me } = scene(), wheels = new Wheels(), car = { id: 7, kind: 'corp', pos: at(-60, 21) } as Vehicle, heard: { x: number; gain: number; pace: number }[] = [];
    s.traffic = { d: s.d, cars: [car], seq: 7, next: 1e9 };
    let now = 0; const go = (dx: number, dy: number) => { car.pos = { x: car.pos.x + dx, y: car.pos.y + dy }; expect(wheels.next(s, now, 1000 / 60)).toEqual([]); const e = wheels.engine(s); if (e) heard.push({ x: car.pos.x - me.x, gain: e.place.gain, pace: e.pace }); now += 1000 / 60; };
    for (let i = 0; i < 60 * 4; i++) go(15 / 60, 0);
    // First heard on its way along the next street, 21 tiles over, where any other car is silent. Then it turns towards you: louder.
    expect(heard.length).toBeGreaterThan(30); expect(drive(21)).toHaveLength(0);
    const along = heard.at(-1)!; for (let i = 0; i < 60; i++) go(0, -15 / 60);
    expect(heard.at(-1)!.gain).toBeGreaterThan(along.gain * 1.5);
    // It brakes: its engine goes down. It stands: silence.
    const fast = heard.at(-1)!.pace; for (let i = 0; i < 40; i++) go(0, -3 / 60); expect(heard.at(-1)!.pace).toBeLessThan(fast / 2);
    car.stopUntil = Infinity; expect(wheels.engine(s)).toBeNull();
  });
  it('you hear its doors when it pulls up near you, once, and not when it stood there before you came', () => {
    const { s, at } = scene(), wheels = new Wheels(), car = { id: 7, kind: 'corp', pos: at(6, 3) } as Vehicle;
    s.traffic = { d: s.d, cars: [car], seq: 7, next: 1e9 };
    const stops = () => Array.from({ length: 5 }, () => wheels.pullsUp(s).length).reduce((a, b) => a + b);
    car.stopUntil = Infinity; expect(stops()).toBe(0);
    car.stopUntil = undefined; expect(stops()).toBe(0);
    car.stopUntil = Infinity; expect(stops()).toBe(1);
    car.stopUntil = undefined; stops(); car.pos = at(60, 3); car.stopUntil = Infinity; expect(stops()).toBe(0);
  });
  it('one that stays far away, stands still or drives off is not', () => { for (const got of [drive(25), drive(3, 0.01, -5, -4.9), drive(3, 9, 6, 30)]) { expect(got).toHaveLength(0); expect(got.heard).toEqual([]); } });
  it('the nearer it passes, the louder', () => { expect(drive(2)[0].place.gain).toBeGreaterThan(drive(10)[0].place.gain); });
});
