// The hideout set (#58): plain geometry, no GL. The room has a big screen, racks, a table with four sticks and a door, and
// the four of you stand inside it.
import { describe, expect, it } from 'vitest';
import { STAGE, stageParts } from './stage3d';
import { HIDEOUT_EXITS, HIDEOUT_SEATS } from './story';

describe('hideout set', () => {
  const P = stageParts();
  it('has four identical sticks, racks that blink in two phases, a door and alarm beacons', () => {
    expect(P.sticks).toHaveLength(4);
    expect(P.sticks.map((p) => p.pos.length)).toEqual([P.sticks[0].pos.length, P.sticks[0].pos.length, P.sticks[0].pos.length, P.sticks[0].pos.length]);
    for (const k of ['ledA', 'ledB', 'door', 'beacon', 'solid', 'floorGrid'] as const) expect(P[k].pos.length).toBeGreaterThan(0);
    expect(P.ledA.pos.length + P.ledB.pos.length).toBeGreaterThan(100);
  });
  it('is pure and well formed: same arrays every time, indices in range', () => {
    expect(stageParts().solid.pos).toEqual(P.solid.pos);
    for (const p of [P.solid, P.ledA, P.door, ...P.sticks]) { expect(p.col.length).toBe(p.pos.length); expect(Math.max(...p.idx)).toBeLessThan(p.pos.length / 3); }
  });
  it('seats you and the crew inside the room, behind the table, and the screen on the back wall', () => {
    for (const [x, z] of [...HIDEOUT_SEATS, ...HIDEOUT_EXITS]) { expect(x).toBeGreaterThan(STAGE.x0); expect(x).toBeLessThan(STAGE.x1); expect(z).toBeGreaterThan(STAGE.z0); expect(z).toBeLessThan(STAGE.z1); }
    for (const [, z] of HIDEOUT_SEATS) expect(z).toBeLessThan(STAGE.table.z0);
    expect(STAGE.screen.x0).toBeGreaterThan(STAGE.x0);
    expect(STAGE.screen.x1).toBeLessThan(STAGE.x1);
  });
});
