import { describe, expect, it } from 'vitest';
import { COVER, GROUND, covers, glassFor } from './glass';

const CW = 10, CH = 10, me = { x: 4.5, y: 4.5 };
/** Your roof (two storeys) is cells (4, 4) and (4, 5); `tall` stand beside it. */
const roof = (tall: Record<string, number>) => glassFor(CW, CH, me, 2, (x, y) => x === 4 && (y === 4 || y === 5), (x, y) => tall[`${x},${y}`] ?? 0);

describe('what stands in front of you turns to glass (decision 329)', () => {
  it('a building covers a point when it is between it and the camera, and high enough', () => {
    expect(covers(5, 4, 5, 4.8, 4.5, 0.65)).toBe(true);
    expect(covers(5, 5, 5, 4.5, 4.5, 0.65)).toBe(true);
    expect(covers(5, 4, 2, 4.8, 4.5, 0.65)).toBe(false); // no higher than where you stand
    expect(covers(3, 4, 5, 4.5, 4.5, 0.65)).toBe(false); // behind you
    expect(covers(5, 2, 5, 4.5, 4.5, 0.65)).toBe(false); // too far aside
  });
  it('nothing in front of you: no glass', () => {
    expect(roof({})).toBeNull();
    expect(roof({ '3,4': 6, '4,3': 6 })).toBeNull();
  });
  it('a taller building in front: your own roof is kept, the building may turn to glass', () => {
    const g = roof({ '5,4': 5 })!;
    expect([g.map[4 * CW + 4], g.map[5 * CW + 4], g.map[4 * CW + 5], g.map[4 * CW + 3]]).toEqual([GROUND, GROUND, COVER, 0]);
    expect([g.x, g.y, g.h]).toEqual([4.5, 4.5, 2]);
  });
  it('one that hides only the roof beside you counts too', () => {
    expect(roof({ '5,6': 4 })).not.toBeNull();
  });
  it('works at the edge of the map', () => {
    expect(glassFor(CW, CH, { x: 9.5, y: 9.5 }, 2, () => true, () => 0)).toBeNull();
    expect(glassFor(CW, CH, { x: 0.5, y: 0.5 }, 0, (x, y) => x === 0 && y === 0, (x, y) => (x === 1 && y === 0 ? 2 : 0))).not.toBeNull();
  });
});
