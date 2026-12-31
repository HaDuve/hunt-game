import { describe, expect, it } from 'vitest';
import { limbAt, through, type HoldKey } from './bodyTrack';
import type { Onboard } from './sim';
import { STOW, stowAt, stowFor, vanRock } from './stowaway';

const van = { pos: { x: 80, y: 80 }, dir: 0 };
const ride = (phase: 'in' | 'out', quick = false) => ({ mode: 'van', phase, since: 0, quick, from: { x: 75.1, y: 80 } }) as never as Onboard;

describe('movements with contact', () => {
  it('a hand that holds on does not move, and lifts between two holds', () => {
    const hs: HoldKey[] = [{ t0: 0, t1: 1, at: [0, 0, 0] }, { t0: 2, t1: 3, at: [1, 0, 0], arc: 0.5 }];
    expect(limbAt(hs, 0.2)).toEqual(limbAt(hs, 0.9)); expect(limbAt(hs, 2.1)).toEqual(limbAt(hs, 2.9));
    expect(limbAt(hs, 1.5).at[0]).toBeCloseTo(0.5); expect(limbAt(hs, 1.5).at[2]).toBeCloseTo(0.5);
  });
  it('goes through every key and never past the highest', () => {
    const ks = [[0, 1], [1, 2], [2, 2], [3, 0]] as const;
    for (const [t, v] of ks) expect(through(ks, 1, t)).toBeCloseTo(v);
    for (let t = 0; t <= 3; t += 0.05) { expect(through(ks, 1, t)).toBeLessThanOrEqual(2 + 1e-9); expect(through(ks, 1, t)).toBeGreaterThanOrEqual(-1e-9); }
  });
  it.each([['in', false], ['out', false], ['in', true], ['out', true]] as const)('nothing jumps on the way %s (hurried: %s)', (phase, quick) => {
    const o = ride(phase, quick), end = stowFor(o) / 4, dt = 1 / 60, most = quick ? 26 : 12;
    let was = stowAt(o, van, 0)!.body;
    for (let t = dt; t < end; t += dt) {
      const b = stowAt(o, van, t * 4)!.body, far = (p: readonly number[], q: readonly number[]) => Math.hypot(...p.map((x, i) => x - q[i])) / dt;
      expect(far(b.hip, was.hip), `hips ${t.toFixed(2)}`).toBeLessThan(most);
      for (const i of [0, 1] as const) { if (!b.hands[i].free && !was.hands[i].free) expect(far(b.hands[i].at, was.hands[i].at), `hand ${t.toFixed(2)}`).toBeLessThan(most * 1.8); expect(far(b.feet[i].at, was.feet[i].at), `foot ${t.toFixed(2)}`).toBeLessThan(most * 1.8); }
      expect(Math.abs(b.pitch - was.pitch) / dt).toBeLessThan(quick ? 14 : 8);
      was = b;
    }
  });
  it('the van goes down under you and comes to rest', () => {
    const o = ride('in'), rock = Array.from({ length: 60 }, (_, i) => vanRock(o, i * 0.25).pitch);
    expect(Math.max(...rock)).toBeGreaterThan(0.01); expect(Math.max(...rock.map(Math.abs))).toBeLessThan(0.05);
    expect(vanRock(o, 0)).toEqual({ pitch: 0, roll: 0 }); expect(STOW.in.ms).toBeLessThan(5);
  });
});
