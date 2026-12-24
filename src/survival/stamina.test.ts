// Hunters sprint with their own breath (decision 211): who runs when, and that the breath runs out.
import { describe, expect, it } from 'vitest';
import { RUN_STYLES, runStyle, wantsSprint, type RunStyle, type SprintView } from './stamina';
import { SPRINT, grid, hunterRuns, huntersHere, newSim, tick } from './sim';

const STYLES = Object.keys(RUN_STYLES) as RunStyle[];
const chase: SprintView = { mode: 'chase', tailing: false, gap: 20, toGo: 20, sees: true, youSprint: false, breath: 1, on: false };
const who = (v: SprintView) => STYLES.filter((k) => wantsSprint(k, v));

describe('who sprints when', () => {
  it('a chase: hotheads and pacers at once, stalkers up close, tacticians when you sprint', () => {
    expect(who(chase)).toEqual(['hothead', 'pacer']);
    expect(who({ ...chase, gap: 12 })).toEqual(['hothead', 'pacer', 'stalker']);
    expect(who({ ...chase, youSprint: true })).toEqual(['hothead', 'pacer', 'tactician']);
  });
  it('a pacer runs in bursts and never runs dry; a hothead empties the lot', () => {
    expect(wantsSprint('pacer', { ...chase, breath: 0.4, on: true })).toBe(true);
    expect(wantsSprint('pacer', { ...chase, breath: 0.4 })).toBe(false);
    expect(wantsSprint('pacer', { ...chase, breath: 0.2, on: true })).toBe(false);
    expect(wantsSprint('hothead', { ...chase, breath: 0.05, on: true })).toBe(true);
  });
  it('only suspicious: they run to catch up, keep half their breath, and a stalker never does; on patrol nobody runs', () => {
    const tail: SprintView = { ...chase, mode: 'investigate', tailing: true };
    expect(who(tail)).toEqual(['hothead', 'pacer', 'tactician']);
    expect(who({ ...tail, gap: 8 })).toEqual([]);
    expect(who({ ...tail, breath: 0.5, on: true })).toEqual([]);
    expect(who({ ...tail, tailing: false, role: 'block', toGo: 10 })).toEqual(['hothead', 'pacer', 'tactician']);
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
});
