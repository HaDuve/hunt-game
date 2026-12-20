// The server-room table with the USB sticks is solid: nobody in the hideout or the intro walks through it. The crew walk
// round its end to the door, never closer to its drawn top than a body's half-width.
import { describe, expect, it } from 'vitest';
import { STAGE } from './stage3d';
import { HIDEOUT_EXITS, HIDEOUT_MS, HIDEOUT_TABLE, INTRO_SHOTS, TABLE_CLEAR, alongRoute, crossesBox, hideoutFrame, introFrame, routeAroundTable, tableBox } from './story';

/** How far a point is from the table's drawn top (0 inside it). */
const gap = (x: number, z: number) => Math.hypot(Math.max(HIDEOUT_TABLE.x0 - x, 0, x - HIDEOUT_TABLE.x1), Math.max(HIDEOUT_TABLE.z0 - z, 0, z - HIDEOUT_TABLE.z1));

describe('hideout table collision', () => {
  it('the 3D set draws the table from the same box the collision uses', () => {
    expect(STAGE.table).toBe(HIDEOUT_TABLE);
  });
  it('a straight line through the table is a crossing; along an edge or past it is not', () => {
    const q = tableBox();
    expect(crossesBox([-3.5, -4.5], [-3.5, 0], q)).toBe(true);
    expect(crossesBox([q.x1, -5], [q.x1, 0], q)).toBe(false);
    expect(crossesBox([0, -5], [0, 0], q)).toBe(false);
  });
  it('routes go round the table, straight when they can', () => {
    expect(routeAroundTable([0, -5], [0, 0])).toHaveLength(2);
    const r = routeAroundTable([-4.75, -4.5], [0.1, 0]);
    expect(r.length).toBeGreaterThan(2);
    for (let i = 1; i < r.length; i++) expect(crossesBox(r[i - 1], r[i], tableBox())).toBe(false);
    expect(alongRoute(r, 0)).toMatchObject({ x: -4.75, z: -4.5 });
    const end = alongRoute(r, 1); expect(end.x).toBeCloseTo(0.1); expect(end.z).toBeCloseTo(0);
  });
  it('no one walks through it in the hideout take', () => {
    for (const exits of [HIDEOUT_EXITS, [[3, 2], [4, -1], [2, 3], [-1, 3]] as [number, number][]])
      for (let t = 0; t <= HIDEOUT_MS; t += 20)
        for (const s of hideoutFrame(t, exits).seats) expect(gap(s.x, s.z)).toBeGreaterThanOrEqual(TABLE_CLEAR - 1e-6);
  });
  it('no one walks through it in the intro', () => {
    for (let k = 0; k < 3; k++)
      for (let t = 0; t <= INTRO_SHOTS[k].ms; t += 20)
        for (const s of introFrame(k, t).seats) expect(gap(s.x, s.z)).toBeGreaterThanOrEqual(TABLE_CLEAR - 1e-6);
  });
});
