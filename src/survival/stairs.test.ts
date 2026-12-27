import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { HACKERS } from './cast';
import { modelOf, posed } from './dollhouse/actors';
import { load, type FolkKey } from './dollhouse/folk';
import { FOLK } from './dollhouse/folk/index';
import { openGround } from './render3d';
import type { Onboard, SimState } from './sim';
import { RIDE } from './traffic';
import { STAIR, stairCell, stairDepth, stairShot, stairWalk, stairsUnder } from './stairs';

const cell = { x: 4, y: 7 };
const walk = (phase: 'in' | 'out', u: number) => {
  const o = { mode: 'subway', phase, since: 0, started: 0, to: phase === 'in' ? 1 : null, from: { x: 0, y: 0 }, door: { x: cell.x * 8 + 3.5, y: cell.y * 8 + 3.5 } } as unknown as Onboard;
  return stairWalk({ t: u * (phase === 'in' ? RIDE.board : RIDE.alight) } as SimState, o, stairCell(o)!)!;
};

describe('the way down to the metro', () => {
  it('the steps only ever go down, from the street to the passage floor', () => {
    expect(stairDepth(1)).toBeCloseTo(0); expect(stairDepth(STAIR.top)).toBeCloseTo(0);
    for (let z = STAIR.top; z > STAIR.end; z -= 0.02) expect(stairDepth(z - 0.02)).toBeLessThanOrEqual(stairDepth(z));
    expect(stairDepth(STAIR.end)).toBeCloseTo(STAIR.floor);
  });
  it('you start on the pavement in full view and are gone at the bottom; coming up is the same way back', () => {
    const a = walk('in', 0), b = walk('in', 1);
    expect(a.alpha).toBe(1); expect(a.y).toBeCloseTo(0);
    expect(b.alpha).toBe(0); expect(b.y).toBeLessThan(STAIR.sill); expect(b.z).toBeLessThan(cell.y + STAIR.mouth);
    let was = a; for (let u = 0.05; u <= 1; u += 0.05) { const w = walk('in', u); expect(w.y).toBeLessThanOrEqual(was.y); expect(w.z).toBeLessThanOrEqual(was.z); expect(w.x).toBeGreaterThanOrEqual(was.x);
      // Never into the wall at the back: a body is about 0.1 deep.
      expect(w.z - cell.y - 0.1).toBeGreaterThan(STAIR.back); was = w; }
    expect(walk('in', 0.4).yaw).toBeCloseTo(-Math.PI / 2); expect(walk('in', 0.95).yaw).toBeCloseTo(0); expect(walk('out', 0.6).yaw).toBeCloseTo(Math.PI / 2);
    for (const u of [0, 0.3, 0.8, 1]) { const up = walk('out', u), down = walk('in', 1 - u); expect(up.z).toBeCloseTo(down.z); expect(up.y).toBeCloseTo(down.y); }
  });
  it('every hacker clears the top of the opening, hair and antennas included', async () => {
    await Promise.all((Object.keys(FOLK) as FolkKey[]).map((k) => load(k)));
    for (const h of HACKERS) {
      let tall = 0;
      for (let phase = 0; phase < 6.3; phase += 0.6) {
        const g = posed({ x: 0, y: 0, look: 'hacker', a: { x: 0, y: 0, phase, face: 1, moving: 1 }, seed: 0.31, o: { hood: h.c, big: true, yaw: 0 } }), { a } = modelOf(g.kind, 1)!.all, P = a.position, R = g.row;
        for (let i = 0; i < P.length / 3; i++) { const b = a.aBone[i] * 12 + 4; tall = Math.max(tall, R[b] * P[i * 3] + R[b + 1] * P[i * 3 + 1] + R[b + 2] * P[i * 3 + 2] + R[b + 3]); }
      }
      expect(tall, h.key).toBeGreaterThan(0.6);
      // A little before the opening too: the back of a head reaches under it while the feet are still a step higher.
      expect(stairDepth(STAIR.mouth + 0.1) + tall, h.key).toBeLessThan(STAIR.lintel);
    }
  });
  it('the close-up holds all the way down and has let go of you when you are back on the street; it stands still under reduced motion', () => {
    for (const u of [0, 0.5, 1]) expect(stairShot(walk('in', u), cell, false).k).toBe(1);
    expect(stairShot(walk('out', 0), cell, false).k).toBe(1); expect(stairShot(walk('out', 1), cell, false).k).toBe(0);
    const still = [0, 0.5, 1].map((u) => stairShot(walk('in', u), cell, true));
    for (const q of still) expect(q).toEqual(still[0]);
  });
  it('only somebody on the opening stands below the street', () => {
    const rows = ['...', '.S.', '...'];
    expect(stairsUnder(rows, 1.5, 1.4)).toBeLessThan(-0.1);
    for (const [x, y] of [[1.05, 1.5], [1.95, 1.5], [1.5, 1.97], [1.5, 1.1], [0.5, 0.5], [2.5, 1.5]]) expect(stairsUnder(rows, x, y)).toBeCloseTo(0);
  });
});

describe('the hole in the street over it', () => {
  /** Whether the ground covers the point (x, z), and its whole area. */
  const cover = (g: THREE.BufferGeometry) => {
    const p = g.getAttribute('position'), ix = g.getIndex()!, tri: number[][] = [];
    for (let i = 0; i < ix.count; i += 3) tri.push([0, 1, 2].flatMap((j) => [p.getX(ix.getX(i + j)), p.getZ(ix.getX(i + j))]));
    const area = ([ax, ay, bx, by, cx, cy]: number[]) => ((bx - ax) * (cy - ay) - (cx - ax) * (by - ay)) / 2;
    return tri.reduce((n, t) => n + Math.abs(area(t)), 0);
  };
  it('is as big as asked, and the rest of the street stays whole', () => {
    const g = new THREE.PlaneGeometry(6, 5, 6, 5).rotateX(-Math.PI / 2).translate(3, 0, 2.5);
    expect(cover(g)).toBeCloseTo(30);
    expect(openGround(g, 6, 5, 2.2, 3.03, 2.8, 3.94)).toBe(true);
    expect(cover(g)).toBeCloseTo(30 - 0.6 * 0.91);
  });
});
