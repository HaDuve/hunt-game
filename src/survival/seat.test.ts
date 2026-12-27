import { beforeEach, describe, expect, it } from 'vitest';
import { bench as model } from './dollhouse/props';
import { Clay } from './dollhouse/clay';
import { posed, type Person } from './dollhouse/actors';
import { B, JOINT } from './dollhouse/people';
import { CLIPS, N, sample } from './pose';
import { BENCH } from './props';
import { npcSeat, onSeat, resetSeats, seatStep, yourRest } from './seat';
import { grid, newSim } from './sim';
import { SCALE, cellOf, dist } from './world';

const held = (clip: string) => { const P = new Float32Array(N); sample(CLIPS[clip], 1, 0, P); return P; };
/** Tiles to cells, as tileToCell does. */
const cell = (p: { x: number; y: number }) => ({ x: (p.x + 0.5) / SCALE, y: (p.y + 0.5) / SCALE });
/** Somebody at a bench in cell (3, 3), settled: where a joint of theirs is, in cells. */
function settled(clip: string) {
  const want = { bench: { x: 3, y: 3 }, u: BENCH.seats[0] }, at = { x: 30, y: 26 };
  let seat = seatStep('t', want, at, 16, false)!;
  for (let i = 0; i < 200 && !seat.ready; i++) seat = seatStep('t', want, at, 16, false)!;
  expect(seat.ready).toBe(true);
  const P = held(clip), q = onSeat('t', P, cell(seat.stand), seat)!;
  const p: Person = { x: q.x, y: q.y, look: 'hacker', a: { x: 0, y: 0, phase: 0, face: q.yaw ? -1 : 1, moving: 0 }, seed: 0.31, o: { big: true, pose: P, yaw: q.yaw, perch: q.perch } }, { row } = posed(p);
  return (b: number, y: number) => [0, 1, 2].map((r) => { const o = b * 12 + r * 4; return row[o + 1] * y + row[o + 3]; });
}

describe('sitting and lying on things', () => {
  beforeEach(resetSeats);
  it('the seat is where the bench has its slats', () => {
    const k = new Clay(); model(k, 3, 3); let top = 0;
    for (let i = 0; i < k.pos.length; i += 3) if (Math.abs(k.pos[i + 2] - 0.6) < 0.03 && k.pos[i] > 0.75 && k.pos[i] < 0.77) top = Math.max(top, k.pos[i + 1]);
    expect(top).toBeCloseTo(BENCH.h, 2);
  });
  it('sitting, the hips rest on the slats, the feet on the ground in front, and you face the street', () => {
    const at = settled('sit'), hips = at(B.legL, JOINT.hipY), foot = at(B.footL, JOINT.ankleY);
    expect(hips[1]).toBeGreaterThan(BENCH.h); expect(hips[1]).toBeLessThan(BENCH.h + 0.08);
    expect(hips[2]).toBeGreaterThan(3.45); expect(hips[2]).toBeLessThan(3.6);
    expect(foot[1]).toBeLessThan(0.08); expect(foot[2]).toBeGreaterThan(3.62);
  });
  it('lying, the whole body is along the slats with the head inside the far armrest', () => {
    const at = settled('sleep:bench'), hips = at(B.chest, JOINT.hipY), head = at(B.head, JOINT.neckY + 2);
    for (const q of [hips, head]) { expect(q[1]).toBeGreaterThan(BENCH.h); expect(q[1]).toBeLessThan(BENCH.h + 0.12); expect(Math.abs(q[2] - 3.53)).toBeLessThan(0.05); }
    expect(head[0]).toBeGreaterThan(3.28); expect(head[0]).toBeLessThan(3.45); expect(hips[0]).toBeGreaterThan(3.6);
  });
  it('from behind you walk round the bench, and afterwards back to where the sim has you', () => {
    const want = { bench: { x: 3, y: 3 }, u: BENCH.seats[0] }, at = { x: 28, y: 25 };
    let last = { ...at };
    for (let i = 0; i < 300; i++) {
      const v = seatStep('t', want, at, 16, false)!, c = cell(v.stand);
      expect(dist(v.stand, last)).toBeLessThan(0.5); last = v.stand;
      expect(c.x > 3.25 && c.x < 3.75 && c.y > 3.42 && c.y < 3.6).toBe(false);
    }
    let v = seatStep('t', null, at, 16, false); for (let i = 0; i < 300 && v; i++) { last = v.stand; v = seatStep('t', null, at, 16, false); }
    expect(v).toBeNull(); expect(dist(last, at)).toBeLessThan(0.5);
  });
  it('two city people share a bench, one makes room for you, and nobody sits on you asleep', () => {
    const s = newSim(3), g = grid(s), b = g.spots('B')[0], c = cellOf(b), at = g.nearestWalkable(b), day = Math.floor(s.t / 1440) * 1440;
    s.t = day + 12 * 60; s.npcs.forEach((n, i) => { n.pos = i < 2 ? { ...at } : { x: 0, y: 0 }; n.path = []; if (i < 2) { n.role = 'local'; n.staff = undefined; } });
    expect(cellOf(at)).toEqual(c);
    expect([0, 1].map((i) => npcSeat(s, i)?.u)).toEqual([BENCH.seats[1], BENCH.seats[0]]);
    s.runner.pos = { ...at }; s.runner.idle = { verb: 'sit', spot: 'bench', at, since: s.t };
    expect(yourRest(s)).toEqual({ bench: c, lie: false }); expect([0, 1].map((i) => npcSeat(s, i)?.u)).toEqual([BENCH.seats[1], undefined]);
    s.runner.idle = null; s.runner.sleep = { quality: 'rough' };
    expect(yourRest(s)?.lie).toBe(true); expect([0, 1].map((i) => npcSeat(s, i))).toEqual([null, null]);
  });
});
