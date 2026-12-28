import { describe, expect, it } from 'vitest';
import { OUT, climbPose, climbing, footHold, handHold, type Hold } from './climb';
import { RUNG } from './ladder';
import { climbAt } from './roofs';
import { JOINT } from './dollhouse/people';

const STOREY = 0.2 / 0.61237, U = (0.0135 / 0.61237) * 1.15;
const hold = (): Hold => ({ a: 0, y: 0, o: 0, air: 0 });
/** All four on a tall ladder with the body `z` up: left foot, right foot, left hand, right hand. */
const all = (z: number, roof = 99) => [footHold(z, false, hold()), footHold(z, true, hold()), handHold(z, false, roof, hold()), handHold(z, true, roof, hold())];

describe('climbing a ladder', () => {
  it('what holds on stays put while the body goes past, always on a rung', () => {
    let was = all(1), let_go = 0;
    for (let z = 1; z < 3; z += 0.002) {
      const now = all(z);
      now.forEach((h, i) => {
        if (h.air) return;
        const rung = (h.y - RUNG.first - (i < 2 ? RUNG.thick : RUNG.thick / 2)) / RUNG.gap;
        expect(Math.abs(rung - Math.round(rung))).toBeLessThan(1e-6);
        if (!was[i].air) expect(h.y).toBeCloseTo(was[i].y, 6); else let_go++;
      });
      was = now;
    }
    // Two units are some 18 rungs: each hand and foot took every other one.
    expect(let_go).toBeGreaterThan(30);
  });
  it('a right hand goes with a left foot, and one foot and one hand hold on at any time', () => {
    let together = 0, moving = 0;
    for (let z = 1; z < 3; z += 0.002) {
      const [lf, rf, lh, rh] = all(z);
      expect(lf.air && rf.air).toBeFalsy(); expect(lh.air && rh.air).toBeFalsy();
      if (rh.air) { moving++; if (lf.air) together++; expect(rf.air).toBe(0); }
    }
    expect(together / moving).toBeGreaterThan(0.6);
  });
  it('every rung is within reach: no leg or arm is longer than it is', () => {
    const leg = JOINT.hipY - JOINT.ankleY, arm = JOINT.shY - JOINT.handY + 1.5;
    for (let z = 1; z < 3; z += 0.002) {
      const [lf, rf, lh, rh] = all(z);
      for (const f of [lf, rf]) expect(Math.hypot((OUT - f.o) / U - 1.5, JOINT.hipY - (f.y - z) / U - JOINT.ankleY)).toBeLessThan(leg * 1.02);
      for (const h of [lh, rh]) expect(Math.hypot((OUT - h.o) / U, (h.y - z) / U - JOINT.shY)).toBeLessThan(arm * 1.02);
    }
  });
  it('at the foot they stand on the ground, at the top they hold the ends of the rails', () => {
    expect(footHold(0, true, hold()).y).toBeLessThan(0.04);
    const roof = 3 * STOREY;
    for (let z = roof - STOREY; z < roof; z += 0.01) for (const r of [true, false]) expect(handHold(z, r, roof, hold()).y).toBeLessThan(roof + RUNG.over);
  });
  it('from the street to the roof nothing jumps, whatever the height', () => {
    for (const st of [2, 3, 7, 10]) {
      const roof = st * STOREY, at = (k: number) => {
        const c = climbAt(k, st, true), P = climbPose({ x: 0, y: 0, dx: 0, dy: -1, roof, on: c.on, over: c.over, up: true }, c.h * STOREY, climbing());
        return [...P.feet, ...P.hands].flatMap((l) => [l.hold.y, l.hold.o, l.free * 0.3, l.lift]).concat(P.k * 0.3, P.crouch * 0.1, P.heave * 0.1);
      };
      const n = 300 * (st + 1); let was = at(0);
      for (let i = 1; i <= n; i++) { const now = at(i / n); now.forEach((v, j) => expect(Math.abs(v - was[j]), `storeys ${st}, ${(i / n).toFixed(3)}, ${j}`).toBeLessThan(0.02)); was = now; }
    }
  });
});
