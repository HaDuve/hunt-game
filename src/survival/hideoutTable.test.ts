// The server-room table is solid: nobody in the hideout or the intro walks through it. The crew walk
// round its end to the door, never closer to its drawn top than a body's half-width.
import { describe, expect, it } from 'vitest';
import { STAGE } from './stage3d';
import { CREW_GAP, HIDEOUT_TABLE, INTRO_SHOTS, RUN_PLACE, RUN_TAKES, type RunSet, TABLE_CLEAR, alongRoute, crossesBox, introFrame, routeAroundTable, runFrame, separate, tableBox } from './story';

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
  it('no one walks through it at the couch', () => {
    for (const exits of [RUN_PLACE.exits, [[3, 2], [4, -1], [2, 3], [-1, 3]] as [number, number][]])
      for (let t = 0; t <= RUN_TAKES.couch.ms; t += 20)
        for (const s of runFrame('couch', t, { ...RUN_PLACE, exits }).seats) expect(gap(s.x, s.z)).toBeGreaterThanOrEqual(TABLE_CLEAR - 1e-6);
  });
  it('no one walks through it in the intro', () => {
    for (let k = 0; k < 3; k++)
      for (let t = 0; t <= INTRO_SHOTS[k].ms; t += 20)
        for (const s of introFrame(k, t).seats) expect(gap(s.x, s.z)).toBeGreaterThanOrEqual(TABLE_CLEAR - 1e-6);
  });
});

// The hackers keep their distance (owner, Dec 2026): nobody stands or walks inside another, in the room or out of the door.
describe('crew spacing', () => {
  const minGap = (ps: { x: number; z: number }[]) => {
    let m = Infinity;
    for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) m = Math.min(m, Math.hypot(ps[i].x - ps[j].x, ps[i].z - ps[j].z));
    return m;
  };
  it('separate pushes overlapping figures apart, keeps them out of the table, and leaves spaced ones alone', () => {
    const same = separate([{ x: 0, z: 0 }, { x: 0, z: 0 }, { x: 0, z: 0 }]);
    expect(minGap(same)).toBeGreaterThanOrEqual(CREW_GAP - 1e-6);
    const spaced = [{ x: 0, z: 0 }, { x: 2, z: 0 }];
    expect(separate(spaced)).toEqual(spaced);
    const q = tableBox(), nearTable = separate([{ x: q.x1, z: -3.6 }, { x: q.x1 + 0.1, z: -3.6 }], CREW_GAP, q);
    expect(minGap(nearTable)).toBeGreaterThanOrEqual(CREW_GAP - 1e-6);
    for (const p of nearTable) expect(gap(p.x, p.z)).toBeGreaterThanOrEqual(TABLE_CLEAR - 1e-6);
  });
  it('in every run opening, every 20 ms', () => {
    for (const exits of [RUN_PLACE.exits, [[3, 2], [4, -1], [2, 3], [-1, 3]] as [number, number][]])
      for (const set of Object.keys(RUN_TAKES) as RunSet[]) for (let t = 0; t <= RUN_TAKES[set].ms; t += 20) expect(minGap(runFrame(set, t, { ...RUN_PLACE, exits }).seats.filter((q) => q.alpha !== 0)), `${set} ${t}`).toBeGreaterThanOrEqual(CREW_GAP - 1e-6);
  });
  it('in every beat of the intro, every 20 ms', () => {
    for (let k = 0; k < INTRO_SHOTS.length; k++)
      for (let t = 0; t <= INTRO_SHOTS[k].ms; t += 20) expect(minGap(introFrame(k, t).seats)).toBeGreaterThanOrEqual(CREW_GAP - 1e-6);
  });
});
