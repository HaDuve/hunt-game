// What a hunter makes of what they see: a cone of view (decision 320) in three zones, and one table of how odd each act is.
import { describe, expect, it } from 'vitest';
import { ACT_OF, EASED, MIND_K, ODD, ODD_CAP, type Act, type Mind, type Zone, mindOf, oddJump, oddRate, zoneAt } from './odd';
import { MIN_PER_SEC, VISION, actsNow, grid, huntersHere, looksAt, newSim, setSprint, swapLook, tick, watchOf, zonesOf, type SimState } from './sim';
import { HUNTER_VIEW, VIEW, dist } from './world';

const ACTS = Object.keys(ODD) as Act[], MINDS = Object.keys(MIND_K) as Mind[], ZONES: Zone[] = [0, 1, 2];
/** You as a worker in the open at noon, without daytime checks, and one hunter about `d` tiles off who faces you, or away. */
function scene(d: number, away = false) {
  const s = newSim(5), g = grid(s), r = s.runner, one = huntersHere(s)[0];
  s.t = 12 * 60; s.street = undefined; r.look = 'worker'; r.oocUntil = 0; r.path = []; s.rivals = []; s.traffic = undefined; s.walkers = [];
  s.ping.last = null; s.ping.next = 1e9; s.hunters = [one];
  s.npcs.forEach((n) => { n.pos = { x: 1e4, y: 1e4 }; n.path = []; });
  const open = g.FLOOR.filter((p) => g.cellAt(p) === '.'), fits = (p: { x: number; y: number }) => open.find((q) => Math.abs(dist(q, p) - d) < 1.5 && g.lineOfSight(q, p));
  r.pos = { ...open.find((p) => fits(p))! };
  const at = fits(r.pos)!, h = Object.assign(one, { pos: { ...at }, path: [], mode: 'patrol', target: null, suspicion: 0, blindUntil: 0, lead: null, climb: undefined, sweepAmp: 0 });
  h.heading = Math.atan2(r.pos.y - at.y, r.pos.x - at.x) + (away ? Math.PI : 0);
  return { s, h, r };
}
/** The hunter stands still and keeps looking the same way for `min` minutes. */
function hold({ s, h }: { s: SimState; h: ReturnType<typeof scene>['h'] }, min: number) {
  const at = { ...h.pos }, a = h.heading;
  for (let i = 0; i < min * 4; i++) { h.pos = { ...at }; h.path = []; h.heading = a; h.sweepAmp = 0; tick(s, 0.25); }
}

describe('the table', () => {
  it('is never odder further off, nor to a calmer hunter', () => {
    for (const k of ACTS) for (const row of [ODD[k].rate, ODD[k].jump ?? [0, 0, 0]]) { expect(row[0], k).toBeGreaterThanOrEqual(row[1]); expect(row[1], k).toBeGreaterThanOrEqual(row[2]); }
    for (const z of ZONES) for (let i = 1; i < MINDS.length; i++) expect(MIND_K[MINDS[i]][z]).toBeGreaterThanOrEqual(MIND_K[MINDS[i - 1]][z]);
  });
  it('has a row for every odd thing the game can catch you at', () => {
    expect(Object.values(ACT_OF).filter((k) => !ODD[k])).toEqual([]);
  });
  it('the oddest thing you do counts, times what is on their mind', () => {
    expect(oddRate(['walk', 'gear'], 1, 'regular')).toBe(ODD.gear.rate[1]);
    expect(oddRate(['walk', 'gear'], 1, 'high')).toBeCloseTo(ODD.gear.rate[1] * MIND_K.high[1]);
    expect(oddRate(['walk'], 1, 'chase')).toBe(0);
  });
  it('something only odd stops short of a chase from the middle and the far zone; a crime does not', () => {
    for (const k of ACTS.filter((a) => !ODD[a].proof)) for (const m of MINDS) { expect(oddJump(k, 1, m)).toBeLessThanOrEqual(ODD_CAP[1]); expect(oddJump(k, 2, m)).toBeLessThanOrEqual(ODD_CAP[2]); }
    expect(oddJump('steal', 0, 'high')).toBeGreaterThan(90);
  });
  it('a hunter goes from calm over searching, suspicious and highly suspicious to a chase', () => {
    const of = (mode: string, suspicion: number) => mindOf({ mode, suspicion });
    expect([of('patrol', 0), of('investigate', 0), of('patrol', 20), of('investigate', 60), of('chase', 100)]).toEqual(MINDS);
  });
});

describe('three zones', () => {
  it('end near, in the middle and where sight does, and a wrong outfit is odd in each by the table', () => {
    for (const [d, z] of [[9, 0], [28, 1], [50, 2]] as const) {
      const x = scene(d); x.r.look = 'hacker';
      expect(zoneAt(zonesOf(x.s, x.h), dist(x.h.pos, x.r.pos))).toBe(z);
      tick(x.s, 0.25);
      expect(x.h.suspicion).toBeCloseTo(ODD.gear.rate[z] * 0.25, 1);
    }
    expect(zonesOf(scene(28).s, scene(28).h).slice(1)).toEqual([VIEW, HUNTER_VIEW]);
  });
  it('a disguise is only looked at near', () => {
    const near = scene(9), middle = scene(28); hold(near, 1); hold(middle, 1);
    expect(near.h.suspicion).toBeGreaterThan(0); expect(middle.h.suspicion).toBe(0);
  });
  it('the same act weighs more on a hunter who is suspicious already', () => {
    const calm = scene(28), wary = scene(28); calm.r.look = wary.r.look = 'hacker'; wary.h.suspicion = 20;
    tick(calm.s, 0.25); tick(wary.s, 0.25);
    expect(wary.h.suspicion - 20).toBeGreaterThan(calm.h.suspicion * 1.3);
  });
  it('what you do shows in what the setting draws', () => {
    const { s, h, r } = scene(28);
    expect(watchOf(s, h)!.odds.map((o) => o > 0)).toEqual([true, false, false]);
    r.oocUntil = s.t + 30; r.oocWhat = 'stealing a jacket';
    expect(actsNow(s)).toContain('steal'); expect(watchOf(s, h)!.odds).toEqual(ODD.steal.rate);
  });
});

describe('the cone', () => {
  it('nobody sees you behind their back, but right behind them they do', () => {
    const back = scene(28, true), close = scene(VISION.round - 2, true);
    back.r.look = close.r.look = 'hacker';
    expect([looksAt(back.s, back.h, back.r.pos), looksAt(close.s, close.h, close.r.pos)]).toEqual([false, true]);
    hold(back, 1); tick(close.s, 0.25);
    expect(back.h.suspicion).toBe(0); expect(close.h.suspicion).toBeGreaterThan(0);
  });
  it('a change of clothes goes unseen behind their back', () => {
    const change = (x: ReturnType<typeof scene>) => {
      const n = x.s.npcs.find((q) => !q.staff)!; n.loyal = true; n.hostileUntil = 0; n.snubUntil = 0; n.laundry = { site: 0, leg: 'drop', until: 0 };
      for (let i = 0; i < 40 && x.r.look === 'worker'; i++) { n.bagUntil = 0; swapLook(x.s, n); }
      tick(x.s, 0.25); return x.h;
    };
    expect(change(scene(28)).suspicion).toBeGreaterThanOrEqual(ODD.change.jump![1]);
    expect(change(scene(28, true)).suspicion).toBe(0);
  });
  it('a noise is heard behind it, and they turn round', () => {
    const { s, h, r } = scene(28, true);
    r.did = [{ k: 'alarm', t: s.t, at: { ...r.pos } }]; tick(s, 0.25);
    expect(h.suspicion).toBeGreaterThanOrEqual(ODD.alarm.jump![1] - 5); expect(h).toMatchObject({ mode: 'investigate', lead: 'a car alarm' });
  });
});

describe('running and climbing in clothes no hunter knows (decision 351)', () => {
  /** Real seconds until they are sure, while you keep at it on the spot in full view (Infinity: not within 5). */
  function sureAfter(x: ReturnType<typeof scene>, act: 'sprint' | 'climb' | 'fence') {
    const { s, h, r } = x, at = { ...h.pos }, me = { ...r.pos }, a = h.heading;
    for (let i = 1; i <= 80; i++) {
      h.pos = { ...at }; h.path = []; h.heading = a; h.sweepAmp = 0; r.pos = { ...me }; r.breath = 100;
      if (act === 'sprint') { r.drive = { x: 0.01, y: 0 }; setSprint(s, true); } else { r.oocUntil = s.t + 20; r.oocWhat = act === 'climb' ? 'climbing a building' : 'hopping a fence'; }
      tick(s, 0.25);
      if (h.mode === 'chase') return i * 0.25 / MIN_PER_SEC;
    }
    return Infinity;
  }
  it('takes a hunter 2 to 3 seconds to be sure', () => {
    for (const act of ['sprint', 'climb', 'fence'] as const) expect(sureAfter(scene(9), act), act).toBeCloseTo(2, 0);
    for (const d of [28, 50]) { const n = sureAfter(scene(d), 'climb'); expect(n).toBeGreaterThanOrEqual(2); expect(n).toBeLessThanOrEqual(3.2); }
  });
  it('and just as long for one who was suspicious or tailing you already', () => {
    const wary = scene(9); wary.h.suspicion = 90; expect(sureAfter(wary, 'climb')).toBeGreaterThanOrEqual(1.9);
    for (const act of ['sprint', 'climb'] as const) for (const d of [9, 28]) {
      const x = scene(d); Object.assign(x.h, { mode: 'investigate', suspicion: 90, tail: { since: x.s.t, seenAt: x.s.t } });
      const n = sureAfter(x, act); expect(n, `${act} ${d}`).toBeGreaterThanOrEqual(1.9); expect(n, `${act} ${d}`).toBeLessThanOrEqual(3.2);
    }
  });
  it('one look only makes them wonder', () => {
    const { s, h, r } = scene(9); r.did = [{ k: 'climb', t: s.t, at: { ...r.pos } }]; r.oocUntil = s.t + 20; r.oocWhat = 'climbing a building';
    tick(s, 0.25); expect(h.suspicion).toBeGreaterThan(20); expect(h.suspicion).toBeLessThanOrEqual(EASED.jump + 5);
  });
  it('is as fast as ever in hacker gear, in an outfit they know, and with a crime on top', () => {
    const gear = scene(9), known = scene(9), thief = scene(9);
    gear.r.look = 'hacker'; known.s.knownLook = 'worker'; thief.r.oocUntil = thief.s.t + 30; thief.r.oocWhat = 'stealing a jacket';
    expect(sureAfter(gear, 'climb')).toBeLessThan(1); expect(sureAfter(known, 'climb')).toBeLessThan(1); expect(sureAfter(thief, 'sprint')).toBeLessThan(1);
  });
});
