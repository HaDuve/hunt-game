// Hunters sprint with their own breath (decisions 211 and 311): who runs when, that the breath runs out, and what running dry costs.
import { describe, expect, it } from 'vitest';
import { RUN_STYLES, runStyle, wantsSprint, type RunStyle, type SprintView } from './stamina';
import { SPRINT, grid, hunterRuns, huntersHere, newSim, queue, setSprint, tick } from './sim';

const STYLES = Object.keys(RUN_STYLES) as RunStyle[];
const chase: SprintView = { mode: 'chase', sure: true, gap: 20, toGo: 20, sees: true, youSprint: false, breath: 1, on: false };
const who = (v: SprintView) => STYLES.filter((k) => wantsSprint(k, v));

describe('who sprints when', () => {
  it('a chase: rested, everyone goes at once and runs until there is nothing left', () => {
    expect(who(chase)).toEqual(STYLES);
    expect(who({ ...chase, breath: 0.02, on: true })).toEqual(STYLES);
    expect(who({ ...chase, sees: false, breath: 0.02, on: true })).toEqual(STYLES);
  });
  it('on half a breath: hotheads go at once, stalkers up close, tacticians when you sprint, pacers wait until they are rested', () => {
    const half = { ...chase, breath: 0.5 };
    expect(who(half)).toEqual(['hothead']);
    expect(who({ ...half, gap: 12 })).toEqual(['hothead', 'stalker']);
    expect(who({ ...half, youSprint: true })).toEqual(['hothead', 'tactician']);
  });
  it('highly suspicious: all of them sprint until they are close, on whatever breath they have', () => {
    const sure: SprintView = { ...chase, mode: 'investigate' };
    expect(who(sure)).toEqual(STYLES);
    expect(who({ ...sure, breath: 0.1, on: true })).toEqual(STYLES);
    expect(who({ ...sure, gap: 6 })).toEqual([]);
    expect(who({ ...sure, gap: 6, on: true })).toEqual(STYLES);
    expect(who({ ...sure, gap: 3, on: true })).toEqual([]);
  });
  it('only looking around: they run to their place in a hunt but keep half their breath, and a stalker never does; on patrol nobody runs', () => {
    const post: SprintView = { ...chase, mode: 'investigate', sure: false, role: 'block', toGo: 10 };
    expect(who(post)).toEqual(['hothead', 'pacer', 'tactician']);
    expect(who({ ...post, breath: 0.5, on: true })).toEqual([]);
    expect(who({ ...post, role: undefined })).toEqual([]);
    expect(who({ ...chase, mode: 'patrol' })).toEqual([]);
  });
  it('style follows the nemesis, then the rank, then the person', () => {
    expect(runStyle({ id: 0, nemesis: { traits: ['sprinter'], read: 'sprint' } })).toBe('tactician');
    expect(runStyle({ id: 1, nemesis: { traits: ['sprinter'] } })).toBe('hothead');
    expect(runStyle({ id: 0, rank: 1 })).toBe('tactician');
    expect(runStyle({ id: 0, rank: 2 })).toBe('stalker');
    expect(new Set([3, 4, 5].map((id) => runStyle({ id }))).size).toBe(3);
  });
});

describe('a hunter\'s breath in play', () => {
  it('a hothead sprints after you, runs out, slows down and gets it back', () => {
    const s = newSim(5), g = grid(s), h = huntersHere(s)[0];
    s.hunters = [h]; h.id = 3; h.rank = 0; h.nemesis = undefined;
    // Two far ends of the district, so there is always somewhere to run.
    const ends = [g.nearestWalkable({ x: 12, y: 12 }), g.nearestWalkable({ x: g.W - 12, y: g.H - 12 })];
    h.pos = { ...ends[0] }; h.path = [];
    s.runner.hiding = true;
    const go = (mins: number, until: () => boolean) => {
      const t0 = s.t;
      while (s.t - t0 < mins && !until()) {
        s.runner.needs = { thirst: 100, hunger: 100, energy: 100 };
        s.hunt = null; h.role = undefined; h.mode = 'chase'; h.target = { ...ends[1] }; h.tz = 0; h.chaseUntil = h.giveUpAt = s.t + 99;
        tick(s, 0.25);
      }
      return s.t - t0;
    };
    go(2, () => !!h.sprint);
    expect(h.sprint).toBe(true); expect(hunterRuns(s, h)).toBe(true);
    const lasted = go(60, () => !!h.winded);
    expect(h.winded).toBe(true);
    expect(lasted).toBeGreaterThan(SPRINT.lasts * 0.8); expect(lasted).toBeLessThan(SPRINT.lasts * 1.2);
    go(1, () => false);
    expect(h.sprint).toBe(false);
    go(SPRINT.recover, () => !h.winded);
    expect(h.winded).toBe(false); expect(h.breath!).toBeGreaterThanOrEqual(SPRINT.back);
  });
  it('a hunter who is fairly sure of you sprints to catch up', () => {
    const s = newSim(5), g = grid(s), h = huntersHere(s)[0];
    s.hunters = [h]; h.id = 5; h.rank = 0; h.nemesis = undefined;
    h.pos = { ...g.nearestWalkable({ x: 12, y: 12 }) }; h.path = [];
    s.runner.hiding = true;
    const look = (suspicion: number) => {
      h.mode = 'investigate'; h.target = { ...g.nearestWalkable({ x: g.W - 12, y: g.H - 12 }) }; h.tz = 0; h.giveUpAt = s.t + 99; h.suspicion = suspicion;
      tick(s, 0.25);
      return !!h.sprint;
    };
    expect(look(20)).toBe(false);
    expect(look(80)).toBe(true);
  });
});

describe('running dry (decision 311)', () => {
  /** Breath you get back in 10 minutes of standing still. */
  const back = (s: ReturnType<typeof newSim>) => {
    setSprint(s, false); s.runner.path = []; s.runner.queue = []; s.hunters = [];
    const from = s.runner.breath!, t0 = s.t;
    while (s.t - t0 < 10 - 1e-9) { s.runner.needs = { thirst: 100, hunger: 100, energy: 100 }; tick(s, 0.25); }
    return s.runner.breath! - from;
  };
  /** Sprints until `left` breath is left. */
  const until = (left: number) => {
    const s = newSim(5), g = grid(s), ends = [g.nearestWalkable({ x: 12, y: 12 }), g.nearestWalkable({ x: g.W - 12, y: g.H - 12 })];
    s.hunters = [];
    setSprint(s, true);
    for (let i = 0; i < 400 && (s.runner.breath ?? 100) > left; i++) { if (!s.runner.path.length) queue(s, { kind: 'walk', to: ends[i % 2] }); tick(s, 0.25); }
    expect(s.runner.breath!).toBeLessThanOrEqual(left);
    return s;
  };
  it('out of breath, you get it back 10% slower than if you had stopped before', () => {
    const early = back(until(5)), dry = back(until(0));
    expect(early).toBeGreaterThan(0);
    expect(dry / early).toBeCloseTo(0.9, 5);
  });
  it('it lasts until you are full or sprint again and stop in time', () => {
    const s = until(0);
    s.runner.breath = 60; s.runner.winded = false;
    const slow = back(s);
    setSprint(s, true); queue(s, { kind: 'walk', to: grid(s).nearestWalkable({ x: 12, y: 12 }) });
    for (let i = 0; i < 8; i++) tick(s, 0.25);
    expect(back(s)).toBeGreaterThan(slow * 1.05);
  });
  it('hunters too', () => {
    const gain = (dry: boolean) => {
      const s = newSim(5), h = huntersHere(s)[0];
      s.hunters = [h]; s.runner.hiding = true; h.breath = 40; h.dry = dry;
      tick(s, 0.25);
      return h.breath! - 40;
    };
    expect(gain(false)).toBeGreaterThan(0);
    expect(gain(true) / gain(false)).toBeCloseTo(0.9, 5);
  });
});
