// Hunters sprint with their own breath (decisions 211 and 312): who runs when, that the breath runs out, and what running dry costs.
import { describe, expect, it } from 'vitest';
import { HUNTER_SPRINT, RUN_STYLES, dashes, isClose, needsRest, runStyle, wantsSprint, type SprintView } from './stamina';
import { HUNTERS_PER_DISTRICT, SPRINT, grid, hunterRuns, huntersHere, newSim, queue, setSprint, tick } from './sim';

const chase: SprintView = { mode: 'chase', sure: true, gap: 20, toGo: 20, sees: true, losing: false, dash: false, breath: 1, resting: false, on: false };
const who = (v: SprintView) => RUN_STYLES.filter((k) => wantsSprint(k, v));

describe('who sprints when', () => {
  it('a third of the hunters each, mixed in every district', () => {
    const s = newSim(5), n = RUN_STYLES.map((k) => s.hunters.filter((h) => runStyle(h) === k).length);
    expect(Math.max(...n) - Math.min(...n)).toBeLessThanOrEqual(1);
    expect(HUNTERS_PER_DISTRICT).toBeGreaterThan(1);
    for (const d of new Set(s.hunters.map((h) => h.district))) expect(new Set(s.hunters.filter((h) => h.district === d).map(runStyle)).size).toBeGreaterThan(1);
  });
  it('a chase: aggressive and smart ones sprint, careful ones only when they would lose you', () => {
    expect(who(chase)).toEqual(['aggressive', 'smart']);
    expect(who({ ...chase, losing: true })).toEqual(['aggressive', 'careful', 'smart']);
    expect(who({ ...chase, sees: false, losing: true })).toEqual(['aggressive', 'careful', 'smart']);
  });
  it('a chase opens with a sprint by all of them, down to 20% breath, rested or not', () => {
    expect(who({ ...chase, dash: true, resting: true })).toEqual(['aggressive', 'careful', 'smart']);
    expect(who({ ...chase, mode: 'investigate', dash: true, gap: 3 })).toEqual([]);
    expect(dashes(false, true, 1)).toBe(true);
    expect(dashes(true, false, 0.21)).toBe(true);
    expect(dashes(true, false, 0.2)).toBe(false);
    expect(dashes(false, false, 1)).toBe(false);
  });
  it('really close is 6 tiles in sight, and counts again only after more than 12', () => {
    expect(isClose(6, true, false)).toBe(true);
    expect(isClose(6, false, false)).toBe(false);
    expect(isClose(7, true, false)).toBe(false);
    expect(isClose(12, false, true)).toBe(true);
    expect(isClose(13, true, true)).toBe(false);
  });
  it('an aggressive one runs on the last of their breath', () => {
    expect(wantsSprint('aggressive', { ...chase, breath: 0.01, on: true })).toBe(true);
  });
  it('a smart one runs down to 10%, waits for 80%, and goes again', () => {
    expect(HUNTER_SPRINT.smart).toEqual({ stop: 0.1, go: 0.8 });
    expect(needsRest('smart', 0.11, false)).toBe(false);
    expect(needsRest('smart', 0.1, false)).toBe(true);
    expect(needsRest('smart', 0.79, true)).toBe(true);
    expect(needsRest('smart', 0.8, true)).toBe(false);
    expect(needsRest('aggressive', 0.05, true) || needsRest('careful', 0.05, true)).toBe(false);
    expect(wantsSprint('smart', { ...chase, resting: true, breath: 0.5 })).toBe(false);
  });
  it('highly suspicious: the same, until they are close', () => {
    const sure: SprintView = { ...chase, mode: 'investigate' };
    expect(who(sure)).toEqual(['aggressive', 'smart']);
    expect(who({ ...sure, losing: true })).toEqual(['aggressive', 'careful', 'smart']);
    expect(who({ ...sure, gap: 6 })).toEqual([]);
    expect(who({ ...sure, gap: 6, on: true })).toEqual(['aggressive', 'smart']);
    expect(who({ ...sure, gap: 3, on: true })).toEqual([]);
  });
  it('only looking around: they run to their place in a hunt but keep half their breath, a careful one never does; on patrol nobody runs', () => {
    const post: SprintView = { ...chase, mode: 'investigate', sure: false, role: 'block', toGo: 10 };
    expect(who(post)).toEqual(['aggressive', 'smart']);
    expect(who({ ...post, breath: 0.5, on: true })).toEqual([]);
    expect(who({ ...post, role: undefined })).toEqual([]);
    expect(who({ ...chase, mode: 'patrol', losing: true })).toEqual([]);
  });
});

describe('a hunter\'s breath in play', () => {
  it('an aggressive one sprints after you, runs out, slows down and gets it back', () => {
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
    s.hunters = [h]; h.id = 3; h.rank = 0; h.nemesis = undefined;
    h.pos = { ...g.nearestWalkable({ x: 12, y: 12 }) }; h.path = [];
    s.runner.hiding = true;
    const look = (suspicion: number) => {
      h.mode = 'investigate'; h.target = { ...g.nearestWalkable({ x: h.pos.x + 16, y: h.pos.y }) }; h.tz = 0; h.giveUpAt = s.t + 99; h.suspicion = suspicion;
      tick(s, 0.25);
      return !!h.sprint;
    };
    expect(look(20)).toBe(false);
    expect(look(80)).toBe(true);
  });
});

describe('the other two in play', () => {
  /** You run down a long open street with one hunter some way behind, who has you in sight. The breath they had, tick by tick. */
  const after = (id: number, mins: number) => {
    const s = newSim(5), g = grid(s), h = huntersHere(s)[0], seen: { breath: number; sprint: boolean }[] = [];
    s.hunters = [h]; h.id = id; h.rank = 0; h.nemesis = undefined; s.runner.hiding = true;
    const ends = [g.nearestWalkable({ x: 12, y: 12 }), g.nearestWalkable({ x: g.W - 12, y: g.H - 12 })];
    h.pos = { ...ends[0] }; h.path = [];
    for (let t = 0, to = 1; t < mins; t += 0.25) {
      s.runner.needs = { thirst: 100, hunger: 100, energy: 100 };
      if (Math.hypot(h.pos.x - ends[to].x, h.pos.y - ends[to].y) < 5) { to = 1 - to; h.path = []; h.repathAt = 0; }
      s.hunt = null; h.role = undefined; h.mode = 'chase'; h.target = { ...ends[to] }; h.tz = 0; h.chaseUntil = h.giveUpAt = s.t + 99;
      tick(s, 0.25);
      seen.push({ breath: h.breath!, sprint: !!h.sprint });
    }
    return { seen, winded: !!h.winded };
  };
  it('a smart one stops at 10%, rests to 80% and sprints again, never out of breath', () => {
    const { seen } = after(5, 160);
    expect(Math.min(...seen.map((x) => x.breath))).toBeGreaterThan(0);
    const stop = seen.findIndex((x, i) => i > 0 && !x.sprint && seen[i - 1].sprint && x.breath < 15), go = seen.findIndex((x, i) => i > stop && x.sprint);
    expect(stop).toBeGreaterThan(0); expect(go).toBeGreaterThan(stop);
    expect(seen[go - 1].breath).toBeGreaterThan(75);
  });
  it('a careful one sprints when they have lost you, and saves their breath while they see you in the open', () => {
    expect(after(4, 5).seen.at(-1)!.sprint).toBe(true);
    const s = newSim(5), g = grid(s), h = huntersHere(s)[0];
    s.hunters = [h]; h.id = 4; h.rank = 0; h.nemesis = undefined; h.breath = 100; h.chasing = { dash: false, close: false };
    // Somewhere they can see you from ten tiles away, both on the street.
    const at = g.nearestWalkable({ x: Math.round(s.runner.pos.x), y: Math.round(s.runner.pos.y) });
    const from = [[10, 0], [-10, 0], [0, 10], [0, -10]].map(([x, y]) => ({ x: at.x + x, y: at.y + y })).find((p) => g.walkable(p) && g.lineOfSight(p, at))!;
    expect(from).toBeTruthy();
    const ran = (vel: { x: number; y: number }) => {
      h.pos = { ...from }; h.path = []; h.repathAt = 0; h.sprint = false; h.blindUntil = 0;
      h.mode = 'chase'; h.suspicion = 100; h.target = { ...at }; h.tz = 0; h.chaseStart = s.t; h.chaseUntil = h.giveUpAt = s.t + 99;
      s.runner.pos = { ...at }; s.rPrev = { x: at.x - vel.x * 0.25, y: at.y - vel.y * 0.25 }; s.rVel = vel;
      tick(s, 0.25);
      return !!h.sprint;
    };
    expect(ran({ x: 0, y: 0 })).toBe(false);
    // The chase just began: they sprint whatever you do, until 20% is left.
    h.chasing = undefined;
    expect(ran({ x: 0, y: 0 })).toBe(true);
    h.breath = 21; expect(ran({ x: 0, y: 0 })).toBe(true);
    h.breath = 19; expect(ran({ x: 0, y: 0 })).toBe(false);
    // Really close: again.
    h.breath = 60; h.chasing = { dash: false, close: false };
    from.x = at.x + (from.x - at.x) / 2; from.y = at.y + (from.y - at.y) / 2;
    expect(ran({ x: 0, y: 0 })).toBe(true);
    // Fast enough that you would be out of range before they know it.
    expect(ran({ x: (at.x - from.x) * 2, y: (at.y - from.y) * 2 })).toBe(true);
  });
});

describe('running dry (decision 312)', () => {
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
