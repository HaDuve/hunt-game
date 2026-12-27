import { describe, expect, it } from 'vitest';
import { CITY, GATES } from './city';
import { DAY, defaultSetup, huntersHere, newSim, shutIn, tick, useJoker, type SimState } from './sim';
import { bossOf, roadsShut } from './simCore';
import { SPEED_HUNT, speedCaught, speedSeen, type SpeedTarget } from './speedHunt';
import { hackPool, SPEED_JOKERS } from './jokers';
import { SPEED_IMPLANTS } from './rpg';
import { newMeta, planRun, settle } from './meta';
import { factors } from './story';
import { stepsOf } from './flow';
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
  s.speed = { day: 1, calls: 1, ready: 0, plan: null, judged: {}, hunt: { target, since: s.t, until: s.t + left, used: 0, hits: 0, next: s.t + SPEED_HUNT.first } };
  return s.speed.hunt!;
};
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

  it('only the boss calls one, at most twice a day, and hunters ask first', () => {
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
        const now = roadsShut(s);
        if (now && !on) { calls++; today++; expect(today).toBeLessThanOrEqual(SPEED_HUNT.perDay); expect(bossOf(s)).toBeTruthy(); }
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
    for (let i = 0; i < SPEED_HUNT.wait * 4 && !roadsShut(s); i++) tick(s, 0.25);
    expect(huntersHere(s).length).toBeGreaterThanOrEqual(Math.min(4, before + 1));
    expect(roadsShut(s)).toBe(true);
  });

  it('shuts every way out: road, metro and van', () => {
    const s = quiet(11), g = CITY[s.d].grid;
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
    run(s, SPEED_HUNT.first + 5);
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
    run(s, SPEED_HUNT.first + 1);
    const crew = huntersHere(s);
    expect(crew.filter((h) => h.mode === 'investigate' || h.mode === 'chase').length).toBeGreaterThanOrEqual(crew.length - 1);
    // Round you, not on one heap.
    const at = crew.filter((h) => h.role === 'block').map((h) => h.target!);
    expect(at.length).toBeGreaterThan(1);
    expect(Math.max(...at.map((p) => dist(p, at[0])))).toBeGreaterThan(8);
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
    expect(SPEED_JOKERS.every((j) => hackPool({ speedKit: true }).includes(j))).toBe(true);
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
    const s = quiet(29);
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
