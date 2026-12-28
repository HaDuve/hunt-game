// The city's two far edges stay up (decision 310): the camera looks from the south, so the north and west rows of houses
// never stand before anything in the city. The two near edges still make room.
import { describe, expect, it } from 'vitest';
import { CITY, EDGE, GATES, type Side } from './city';
import { wallTarget, type View } from './render';
import { storiesAt } from './heights';
import type { Pos } from './world';

const view = (cam: Pos): View => ({ w: 1280, h: 800, tw: 64, cam, cy: 400, top: 0, bottom: 0 }) as View;
type D = (typeof CITY)[number];
/** The houses of one edge of the city. */
const row = (d: D, side: Side): Pos[] => {
  const { CW, CH, rows } = d.grid, n = side === 'N' || side === 'S' ? CW : CH;
  return Array.from({ length: n }, (_, i) => (side === 'N' ? { x: i, y: 0 } : side === 'S' ? { x: i, y: CH - 1 } : side === 'W' ? { x: 0, y: i } : { x: CW - 1, y: i })).filter((c) => rows[c.y][c.x] === '#');
};
const height = (d: D, c: Pos, me: Pos) => wallTarget(view(me), d, c.x, c.y, false, storiesAt(d, c.x, c.y), { at: [me, me], z: [0, 0], hero: 1 });
/** Every spot on the street right inside an edge, in quarter cells, up against the houses too. */
const along = (d: D, side: Side): Pos[] => {
  const { CW, CH } = d.grid, out: Pos[] = [], across = [0, 0.25, 0.5, 0.75];
  if (side === 'N' || side === 'S') for (let x = EDGE; x < CW - EDGE; x += 0.25) for (const k of across) out.push({ x, y: side === 'N' ? EDGE + k : CH - EDGE - 1 + k });
  else for (let y = EDGE; y < CH - EDGE; y += 0.25) for (const k of across) out.push({ x: side === 'W' ? EDGE + k : CW - EDGE - 1 + k, y });
  return out;
};

describe('the far edges of the city', () => {
  it('stay up wherever you walk beside them, while the near edges still go down', () => {
    for (const d of CITY) for (const side of ['N', 'W', 'S', 'E'] as Side[]) {
      const houses = row(d, side);
      let sunk = 0;
      for (const me of along(d, side)) for (const c of houses) if (Math.abs(c.x - me.x) + Math.abs(c.y - me.y) < 5 && height(d, c, me) < 1) sunk++;
      if (side === 'N' || side === 'W') expect(sunk, `${d.key} ${side}`).toBe(0);
      else expect(sunk, `${d.key} ${side}`).toBeGreaterThan(50);
    }
  });

  it('on a road out through one, only the house right before you makes room', () => {
    let roads = 0;
    for (const d of CITY) for (const side of ['N', 'W'] as Side[]) if (d.gates[side] !== undefined) for (const g of GATES[side]) {
      const me = { x: g.x + 0.5, y: g.y + 0.5 }, down = row(d, side).filter((c) => height(d, c, me) < 1);
      expect(down, `${d.key} ${side} ${g.x},${g.y}`).toEqual([side === 'N' ? { x: g.x + 1, y: g.y } : { x: g.x, y: g.y + 1 }]);
      roads++;
    }
    expect(roads).toBeGreaterThan(5);
  });
});
