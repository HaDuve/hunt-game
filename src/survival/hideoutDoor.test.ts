// The hideout's door frame stands where the crew walk out (owner, Dec 2026): the set puts its door in the near wall the
// real door faces, and from the couch the four of you line up at that frame before stepping out.
import { describe, expect, it } from 'vitest';
import { STAGE, stageParts } from './stage3d';
import { CREW_GAP, DoorSide, RUN_PLACE, RUN_TAKES, doorSide, doorSpot, runFrame } from './story';

/** The door frame's centre on the floor, from the set's own geometry. */
function frameAt(side: DoorSide): [number, number] {
  const p = side === 's' ? stageParts().doorS : stageParts().door, xs: number[] = [], zs: number[] = [];
  for (let i = 0; i < p.pos.length; i += 3) { xs.push(p.pos[i]); zs.push(p.pos[i + 2]); }
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2];
}

describe('hideout door', () => {
  it('reads the side from the way the real door faces', () => {
    expect(doorSide([1, 0])).toBe('e');
    expect(doorSide([0, 1])).toBe('s');
    expect(doorSide(null)).toBe('e');
  });
  it('has a frame in each near wall, straight out from the spot inside the door', () => {
    const e = frameAt('e'), s = frameAt('s');
    expect(e[0]).toBeCloseTo(STAGE.x1, 0); expect(Math.abs(e[1])).toBeLessThan(0.05);
    expect(s[1]).toBeCloseTo(STAGE.z1, 0); expect(Math.abs(s[0])).toBeLessThan(0.05);
  });
  for (const side of ['e', 's'] as DoorSide[]) {
    it(`lines the four of you up in front of the ${side} frame and walks you out through it`, () => {
      const f = frameAt(side), ax = side === 's' ? 1 : 0;
      // From the couch: everyone passes within half a cell of their spot at the frame on the way out.
      for (let i = 0; i < 4; i++) {
        const d = doorSpot(side, i);
        expect(Math.abs(d[1 - ax] - f[1 - ax])).toBeLessThan(CREW_GAP);
        expect(d[ax]).toBeLessThan(f[ax]);
        let best = Infinity;
        for (let t = 0; t <= RUN_TAKES.couch.ms; t += 10) { const p = runFrame('couch', t, { ...RUN_PLACE, exits: [[3, 3], [3, 3.6], [3.6, 3], [2.4, 3]], side }).seats[i]; best = Math.min(best, Math.hypot(p.x - d[0], p.z - d[1])); }
        expect(best).toBeLessThan(0.5);
      }
    });
  }
});
