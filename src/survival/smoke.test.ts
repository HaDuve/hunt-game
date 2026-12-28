import { describe, expect, it } from 'vitest';
import { CITY } from './city';
import { SMOKE, segmentHitsDisc, smokeBlocks, smokeDensity, smokePuffs, smokeThick } from './smoke';
import { dropSmoke, grid, newSim, smokedOut, tick, useJoker } from './sim';
import { dist, type Pos } from './world';

type S = ReturnType<typeof newSim>;
const run = (s: S, minutes: number) => { for (let i = 0; i < minutes * 4 && !s.result; i++) tick(s, 0.25); };

/** A run at midday with one hunter standing in plain view `far` tiles from you, nobody else around. */
function faceOff(far = 12) {
  const s = newSim(18);
  s.t = Math.ceil(s.t / 1440) * 1440 + 12 * 60;
  const g = grid(s), r = s.runner;
  s.npcs = [];
  const spot = g.FLOOR.find((p) => g.FLOOR.some((q) => Math.abs(dist(p, q) - far) < 0.5 && q.y === p.y && g.lineOfSight(p, q)))!;
  const there = g.FLOOR.find((q) => Math.abs(dist(spot, q) - far) < 0.5 && q.y === spot.y && g.lineOfSight(spot, q))!;
  r.pos = { ...spot }; r.path = []; r.queue = []; r.current = null;
  const h = newSim(18).hunters[0];
  h.district = s.d; h.mode = 'patrol'; h.suspicion = 0; h.blindUntil = 0;
  s.hunters = [h];
  const place = (p: Pos = there) => { h.pos = { ...p }; h.path = []; h.heading = Math.atan2(spot.y - p.y, spot.x - p.x); h.sweepAmp = 0; h.suspicion = 0; h.mode = 'patrol'; };
  place();
  return { s, h, place, spot, there };
}

describe('smoke bomb cloud (decision 175)', () => {
  it('the geometry: a line through, into or out of the disc is blocked; one that passes by is not', () => {
    const o = { x: 0, y: 0 };
    expect(segmentHitsDisc({ x: -10, y: 0 }, { x: 10, y: 0 }, o, 3)).toBe(true); // straight through
    expect(segmentHitsDisc({ x: 1, y: 1 }, { x: 30, y: 30 }, o, 3)).toBe(true); // from inside
    expect(segmentHitsDisc({ x: -10, y: 4 }, { x: 10, y: 4 }, o, 3)).toBe(false); // passes by
    expect(segmentHitsDisc({ x: 5, y: 0 }, { x: 15, y: 0 }, o, 3)).toBe(false); // points away
  });

  it('bursts in, holds, thins out: blocking ends at half density, the cloud is gone a little later', () => {
    const c = { d: 0, at: { x: 0, y: 0 }, t: 100, seed: 1 };
    expect(smokeDensity(c, 100)).toBe(0);
    expect(smokeDensity(c, 100 + SMOKE.grow)).toBeCloseTo(1);
    expect(smokeDensity(c, 100 + SMOKE.minutes / 2)).toBeCloseTo(1);
    expect(smokeDensity(c, 100 + SMOKE.minutes)).toBeCloseTo(0.5);
    expect(smokeDensity(c, 100 + SMOKE.minutes + SMOKE.fade)).toBe(0);
    expect(smokeThick(c, 100)).toBe(true);
    expect(smokeThick(c, 100 + SMOKE.minutes - 0.01)).toBe(true);
    expect(smokeThick(c, 100 + SMOKE.minutes)).toBe(false);
    // Only in its own district.
    expect(smokeBlocks([c], 0, { x: -20, y: 0 }, { x: 20, y: 0 }, 110)).toBe(true);
    expect(smokeBlocks([c], 1, { x: -20, y: 0 }, { x: 20, y: 0 }, 110)).toBe(false);
  });

  it('a hunter looking at you through the cloud, or standing in it, cannot see you until it thins', () => {
    const { s, h, place, spot, there } = faceOff();
    // Control: no smoke, they notice you.
    run(s, 1);
    expect(h.suspicion).toBeGreaterThan(0);
    // A cloud halfway between the two of you.
    place();
    dropSmoke(s, { x: (spot.x + there.x) / 2, y: spot.y });
    expect(smokedOut(s, h.pos, s.runner.pos)).toBe(true);
    run(s, 1);
    expect(h.suspicion).toBe(0);
    // Standing inside it, they're blind too.
    s.smoke = []; dropSmoke(s, there); place();
    run(s, 1);
    expect(h.suspicion).toBe(0);
    // Once it thins out they can see you again.
    run(s, SMOKE.minutes);
    place();
    run(s, 1);
    expect(h.suspicion).toBeGreaterThan(0);
  });

  it('playing the joker drops a cloud on you, ends the chase and blinds the chaser for the whole cloud', () => {
    const { s, h } = faceOff(10);
    s.jokers = ['smoke'];
    h.mode = 'chase'; h.chaseStart = s.t; h.chaseUntil = s.t + 60;
    const at = { ...s.runner.pos };
    useJoker(s, 0);
    expect(h.mode).toBe('investigate');
    expect(s.smoke).toHaveLength(1);
    expect(s.smoke![0]).toMatchObject({ d: s.d, at, t: s.t });
    expect(smokedOut(s, h.pos, s.runner.pos)).toBe(true);
    // With nobody chasing, the cloud still goes off.
    const b = faceOff().s;
    b.jokers = ['smoke'];
    useJoker(b, 0);
    expect(b.smoke).toHaveLength(1);
  });

  it('clears up: gone after it thins, gone when you leave the district, at most three at once', () => {
    const { s } = faceOff();
    s.hunters = [];
    dropSmoke(s, s.runner.pos);
    run(s, SMOKE.minutes + SMOKE.fade - 1);
    expect(s.smoke).toHaveLength(1);
    run(s, 1.5);
    expect(s.smoke).toHaveLength(0);
    for (let i = 0; i < 5; i++) dropSmoke(s, s.runner.pos);
    expect(s.smoke).toHaveLength(SMOKE.max);
    s.d = (s.d + 1) % CITY.length;
    tick(s, 0.25);
    expect(s.smoke).toHaveLength(0);
  });

  it('puff layout: deterministic, fills the disc, stays inside it', () => {
    const a = smokePuffs(42, SMOKE.puffs), b = smokePuffs(42, SMOKE.puffs);
    expect(a).toEqual(b);
    expect(a).toHaveLength(SMOKE.puffs);
    for (const p of a) expect(Math.hypot(p.dx, p.dy)).toBeLessThanOrEqual(SMOKE.r);
    // Every quarter of the disc gets puffs.
    const q = [0, 0, 0, 0];
    for (const p of a) q[(p.dx >= 0 ? 0 : 1) + (p.dy >= 0 ? 0 : 2)]++;
    for (const n of q) expect(n).toBeGreaterThan(3);
  });
});
