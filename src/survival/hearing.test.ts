// What you hear around you (decision 324): sides, distances, walls, whose foot comes down, and that listening changes nothing.
import { describe, expect, it } from 'vitest';
import { Feet, HEAR, STEPS_AT_ONCE, carries, doing, earOf, farOff, hear, mutter, walkersNear } from './hearing';
import { grid, huntersHere, newSim, tick, type SimState } from './sim';
import { CITY } from './city';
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

it('far away: birds by day, an owl by night, ships only where there is water', () => {
  expect(farOff('downtown', false)).toContain('bird'); expect(farOff('downtown', true)).not.toContain('bird');
  expect(farOff('suburbs', true)).toContain('owl'); expect(farOff('suburbs', false)).not.toContain('owl');
  expect(farOff('harbor', true)).toContain('horn'); expect(farOff('downtown', true)).not.toContain('horn');
});
