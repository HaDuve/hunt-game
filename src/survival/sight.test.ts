import { describe, expect, it } from 'vitest';
import { CITY } from './city';
import { easeSight, overRoom, roofReach, roofSight, roomBox, sightMap } from './sight';
import { overlook, roofsOf, storeysAt } from './roofs';
import { INDOOR, SCALE, VIEW, type Cell } from './world';

describe('what the close camera lights (decision 216)', () => {
  it('a room is its cell and its door, found from either', () => {
    let n = 0;
    for (const d of CITY) d.grid.rows.forEach((row, y) => [...row].forEach((c, x) => {
      if (!INDOOR.has(c as Cell)) return;
      const b = roomBox(d.grid.rows, x, y)!;
      expect((b.x1 - b.x0) * (b.y1 - b.y0)).toBe(2);
      for (let j = b.y0; j < b.y1; j++) for (let i = b.x0; i < b.x1; i++) if (d.grid.rows[j][i] === 'd') { expect(roomBox(d.grid.rows, i, j)).toEqual(b); n++; }
    }));
    expect(n).toBeGreaterThan(10);
    expect(roomBox(['...', '.#.', '...'], 0, 0)).toBeNull();
    expect(roomBox(['...', '.#.', '...'], 1, 1)).toBeNull();
  });
  it('only what stands between the camera and the room covers it (indoor audit)', () => {
    const r = { x0: 4, y0: 4, x1: 6, y1: 5 };
    for (const [x, y, z] of [[5, 0.2, 4.5], [4.1, 0.4, 4.1], [3.5, 1.5, 3.5], [9, 0.1, 4.5], [5, 0.02, 6]]) expect(overRoom(r, x, y, z), `${x},${y},${z}`).toBe(false); // in it, behind it, too far aside
    for (const [x, y, z] of [[5, 0.7, 4.9], [6.5, 0.5, 5.5], [5, 0.6, 5.4]]) expect(overRoom(r, x, y, z), `${x},${y},${z}`).toBe(true);
  });
  it('lights the front of a building you face, not the ground behind it', () => {
    const rows = ['.....', '.....', '..#..', '.....', '.....'], W = 10, me = { x: 2.5, y: 4.5 };
    const m = sightMap(rows, (_, j) => j >= 6, me, new Uint8Array(100));
    expect(m[5 * W + 5]).toBe(255);
    expect(m[4 * W + 5]).toBe(255);
    expect(m[3 * W + 5]).toBe(0);
  });
  it('from a roof, streets and roofs no higher than yours are lit; a taller building shows its front and hides what is behind it', () => {
    const CW = 16, CH = 5, st = new Uint8Array(CW * CH), me = { x: 2.5, y: 2.5 }, at = (m: Uint8Array, x: number, y = 2) => m[(y * 2) * CW * 2 + x * 2];
    const put = (x: number, h: number) => { for (let y = 0; y < CH; y++) st[y * CW + x] = h; };
    put(2, 3); put(4, 3); put(5, 2);
    let m = roofSight(st, CW, CH, me, 3, new Uint8Array(CW * CH * 4));
    for (const x of [0, 1, 2, 3, 4, 5, 6, 8, 10]) expect(at(m, x), `cell ${x}`).toBe(255);
    put(7, 5);
    m = roofSight(st, CW, CH, me, 3, new Uint8Array(CW * CH * 4));
    expect([at(m, 6), at(m, 7), at(m, 8), at(m, 10)]).toEqual([255, 255, 0, 0]);
    // As high as that building, you look over it.
    st[2 * CW + 2] = 5;
    m = roofSight(st, CW, CH, me, 5, new Uint8Array(CW * CH * 4));
    expect([at(m, 8), at(m, 10)]).toEqual([255, 255]);
  });
  it('the higher the roof, the further you see, in every district', () => {
    const n = (m: Uint8Array) => m.reduce((a, x) => a + (x ? 1 : 0), 0);
    expect(roofReach(1)).toBeGreaterThan(VIEW / SCALE); expect(roofReach(5)).toBeGreaterThan(roofReach(2));
    for (const d of CITY) {
      const R = roofsOf(d);
      for (const l of R.ladders) {
        const h = storeysAt(R, l.top), low = n(overlook(R, l.top, h)), high = n(overlook(R, l.top, h + 2));
        expect(high, `${d.key} ladder ${l.id}`).toBeGreaterThan(low);
      }
    }
  });
  it('light follows you smoothly and settles', () => {
    const cur = new Uint8Array([0, 255]), want = new Uint8Array([255, 0]);
    expect(easeSight(cur, want, 16)).toBe(true);
    expect(cur[0]).toBeGreaterThan(0); expect(cur[0]).toBeLessThan(80);
    for (let i = 0; i < 400; i++) easeSight(cur, want, 16);
    expect([...cur]).toEqual([255, 0]); expect(easeSight(cur, want, 16)).toBe(false);
  });
  it('every district has a sight map in budget', () => {
    const g = CITY[0].grid, at = g.nearestWalkable({ x: 60, y: 60 }), v = g.fov(at);
    const m = sightMap(g.rows, (i, j) => v.has(g.key({ x: (i * SCALE) / 2 + 2, y: (j * SCALE) / 2 + 2 })), { x: at.x / SCALE, y: at.y / SCALE }, new Uint8Array(g.CW * g.CH * 4));
    expect(m.some((x) => x === 255)).toBe(true); expect(m.some((x) => x === 0)).toBe(true);
  });
});
