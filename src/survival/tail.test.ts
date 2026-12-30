// The drone (decision 338): the way home with it, its light, making it yours, and what it does for you then.
import { describe, expect, it } from 'vitest';
import { CITY } from './city';
import { askFavour } from './favours';
import { stepsOf } from './flow';
import { type SimState, newSim, outfitKnown, queue, tick } from './sim';
import { TAIL, lit, tailReply, tailTalk } from './tail';
import { dist } from './world';

const step = (s: SimState) => { s.runner.needs = { thirst: 90, hunger: 90, energy: 90 }; tick(s, 0.25); };
/** A friend on the street in the morning, a drone after them, the runner beside them. */
function scene(seed = 5, d?: number) {
  const s = newSim(seed);
  if (d !== undefined) { s.d = d; s.npcs = s.people[d]; }
  const g = CITY[s.d].grid, r = s.runner;
  s.ping.next = 1e9; s.clues = []; s.rivals = []; s.hunters = []; s.t = 10 * 60; r.look = 'worker'; s.nosy = { [s.d]: 99 };
  const n = s.npcs.find((x) => !x.fixer && !x.staff && !x.contact && !x.informant)!;
  r.pos = { ...CITY[s.d].streets[Math.floor(CITY[s.d].streets.length / 2)] };
  Object.assign(n, { pos: g.nearestWalkable({ x: r.pos.x + 2, y: r.pos.y }), path: [], idleUntil: 1e9, affinity: 2, loyal: false, laundry: undefined, favour: 'tail' });
  return { s, n, g, ok: askFavour(s, n) };
}
const go = (seed?: number, d?: number) => { const q = scene(seed, d); expect(q.ok).toBe(true); for (let i = 0; i < 3; i++) tailReply(q.s, 0); expect(q.s.tail!.phase).toBe('go'); return q; };
/** Stays right under it all the way. */
const stay = (s: SimState, until: () => boolean, max = 1600) => { for (let i = 0; i < max && !until(); i++) { if (s.tail) { s.runner.pos = { ...s.tail.drone }; s.runner.path = []; s.runner.queue = []; } step(s); } };

describe('a friend with a drone after them', () => {
  it('asks in every district, and the way home is long enough', () => {
    for (let d = 0; d < CITY.length; d++) {
      const ok = [5, 6, 7].filter((k) => scene(k, d).ok);
      expect(ok.length, CITY[d].name).toBeGreaterThanOrEqual(2);
    }
  });
  it('says no more than three lines, and no is no till tomorrow', () => {
    const { s, n } = scene();
    expect(tailTalk(s)!.answers).toHaveLength(2); expect(stepsOf(s, { kind: 'npc', id: n.id })).toEqual([]);
    tailReply(s, 1);
    expect(s.tail).toBeNull(); expect(n.asked).toBe(1440); expect(n.loyal).toBe(false);
  });
  it('it flies after them, and never far', () => {
    const { s, n } = go();
    for (let i = 0; i < 300 && s.tail; i++) { s.runner.pos = { ...s.tail.drone }; step(s); if (s.tail && i > 20) expect(dist(s.tail.drone, n.pos)).toBeLessThan(TAIL.back + 3); }
  });
});

describe('making it yours', () => {
  it('under it long enough: it asks what to do, and the friend is loyal', () => {
    const { s, n } = go(); s.hunters = newSim(5).hunters.slice(0, 1); s.hunters[0].district = s.d;
    stay(s, () => s.tail?.phase !== 'go');
    expect(s.tail!.phase).toBe('own'); expect(tailTalk(s)!.answers).toHaveLength(2); expect(n.loyal).toBe(false);
    tailReply(s, 0);
    expect(s.tail).toBeNull(); expect(n.loyal).toBe(true); expect(s.hunters[0].tailUntil).toBe(1440 + TAIL.till * 60);
  });
  it('or it comes with you, if your deck has room', () => {
    const { s } = go(); s.jokers = [];
    stay(s, () => s.tail?.phase !== 'go');
    expect(tailTalk(s)!.answers).toEqual(['Come with me.']);
    tailReply(s, 0); expect(s.jokers).toEqual(['scout']);
  });
  it('in its light it films you: your clothes are known, and they ask again tomorrow', () => {
    const { s, n } = go(); let seen = 0;
    for (let i = 0; i < 200 && s.tail; i++) { const e = s.tail; s.runner.pos = CITY[s.d].grid.nearestWalkable({ x: e.drone.x + Math.cos(e.face) * 4, y: e.drone.y + Math.sin(e.face) * 4 }); if (lit(s)) seen++; step(s); }
    expect(seen).toBeGreaterThan(5); expect(s.tail).toBeNull(); expect(outfitKnown(s)).toBe(true); expect(n.loyal).toBe(false); expect(n.asked).toBe(1440);
  });
  /** A player who walks (no jumps): behind it, or on their friend's side of it as soon as it blinks. `late`: game minutes they take to notice. */
  const play = (seed: number, late: number, sides = true) => {
    const { s, n } = go(seed); let since = 0, was = false;
    s.runner.pos = CITY[s.d].grid.nearestWalkable({ x: 2 * s.tail!.drone.x - n.pos.x, y: 2 * s.tail!.drone.y - n.pos.y });
    for (let i = 0; i < 1600 && s.tail?.phase === 'go'; i++) {
      const e = s.tail, round = e.back !== e.blink; if (round !== was) { was = round; since = s.t; }
      const side = sides && (s.t - since >= late ? round : !round) ? 0 : Math.PI, a = Math.atan2(n.pos.y - e.drone.y, n.pos.x - e.drone.x) + side;
      const to = CITY[s.d].grid.nearestWalkable({ x: e.drone.x + Math.cos(a) * 4, y: e.drone.y + Math.sin(a) * 4 });
      if (i % 4 === 0 && dist(to, s.runner.pos) > 1) queue(s, { kind: 'walk', to });
      step(s);
    }
    return s.tail?.phase === 'own';
  };
  const SEEDS = [5, 6, 7, 8, 9, 10, 11, 12];
  it('changing sides when it blinks wins it; staying behind it does not', () => {
    expect(SEEDS.filter((k) => play(k, 1.5)).length).toBeGreaterThanOrEqual(6);
    expect(SEEDS.filter((k) => play(k, 0, false)).length).toBeLessThanOrEqual(1);
  });
  it('left alone it goes home with them', () => {
    const { s, n } = go();
    for (let i = 0; i < 1600 && s.tail; i++) { s.runner.pos = CITY[s.d].grid.nearestWalkable({ x: s.tail.drone.x - 14 * Math.cos(s.tail.face), y: s.tail.drone.y - 14 * Math.sin(s.tail.face) }); s.tail.sure = 0; step(s); }
    expect(s.tail).toBeNull(); expect(n.loyal).toBe(false); expect(n.asked).toBeGreaterThan(0);
  });
});

describe('when it has to wait', () => {
  it('a chase ends it, and so does letting them walk off alone', () => {
    const a = go(); a.s.hunters = newSim(5).hunters.slice(0, 1); Object.assign(a.s.hunters[0], { district: a.s.d, mode: 'chase', pos: { ...a.s.runner.pos }, chaseStart: a.s.t, chaseUntil: a.s.t + 60 }); step(a.s);
    expect(a.s.tail).toBeNull(); expect(a.n.asked! - a.s.t).toBeLessThanOrEqual(TAIL.again);
    const b = go(); for (let i = 0; i < 600 && b.s.tail; i++) step(b.s);
    expect(b.s.tail).toBeNull(); expect(b.n.loyal).toBe(false);
  });
  it('never the same favour twice in a row', () => {
    const { s } = scene(); tailReply(s, 1); s.t += 1440;
    const m = s.npcs.find((x) => !x.fixer && !x.staff && !x.contact && !x.informant && x.favour === undefined)!;
    Object.assign(m, { affinity: 2 }); askFavour(s, m);
    expect(s.tail).toBeNull();
  });
});
