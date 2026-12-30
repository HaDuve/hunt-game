// The hideout's door frame (owner, Dec 2026): the set puts its door in the near wall the real door faces.
import { describe, expect, it } from 'vitest';
import { STAGE, stageParts } from './stage3d';
import { DoorSide, doorSide } from './story';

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
});
