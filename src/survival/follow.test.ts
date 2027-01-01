// A chase goes on in the next district (owner, Dec 2026): on foot as late as they were behind you, a van by their car, the metro on
// your train or on the next one (follow.ts).
import { describe, expect, it } from 'vitest';
import { CITY, GATES, type Side } from './city';
import { FOLLOW, carNow, dueIn, followPrey, sameTrain } from './follow';
import { LOOP, TRAVEL_MIN, defaultSetup, getOff, huntersHere, inChase, loopRisk, newSim, onYourHeels, queue, tick, type Hunter, type SimState } from './sim';
import { followed, threat } from './simCore';
import { VEH } from './traffic';
import { hqSlot } from './hq';
import { pocketEnd } from './transit';
import { type Pos, dist } from './world';

const plan = () => { const p = defaultSetup(); return { ...p, hq: hqSlot(p.keys, p.start) }; };
newSim(1, plan());
/** A quiet run with one hunter (or more) close behind you on the street, chasing. */
function chased(seed: number, at: Pos, n = 1, gap = 12, d = 0): SimState {
  const s = newSim(seed, plan()), g = CITY[d].grid;
  s.d = d; s.npcs = s.people[d]; s.ping.next = 1e12; s.rivals = [];
  // Out of their HQ and out on patrol, somewhere else.
  s.corp!.brief = undefined; s.corp!.breakAt = 1e12;
  for (const h of s.hunters) if (!h.op) { h.base = undefined; h.road = undefined; h.district = h.post = (d + 3) % CITY.length; h.mode = 'patrol'; h.path = []; }
  s.runner.pos = g.nearestWalkable(at);
  const reach = g.FLOOR.filter((p) => { const x = dist(p, s.runner.pos); return x > gap && x < gap + 3; });
  s.hunters.filter((h) => !h.op).slice(0, n).forEach((h, i) => { chase(s, h, reach.find((p) => g.path(p, s.runner.pos).length < gap * 1.5 + 4 + i * 3) ?? reach[i]); h.district = h.post = d; });
  s.chase = { since: s.t, near: 20, why: [], doing: undefined };
  return s;
}
function chase(s: SimState, h: Hunter, pos: Pos) {
  Object.assign(h, { mode: 'chase', pos: { ...pos }, path: [], suspicion: 100, chaseStart: s.t, chaseUntil: s.t + 90, giveUpAt: s.t + 60, blindUntil: 0, target: { ...s.runner.pos } });
}
const after = (s: SimState) => s.hunters.filter((h) => h.road?.why === 'chase');
const until = (s: SimState, ok: () => boolean, max = 4000) => { let i = 0; while (!ok() && !s.result && i++ < max) tick(s, 0.25); return ok(); };
const sideOf = (d: number) => (Object.keys(CITY[d].gates) as Side[]).find((k) => typeof CITY[d].gates[k] === 'number')!;
/** Try seeds until the dice fall as wanted. */
function seedFor(make: (seed: number) => SimState, ok: (s: SimState) => boolean): SimState {
  for (let i = 1; i < 90; i++) { const s = make(i); if (ok(s)) return s; }
  throw new Error('no such seed');
}

describe('a chase on foot into the next district', () => {
  const out = (seed: number, gap: number, n = 1) => { const side = sideOf(0); return chased(seed, pocketEnd(CITY[0].grid, side, 1), n, gap); };
  it('goes on: they come in by the same road, as much later as they were behind you', () => {
    const lags: number[] = [];
    for (const gap of [10, 30]) {
      const s = out(4, gap), h = s.hunters.find((x) => x.mode === 'chase')!, lag = onYourHeels(s)[0].lag;
      expect(until(s, () => !!s.travel, 20)).toBe(true);
      expect(s.chase).toBeTruthy(); expect(inChase(s)).toBe(true); expect(threat(s)).toBe('dodging');
      expect(h.road?.why).toBe('chase');
      const left = s.t, to = s.travel!.to, from = s.d;
      expect(until(s, () => !s.travel)).toBe(true);
      expect(s.d).toBe(to); expect(inChase(s)).toBe(true);
      expect(dueIn(s)!).toBeGreaterThan(0);
      // Out of the way, so they get in without a grab.
      expect(until(s, () => h.district === to)).toBe(true);
      expect(h.mode).toBe('chase');
      const took = s.t - left - TRAVEL_MIN.walk;
      expect(Math.abs(took - lag)).toBeLessThan(3);
      const side = (Object.keys(CITY[to].gates) as Side[]).find((k) => CITY[to].gates[k] === from)!;
      expect(Math.min(...GATES[side].map((_, i) => dist(h.pos, pocketEnd(CITY[to].grid, side, i))))).toBeLessThan(4);
      lags.push(took);
    }
    expect(lags[1]).toBeGreaterThan(lags[0] + 8);
  });
  it('a second crossing before they are in only makes them later', () => {
    const s = out(4, 30), h = s.hunters.find((x) => x.mode === 'chase')!;
    until(s, () => !!s.travel, 20); until(s, () => !s.travel);
    const due = dueIn(s)!, side = sideOf(s.d);
    s.runner.pos = pocketEnd(CITY[s.d].grid, side, 1);
    expect(onYourHeels(s)[0].lag).toBeGreaterThanOrEqual(due);
    until(s, () => !!s.travel, 20);
    expect(h.road?.to).toBe(s.travel!.to); expect(s.follow!.by).toHaveLength(1);
    expect(until(s, () => h.district === s.travel?.to || (!s.travel && h.district === s.d))).toBe(true);
    expect(h.mode).toBe('chase');
  });
  it('nobody after you: you leave as before, and nobody comes', () => {
    const s = out(4, 10); for (const h of s.hunters) if (h.mode === 'chase') { h.mode = 'patrol'; h.suspicion = 0; h.district = h.post = 3; } s.chase = null;
    until(s, () => !!s.travel, 20);
    expect(followed(s)).toBe(false); expect(s.follow ?? null).toBeNull();
  });
  it('called away by a speedhunt on the way, they do not come, and the chase is over', () => {
    const s = out(4, 30), h = s.hunters.find((x) => x.mode === 'chase')!;
    until(s, () => !!s.travel, 20);
    h.road = undefined; h.district = 3; h.mode = 'patrol';
    tick(s, 0.25);
    expect(s.follow).toBeNull(); expect(s.chase).toBeNull(); expect(inChase(s)).toBe(false);
  });
});

describe('a van with hunters after you', () => {
  const d = CITY.findIndex((c) => c.hasVans);
  const van = (seed: number, n = 2) => {
    const bay = CITY[d].grid.spots('V')[0], s = chased(seed, bay, n, 16, d);
    queue(s, { kind: 'spot', at: { ...bay }, spot: 'van', verb: 'go' });
    until(s, () => !!s.onboard, 80);
    until(s, () => s.onboard?.phase !== 'in', 80);
    return s;
  };
  it('a quarter of the time their car comes along', () => {
    let car = 0, rides = 0;
    for (let i = 1; i <= 100; i++) { const s = van(i); if (s.onboard?.phase !== 'drive' || !s.onboard.chased) continue; rides++; if (s.follow) car++; else { expect(s.chase).toBeNull(); expect(inChase(s)).toBe(false); } }
    expect(rides).toBeGreaterThan(80);
    expect(car / rides).toBeGreaterThan(0.13); expect(car / rides).toBeLessThan(0.37);
  }, 60000);
  it('it follows the van, stops behind it, and out they come', () => {
    const s = seedFor((i) => van(i + 20), (x) => !!x.follow?.car), crew = after(s).map((h) => h.id);
    expect(crew.length).toBeGreaterThan(0); expect(crew.length).toBeLessThanOrEqual(4);
    expect(carNow(s)?.kind).toBe('corp');
    expect(until(s, () => !!s.travel)).toBe(true);
    expect(s.leads.some((l) => l.d === s.travel!.to)).toBe(false);
    expect(until(s, () => !s.travel)).toBe(true);
    expect(s.follow?.car).toBeTruthy();
    let near = Infinity, last: Pos | null = null, jump = 0;
    until(s, () => {
      const c = carNow(s), v = s.traffic?.cars.find((x) => x.id === s.onboard?.car);
      if (c && v) near = Math.min(near, dist(c.pos, v.pos));
      if (c && last) jump = Math.max(jump, dist(c.pos, last));
      last = c ? { ...c.pos } : null;
      return s.follow?.car?.parked !== undefined;
    });
    expect(jump).toBeLessThan(FOLLOW.top * 0.25 + 0.5);
    expect(near).toBeGreaterThan((VEH.van.len + VEH.corp.len) / 2);
    expect(near).toBeLessThan(FOLLOW.behind + 1);
    // Nobody is out before you are.
    expect(until(s, () => !s.follow)).toBe(true);
    for (const id of crew) { const h = s.hunters[id]; expect(h.district).toBe(s.d); expect(h.mode).toBe('chase'); }
    expect(s.result).toBeFalsy();
    // The car goes about its own business after that.
    expect(s.traffic!.cars.find((v) => v.tail)?.stopUntil).toBeLessThan(Infinity);
  });
});

describe('the metro with hunters after you', () => {
  const d = CITY.findIndex((c) => c.hasSubway);
  const down = (seed: number, gap = 6, n = 2) => {
    const st = CITY[d].grid.spots('S')[0], s = chased(seed, st, n, gap, d);
    queue(s, { kind: 'spot', at: { ...st }, spot: 'subway', verb: 'go' });
    until(s, () => !!s.travel, 80);
    return s;
  };
  it('each minute late takes an eighth off the chance to be on your train', () => {
    expect(sameTrain(0)).toBe(1); expect(sameTrain(1)).toBeCloseTo(0.875); expect(sameTrain(4)).toBeCloseTo(0.5); expect(sameTrain(8)).toBe(0); expect(sameTrain(30)).toBe(0);
  });
  it('on your train a hunter goes through it: get off and they have lost you', () => {
    const s = seedFor((i) => down(i), (x) => x.travel?.loop?.hunter !== undefined), id = s.travel!.loop!.hunter!;
    expect(inChase(s)).toBe(true);
    s.ticket = true;
    expect(loopRisk(s)).toBeCloseTo(LOOP.risk[1] * 2);
    getOff(s);
    until(s, () => !s.travel);
    expect(s.follow).toBeNull(); expect(s.chase).toBeNull(); expect(inChase(s)).toBe(false);
    expect(s.hunters[id].mode).toBe('patrol'); expect(s.hunters[id].road?.why).toBe('post');
  });
  it('on your train: stay on and they have you, by the third station at the latest', () => {
    let k = 0;
    for (let i = 1; k < 5 && i < 40; i++) {
      const s = down(i);
      if (s.travel?.loop?.hunter === undefined) continue;
      k++;
      const id = s.travel.loop.hunter;
      let stops = 0;
      for (let j = 0; j < 80 * 4 && !s.result; j++) { stops = s.travel?.loop?.passed ?? stops; tick(s, 0.25); }
      expect(s.result).toMatchObject({ kind: 'caught', by: id });
      expect(stops).toBeLessThanOrEqual(3);
      expect(s.travel).toBeNull(); expect(s.hunters[id].district).toBe(s.d);
    }
    expect(k).toBe(5);
  });
  it('on your train: an implant gets you out of their hands, and that ends the chase too', () => {
    const s = seedFor((i) => down(i), (x) => x.travel?.loop?.hunter !== undefined);
    s.rpg!.skills.breaker = 1;
    until(s, () => !s.travel);
    expect(s.result).toBeNull(); expect(s.chase).toBeNull(); expect(inChase(s)).toBe(false);
  });
  it('on the next train: one group, eight minutes after you, and it only goes on if they still see you', () => {
    const next = () => seedFor((i) => down(i, 40, 6), (x) => x.follow?.train === 'next');
    for (const seen of [true, false]) {
      const s = next(), crew = after(s);
      expect(crew.length).toBeLessThanOrEqual(4); expect(crew.length).toBeGreaterThan(1);
      getOff(s); until(s, () => !s.travel);
      const at = s.t;
      expect(dueIn(s)).toBeCloseTo(FOLLOW.gap, 0);
      for (const h of huntersHere(s)) if (!h.op) h.district = h.post = (s.d + 2) % CITY.length;
      until(s, () => !s.onboard);
      if (!seen) { const g = CITY[s.d].grid, me = { ...s.runner.pos }; s.runner.pos = { ...g.FLOOR.filter((p) => dist(p, me) > 30 && !g.lineOfSight(p, me) && !g.lineOfSight(p, s.follow!.entry)).sort((a, b) => dist(b, me) - dist(a, me))[0] }; }
      expect(until(s, () => crew.every((h) => h.district === s.d), 60)).toBe(true);
      expect(s.t - at).toBeCloseTo(FOLLOW.gap, 0);
      until(s, () => !s.follow, 60);
      expect(inChase(s)).toBe(seen);
      expect(!!s.chase).toBe(seen);
    }
  });
  it('left behind: the chase is over at once', () => {
    const s = seedFor((i) => down(i, 40), (x) => !x.follow);
    expect(s.travel?.loop).toBeTruthy(); expect(inChase(s)).toBe(false); expect(s.chase).toBeNull();
  });
});

describe('a hunter after another hacker', () => {
  it('goes after them into the next district, looks for them there, and goes home again', () => {
    const s = chased(5, CITY[0].streets[0], 0), h = s.hunters.find((x) => !x.op)!;
    s.chase = null;
    Object.assign(h, { district: 0, post: 0, mode: 'patrol' });
    s.rivals = newSim(5, plan()).rivals;
    const x = s.rivals![0];
    Object.assign(x, { d: 1, caught: null, moveAt: 1e12, at: CITY[1].streets[0] });
    followPrey(s, h, x.id, 1, s.t + TRAVEL_MIN.walk);
    expect(h.district).toBe(-1); expect(inChase(s)).toBe(false);
    until(s, () => h.district === 1);
    expect(h.mode).toBe('investigate'); expect(h.post).toBe(0);
    expect(until(s, () => h.district === 0)).toBe(true);
    expect(s.trails).toEqual([]);
  });
});
