// Hunters go into a place and look when they have a reason (owner, Dec 2026, lookin.ts): suspicion, a ping close by, where they expect you, the beds at night.
import { describe, expect, it } from 'vitest';
import { CITY } from './city';
import { BEDS_LEAD, LOOK_IN, bedsDue, doorsOf, type Door, type LookWhy } from './lookin';
import { defaultSetup, huntHere, huntersHere, locked, newSim, placeAt, tick, type Hunter, type SimState } from './sim';
import { atPosts } from './testkit';
import { cellOf, dist, eq } from './world';

const SEEDS = [2, 5, 11];
/** A calm city at `hourNow` on day 2, one hunter in your district, and you on a couch far from everything. */
const quiet = (seed: number, hourNow: number) => {
  const s = atPosts(newSim(seed, defaultSetup()));
  s.t = 1440 + hourNow * 60;
  s.runner.needs = { hunger: 100, thirst: 100, energy: 60 };
  s.runner.look = 'visitor'; s.knownLook = null;
  s.ping.next = 1e9; s.ping.skipped = 1e8; s.ping.last = null; s.leads = []; s.walkers = []; s.walkerAt = 1e9; s.bedRounds = {};
  s.speed = { day: 2, calls: 9, ready: 1e9, plan: null, hunt: null, judged: {} };
  for (const x of s.rivals ?? []) { x.next = 1e9; x.moveAt = 1e9; }
  s.hunters.forEach((h, i) => { h.district = i ? (s.d + 1) % CITY.length : s.d; h.nemesis = undefined; });
  for (const d of doorsOf(CITY[s.d])) if (placeAt(CITY[s.d], d.cell) === 'shelter') (s.bedRounds ??= {})[`${s.d}:${d.cell.x},${d.cell.y}`] = 2;
  return { s, h: s.hunters[0] };
};
const away = (s: SimState) => { s.runner.sleep = { quality: 'couch', since: 1e9 }; s.runner.pos = CITY[s.d].grid.nearestWalkable({ x: 12, y: 12 }); };
const run = (s: SimState, until: () => boolean, minutes = 120) => { for (let i = 0; i < minutes * 4 && !until() && !s.result; i++) tick(s, 0.25); };
const openDoors = (s: SimState): Door[] => doorsOf(CITY[s.d]).filter((d) => !locked(s, d.cell) && placeAt(CITY[s.d], d.cell) !== 'shelter' && dist(d.step, { x: 12, y: 12 }) > 60);
const shelter = (s: SimState) => doorsOf(CITY[s.d]).find((d) => placeAt(CITY[s.d], d.cell) === 'shelter')!;
/** They go through that door, look, and come out again. */
const looksInside = (s: SimState, h: Hunter, d: Door, why: LookWhy) => {
  run(s, () => !!h.lookIn);
  expect(h.lookIn).toMatchObject({ why, cell: d.cell });
  run(s, () => h.lookIn?.since !== undefined);
  expect(cellOf(h.pos)).toEqual(d.cell);
  const from = s.t;
  run(s, () => !h.lookIn);
  expect(s.t - from).toBeGreaterThan(LOOK_IN.look - 1);
};

describe('a hunter with a reason goes in and looks', () => {
  it('suspicious: they lost you at a door', () => {
    for (const seed of SEEDS) {
      const { s, h } = quiet(seed, 12), d = openDoors(s)[0];
      away(s);
      h.pos = CITY[s.d].grid.nearestWalkable({ x: d.step.x + 2, y: d.step.y }); h.path = [];
      Object.assign(h, { mode: 'investigate', lead: 'somebody sprinting', target: { ...d.step }, giveUpAt: s.t + 45, repathAt: 0, suspicion: 60 });
      looksInside(s, h, d, 'suspicious');
      run(s, () => h.mode === 'patrol', 5);
      expect(h.mode).toBe('patrol');
      // And that was it: they don't stand at that door all day.
      run(s, () => !!h.lookIn, 60);
      expect(h.lookIn).toBeUndefined();
    }
  });

  it('nothing to do with you, no look: a car alarm by a shop is just that', () => {
    const { s, h } = quiet(5, 12), d = openDoors(s)[0];
    away(s);
    h.pos = { ...d.step }; h.path = [];
    Object.assign(h, { mode: 'investigate', lead: 'a car alarm', target: { ...d.step }, giveUpAt: s.t + 45, repathAt: 0 });
    run(s, () => !!h.lookIn, 30);
    expect(h.lookIn).toBeUndefined();
  });

  it('a ping nearby: they look into the open places in its circle, two each at most, and not into locked ones', () => {
    for (const seed of SEEDS) for (const night of [false, true]) {
      const { s, h } = quiet(seed, night ? 3 : 12), d = openDoors(s)[0] ?? null;
      away(s);
      if (!d) continue;
      h.pos = CITY[s.d].grid.nearestWalkable({ x: d.step.x + 6, y: d.step.y }); h.path = [];
      s.ping.decoy = { d: s.d, at: { ...d.step } }; s.ping.trail = []; s.ping.next = s.t;
      tick(s, 0.25);
      const seen: string[] = [];
      run(s, () => { if (h.lookIn && seen[seen.length - 1] !== `${h.lookIn.cell.x},${h.lookIn.cell.y}`) { expect(h.lookIn.why).toBe('ping'); expect(locked(s, h.lookIn.cell)).toBe(false); seen.push(`${h.lookIn.cell.x},${h.lookIn.cell.y}`); } return h.mode === 'patrol'; }, 200);
      expect(seen.length).toBeGreaterThan(0);
      expect(seen.length).toBeLessThanOrEqual(LOOK_IN.most);
      expect(new Set(seen).size).toBe(seen.length);
    }
  });

  it('expected position: a search after a chase goes through the places near where they expect you', () => {
    for (const seed of SEEDS) {
      const { s, h } = quiet(seed, 12), d = openDoors(s)[0];
      away(s);
      h.pos = { ...d.step }; h.path = [];
      s.hunt = { seen: { ...d.step }, at: { ...d.step }, eta: s.t, ux: 0, uy: 0, v: 0, d: s.d, since: s.t, phase: 'search', searchSince: s.t, until: s.t + 200, cut: null };
      Object.assign(h, { mode: 'investigate', role: 'search', lead: 'a search', target: null, giveUpAt: s.t + 200, repathAt: 0 });
      looksInside(s, h, d, 'expected');
      // Then the search goes on.
      expect(huntHere(s)).not.toBeNull();
      expect(h.role).toBe('search');
    }
  });

  it('beds at night: once a night somebody comes round to the shelter', () => {
    for (const seed of SEEDS) {
      const { s, h } = quiet(seed, 21), d = shelter(s), due = bedsDue(s.rng0, d.cell, 2);
      away(s); s.bedRounds = {};
      expect(due).toBeGreaterThanOrEqual(1440 + LOOK_IN.beds[0] * 60);
      expect(due).toBeLessThanOrEqual(1440 + LOOK_IN.beds[1] * 60);
      let rounds = 0, was = h.lookIn;
      run(s, () => { if (h.lookIn && h.lookIn !== was) { rounds++; expect(h.lookIn).toMatchObject({ why: 'beds', cell: d.cell }); expect(s.t).toBeGreaterThanOrEqual(due); } was = h.lookIn; return s.t > 2 * 1440 + 8 * 60; }, 12 * 60);
      expect(rounds).toBe(1);
    }
  });
});

describe('when you are in there', () => {
  /** You at `d`, a hunter two steps from its door with a reason to go in. */
  const visit = (seed: number, hourNow: number, pickDoor: (s: SimState) => Door) => {
    const { s, h } = quiet(seed, hourNow), d = pickDoor(s), g = CITY[s.d].grid;
    s.runner.pos = g.nearestWalkable({ x: d.cell.x * 8 + 3, y: d.cell.y * 8 + 4 }); s.runner.path = [];
    // A little way down the street, out of earshot.
    h.pos = CITY[s.d].streets.map((p) => ({ p, l: g.path(p, d.step).length })).filter((x) => dist(x.p, d.step) > LOOK_IN.warn + 6 && x.l > 0).sort((a, b) => a.l - b.l)[0].p;
    h.pos = { ...h.pos }; h.path = []; h.blindUntil = 0;
    return { s, h, d };
  };
  const said = (s: SimState, re: RegExp) => s.toasts.find((x) => re.test(x.text));

  it('asleep in a shelter bed: you wake as they come to the door, they look at you, and calm people may stay', () => {
    for (const seed of SEEDS) {
      const { s, h, d } = visit(seed, 21, shelter), due = bedsDue(s.rng0, d.cell, 2);
      s.bedRounds = {}; s.t = due - 0.5;
      s.runner.sleep = { quality: 'couch' }; s.runner.needs.energy = 20;
      run(s, () => !!h.lookIn, 5);
      expect(h.lead).toBe(BEDS_LEAD);
      run(s, () => !s.runner.sleep, 90);
      expect(said(s, /hunter is coming in here/)).toBeDefined();
      expect(h.lookIn!.since).toBeUndefined();
      run(s, () => !!h.tail, 40);
      expect(said(s, /stops at you: stay calm/)).toBeDefined();
      run(s, () => !h.tail, 40);
      expect(s.spotted ?? null).toBeNull();
      expect(s.result).toBeNull();
    }
  });

  it('back under the blanket: they pull it away', () => {
    const { s, h, d } = visit(5, 21, shelter);
    s.bedRounds = {}; s.t = bedsDue(s.rng0, d.cell, 2);
    run(s, () => h.lookIn?.told === true, 90);
    s.runner.sleep = { quality: 'couch' };
    run(s, () => !s.runner.sleep, 40);
    expect(said(s, /pulls your blanket away/)).toBeDefined();
  });

  it('behind the restroom door: they find you, and you get a moment to run', () => {
    let n = 0;
    for (const seed of SEEDS) {
      const { s, h, d } = visit(seed, 12, (x) => openDoors(x).find((o) => CITY[x.d].grid.rows[o.cell.y][o.cell.x] === 'c')!);
      s.runner.idle = { verb: 'restroom', spot: 'cafeIn', at: { ...s.runner.pos }, since: s.t };
      Object.assign(h, { mode: 'investigate', lead: 'somebody sprinting', target: { ...d.step }, giveUpAt: s.t + 90, repathAt: 0 });
      run(s, () => { if (s.runner.idle) s.runner.idle.since = s.t; return !!s.spotted; }, 120);
      expect(said(s, /hunter is coming in here/)).toBeDefined();
      expect(said(s, /about to look in here/)).toBeDefined();
      expect(s.spotted).not.toBeNull();
      expect(s.runner.idle ?? null).toBeNull();
      expect(s.result).toBeNull();
      expect(h.reelUntil).toBeGreaterThan(s.t);
      n++;
    }
    expect(n).toBe(SEEDS.length);
  });

  it('nobody goes in twice at once', () => {
    const { s } = quiet(5, 12), d = openDoors(s)[0];
    away(s);
    s.hunters.forEach((h, i) => { if (i < 3) { h.district = s.d; h.pos = { x: d.step.x, y: d.step.y }; h.path = []; Object.assign(h, { mode: 'investigate', lead: 'somebody sprinting', target: { ...d.step }, giveUpAt: s.t + 45, repathAt: 0 }); } });
    tick(s, 0.25); tick(s, 0.25);
    expect(huntersHere(s).filter((h) => h.lookIn && eq(h.lookIn.cell, d.cell))).toHaveLength(1);
  });
});
