import { describe, expect, it } from 'vitest';
import { CITY, GATES } from './city';
import { DAY, defaultSetup, huntersHere, newSim, shutIn, tick, useJoker, type SimState } from './sim';
import { bossOf, huntOn, roadsShut } from './simCore';
import { SPEED_HUNT, speedCaught, speedSeen, type SpeedTarget } from './speedHunt';
import { hackPool, SPEED_JOKERS } from './jokers';
import { SPEED_IMPLANTS } from './rpg';
import { newMeta, planRun, settle } from './meta';
import { STORY_RULES } from './custom';
import { factors } from './story';
import { stepsOf } from './flow';
import { roadblocks } from './render';
import { centre, dist } from './world';

const run = (s: SimState, minutes: number) => { for (let i = 0; i < minutes * 4 && !s.result; i++) tick(s, 0.25); };
/** A run with nobody in your way: every hunter stands far off and sees nothing. */
const quiet = (seed = 7, setup = defaultSetup()) => {
  const s = newSim(seed, setup);
  s.runner.needs = { hunger: 100, thirst: 100, energy: 100 };
  for (const h of s.hunters) h.blindUntil = 1e9;
  for (const x of s.rivals ?? []) { x.next = 1e9; x.moveAt = 1e9; }
  s.ping.next = 1e9;
  return s;
};
/** A speedhunt is on, after `target`. */
const hunted = (s: SimState, target: SpeedTarget, left: number = SPEED_HUNT.lasts) => {
  s.speed = { day: 1, calls: 1, ready: 0, plan: null, judged: {}, hunt: { target, d: s.d, since: s.t, until: s.t + left, used: 0, hits: 0, next: s.t + 20 } };
  return s.speed.hunt!;
};
/** Custom Mode with every way out shut during one. */
const SHUT = { ...defaultSetup(), custom: { ...STORY_RULES, speedShuts: true } };
/** Nobody but the boss, and the boss far away: the pings run their course. */
const alone = (s: SimState) => { const b = bossOf(s)!; b.district = (s.d + 1) % CITY.length; s.hunters = [b]; return s; };
const said = (s: SimState) => s.toasts.map((x) => x.text || x.say || '').join('\n');

describe('speedhunt (owner, Dec 2026)', () => {
  it('pings one hacker at most 4 times in at most 8 hours, and everybody sees the count', () => {
    for (const seed of [1, 2, 3]) {
      const s = alone(quiet(seed)), h = hunted(s, 'you'), from = s.t, seen: number[] = [];
      while (s.speed!.hunt && !s.result) { tick(s, 0.25); const q = speedSeen(s); if (q && q.ping !== seen[seen.length - 1]) seen.push(q.ping); }
      expect(seen.filter(Boolean)).toEqual([1, 2, 3, 4]);
      expect(h.used).toBe(SPEED_HUNT.pings);
      expect(s.t - from).toBeLessThanOrEqual(SPEED_HUNT.lasts + 1);
      for (const n of [1, 2, 3, 4]) expect(said(s) + s.log.map((e) => e.text).join('\n')).toMatch(new RegExp(`ping ${n}`));
    }
  });

  it('only the boss calls one, at most once a day, and hunters ask first', () => {
    let calls = 0, asked = 0;
    for (let seed = 20; seed < 27; seed++) {
      // You lie low and safe; the other hackers keep the hunters busy.
      const s = newSim(seed);
      s.hunters.forEach((h) => { h.blindUntil = 1e9; });
      let day = 0, today = 0, on = false;
      const heard = new Set<object>();
      for (let i = 0; i < 2 * DAY * 2 && !s.result; i++) {
        s.runner.needs = { hunger: 100, thirst: 100, energy: 90 };
        tick(s, 0.5);
        const d = Math.floor(s.t / DAY);
        if (d !== day) { day = d; today = 0; }
        const now = huntOn(s);
        if (now && !on) { calls++; today++; expect(today).toBeLessThanOrEqual(STORY_RULES.speedDaily); expect(bossOf(s)).toBeTruthy(); }
        on = now;
        for (const x of s.toasts) if (!heard.has(x)) { heard.add(x); if (/^📻 (Boss, I have|Boss, .* is close|Found )/u.test(x.say ?? '')) { asked++; expect(x.who?.id).not.toBe(bossOf(s)!.id); } }
      }
    }
    expect(calls).toBeGreaterThan(3);
    expect(asked).toBeGreaterThan(0);
    // No boss, no speedhunt.
    const s = quiet(5); s.hunters = s.hunters.filter((h) => h !== bossOf(s)); s.speed = undefined; run(s, 60);
    expect(s.speed).toBeUndefined();
  });

  it('calls hunters over from other districts before it starts', () => {
    const s = quiet(9), boss = bossOf(s)!;
    run(s, 5);
    s.speed!.plan = { target: 'you', d: s.d, at: { ...s.runner.pos }, since: s.t, need: 4 };
    s.speed!.ready = 0;
    s.hunters.forEach((h, i) => { h.district = h === boss || i % 3 === 0 ? s.d : (s.d + 1) % CITY.length; });
    const before = huntersHere(s).length;
    for (let i = 0; i < SPEED_HUNT.wait * 4 && !huntOn(s); i++) tick(s, 0.25);
    expect(huntersHere(s).length).toBeGreaterThanOrEqual(Math.min(4, before + 1));
    expect(huntOn(s)).toBe(true);
  });

  it('starts with its first ping, and shuts no road', () => {
    for (const target of ['you', 1] as const) {
      const s = alone(quiet(9));
      run(s, 5);
      if (target !== 'you') s.rivals![target].d = s.d;
      s.speed!.plan = { target, d: s.d, at: { ...s.runner.pos }, since: s.t, need: 0 };
      // A hunter has just seen you: it waits, whoever it is after.
      run(s, SPEED_HUNT.call - 3); s.track = { ...s.track!, d: s.d, at: { ...s.runner.pos }, t: s.t }; run(s, SPEED_HUNT.lost - 1);
      expect(speedSeen(s)).toBeNull(); expect(said(s)).not.toMatch(/🚧|📡 Speedhunt/u);
      let i = 0; for (; i < 40 && !huntOn(s); i++) tick(s, 0.25);
      expect(speedSeen(s)).toMatchObject({ ping: 1, of: 4, until: s.speed!.hunt!.since + SPEED_HUNT.lasts });
      expect(s.ping.speed!.t).toBe(s.speed!.hunt!.since); expect(said(s)).toMatch(/ping 1\/4/);
      expect([roadsShut(s), shutIn(s)]).toEqual([false, false]);
    }
  });

  it('shuts every way out if Custom Mode says so: road, metro and van', () => {
    const s = quiet(11, SHUT), g = CITY[s.d].grid;
    hunted(s, 0);
    const side = (['N', 'E', 'S', 'W'] as const).find((q) => CITY[s.d].gates[q] !== undefined && CITY[s.d].gates[q] !== null)!;
    const edge = centre(GATES[side][0]);
    const home = s.d;
    s.runner.pos = g.nearestWalkable(edge);
    s.runner.queue = [{ kind: 'walk', to: edge }];
    run(s, 20);
    expect(s.travel).toBeNull();
    expect(s.d).toBe(home);
    for (const spot of ['subway', 'van'] as const) {
      const at = g.spots(spot === 'subway' ? 'S' : 'V')[0];
      if (!at) continue;
      s.runner.pos = { ...g.nearestWalkable(at) }; s.runner.queue = []; s.runner.path = [];
      expect(stepsOf(s, { kind: 'spot', spot, p: at }).map((q) => q.id)).toEqual(['shut']);
      s.runner.queue = [{ kind: 'spot', at, spot, verb: 'go', dest: (s.d + 1) % CITY.length }];
      s.speed!.saidShut = 0;
      run(s, 8);
      expect(s.travel ?? s.onboard ?? null).toBeNull();
      expect(said(s)).toMatch(/No way out/);
    }
    // It ends, and the roads are open again.
    s.speed!.hunt = null;
    expect(shutIn(s)).toBe(false);
  });

  it('never says who it is after, unless you have a way to know', () => {
    const s = quiet(13);
    hunted(s, 'you');
    expect(speedSeen(s)).toMatchObject({ ping: 0, of: 4, target: null, name: null });
    run(s, 25);
    expect(speedSeen(s)!.ping).toBe(1);
    expect(speedSeen(s)!.target).toBeNull();
    expect(said(s)).not.toMatch(/after you/);
    const o = quiet(13, { ...defaultSetup(), perks: ['bosstap'] });
    hunted(o, 1).heard = true;
    expect(speedSeen(o)!.name).toBe(o.rivals![1].name);
  });

  it('sends everyone in the district to a ping that found you', () => {
    const s = quiet(17);
    s.hunters.forEach((h) => { h.district = s.d; h.mode = 'patrol'; });
    hunted(s, 'you');
    run(s, 21);
    const crew = huntersHere(s);
    expect(crew.filter((h) => h.mode === 'investigate' || h.mode === 'chase').length).toBeGreaterThanOrEqual(crew.length - 1);
    // Round you, not on one heap.
    const at = crew.filter((h) => h.role === 'block').map((h) => h.target!);
    expect(at.length).toBeGreaterThan(1);
    expect(Math.max(...at.map((p) => dist(p, at[0])))).toBeGreaterThan(8);
  });

  it('goes on when you leave the district: the next ping finds you there, and every hunter follows', () => {
    const s = quiet(17), home = s.d, there = (home + 1) % CITY.length, h = hunted(s, 'you');
    // The crew that hunted you is still at it where you were.
    s.hunters.forEach((x, i) => { x.district = i % 4 ? home : (home + 2) % CITY.length; x.mode = 'investigate'; x.role = 'search'; });
    run(s, 15);
    s.jokers = ['gatecrash']; useJoker(s, 0);
    s.travel = { mode: 'walk', from: home, to: there, depart: s.t, arrive: s.t + 15, at: { ...CITY[there].streets[40] } };
    // No ping on the road: it waits till you are there.
    run(s, 14);
    expect(s.travel).toBeTruthy(); expect(h.used).toBe(0); expect(h.next).toBeLessThan(s.t);
    run(s, 3);
    expect(s.d).toBe(there); expect(s.speed!.hunt).toBe(h); expect(h.used).toBe(1); expect(h.d).toBe(there);
    expect(huntersHere(s)).toHaveLength(0);
    run(s, 25);
    expect(huntersHere(s)).toHaveLength(s.hunters.length);
    expect(said(s).match(/The whole crew follows the ping/g)).toHaveLength(1);
    // In by more than one road where there is more than one, and not all to one spot.
    const at = huntersHere(s).map((x) => x.pos);
    expect(Math.max(...at.map((p) => dist(p, at[0])))).toBeGreaterThan(8);
    // It takes all four pings, wherever you are (nobody left to grab you meanwhile).
    s.hunters = [];
    run(s, SPEED_HUNT.lasts);
    expect(h.used).toBe(SPEED_HUNT.pings);
  });
});

describe('the barriers on the street', () => {
  it('stand across every way out, and swing clear of it for gatecrash.exe', () => {
    newSim(1);
    for (const d of CITY) {
      const g = d.grid, shut = roadblocks(d, g), open = roadblocks(d, g, 1);
      expect(shut).toHaveLength(Object.keys(d.gates).length * 3 + (d.hasSubway ? 1 : 0));
      shut.forEach((b, i) => {
        expect(Math.min(Math.abs(b.ax), Math.abs(b.ay))).toBe(0);
        const o = open[i];
        // Nearly at a right angle now, on the same post.
        expect(Math.abs(b.ax * o.ax + b.ay * o.ay)).toBeLessThan(0.2);
        expect(o.x - o.ax * 0.42).toBeCloseTo(b.x - b.ax * 0.42, 5); expect(o.y - o.ay * 0.42).toBeCloseTo(b.y - b.ay * 0.42, 5);
      });
    }
  });
});

describe('what you learn from a speedhunt', () => {
  it('getting caught in one is on the end screen and unlocks its mod, hacks and implants', () => {
    const s = quiet(19), h = hunted(s, 'you');
    h.used = 2; h.hits = 1;
    expect(speedCaught(s)).toEqual({ ping: 2, of: 4 });
    // One that never found you, or that is after somebody else, is not what got you.
    expect(speedCaught({ ...s, speed: { ...s.speed!, hunt: { ...h, hits: 0 } } })).toBeUndefined();
    expect(speedCaught({ ...s, speed: { ...s.speed!, hunt: { ...h, target: 1 } } })).toBeUndefined();
    s.runner.pos = { ...huntersHere(s)[0].pos };
    Object.assign(huntersHere(s)[0], { mode: 'chase', chaseUntil: 1e9, blindUntil: 0, suspicion: 100 });
    run(s, 10);
    expect(s.result?.kind).toBe('caught');
    expect(factors(s, s.log[s.log.length - 1])[0].key).toBe('speedhunt');
    expect(s.rpg!.stats?.speedhunts).toBe(1);
    const m = newMeta();
    expect(planRun(m, 1).speedKit).toBeFalsy();
    const sum = { kind: 'caught' as const, days: 1, shards: 0, cause: null, start: CITY[0].key, catcher: null, habits: undefined, nemesisInPlay: false, feats: { speedhunts: 1 }, loyal: [], met: [] };
    const out = settle(m, sum as never, 3);
    expect(out.speedKit).toBe(true);
    expect(out.got).toContainEqual({ kind: 'perk', key: 'bosstap' });
    expect(planRun(m, 2).speedKit).toBe(true);
    // Only the first time is news.
    expect(settle(m, sum as never, 4).speedKit).toBeUndefined();
  });

  it('they stay out of the draft and the level-ups until then', () => {
    expect(hackPool({}).some((j) => SPEED_JOKERS.includes(j))).toBe(false);
    expect(SPEED_JOKERS.every((j) => hackPool({ ...SHUT, speedKit: true }).includes(j))).toBe(true);
    // Nothing to crash on open roads.
    expect(hackPool({ speedKit: true }).filter((j) => SPEED_JOKERS.includes(j))).toEqual(['scapegoat']);
    expect(SPEED_IMPLANTS).toHaveLength(2);
  });

  it('scapegoat.exe turns it on somebody else; without a speedhunt it stays in your deck', () => {
    const s = quiet(23);
    s.jokers = ['scapegoat', 'gatecrash'];
    expect(useJoker(s, 0)).toBe(false);
    expect(s.jokers).toEqual(['scapegoat', 'gatecrash']);
    const h = hunted(s, 'you');
    expect(useJoker(s, 0)).toBe(true);
    expect(h.target).not.toBe('you');
    expect(speedSeen(s)!.name).toBe(s.rivals![h.target as number].name);
  });

  it('gatecrash.exe opens the way out for you alone', () => {
    const s = quiet(29, SHUT);
    s.jokers = ['gatecrash'];
    hunted(s, 0);
    expect(shutIn(s)).toBe(true);
    expect(useJoker(s, 0)).toBe(true);
    expect(shutIn(s)).toBe(false);
    expect(roadsShut(s)).toBe(true);
    run(s, 61);
    expect(shutIn(s)).toBe(true);
  });

  it('Faraday skin blanks every other ping', () => {
    const s = alone(quiet(31));
    s.rpg!.skills.faraday = 1;
    const h = hunted(s, 'you');
    run(s, SPEED_HUNT.lasts);
    expect(h.used).toBe(4);
    expect(h.hits).toBeLessThanOrEqual(2);
    expect(s.log.filter((e) => /Speedhunt ping \d missed you/.test(e.text)).length).toBeGreaterThanOrEqual(2);
  });
});
