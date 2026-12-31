import { describe, expect, it } from 'vitest';
import { CITY } from './city';
import { Grid, VIEW, type Pos } from './world';

// The fast searches on Grid each keep a plain reference beside them; these pin them to it (decision 150).
const rng = (seed: number) => () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const samples = (g: Grid, n: number, seed: number): Pos[] => {
  const r = rng(seed);
  return Array.from({ length: n }, () => g.FLOOR[Math.floor(r() * g.FLOOR.length)]);
};

describe('grid searches match their references', () => {
  it('fov answers has() exactly like fovPlain, including from doorways and fractional positions', () => {
    for (const d of CITY) {
      const g = d.grid;
      const doors: Pos[] = [];
      for (let y = 0; y < g.H && doors.length < 6; y++) for (let x = 0; x < g.W && doors.length < 6; x++) if (g.cellAt({ x, y }) === 'd' && g.walkable({ x, y })) doors.push({ x, y });
      const from = [...samples(g, 25, d.id + 1), ...doors, { x: 3.4, y: 7.6 }, { x: 0, y: 0 }];
      for (const p of from) {
        const a = g.fov(p), b = g.fovPlain(p), px = Math.round(p.x), py = Math.round(p.y);
        for (let y = py - VIEW - 1; y <= py + VIEW + 1; y++)
          for (let x = px - VIEW - 1; x <= px + VIEW + 1; x++) {
            const k = g.key({ x, y });
            if (a.has(k) !== b.has(k)) throw new Error(`district ${d.id} from ${px},${py}: ${x},${y} fov=${a.has(k)} plain=${b.has(k)}`);
          }
      }
    }
  });

  it('path returns exactly what pathPlain returns', () => {
    for (const d of CITY) {
      const g = d.grid, a = samples(g, 12, d.id + 7), b = samples(g, 12, d.id + 99);
      for (let i = 0; i < a.length; i++) expect(g.path(a[i], b[i]), `district ${d.id}`).toEqual(g.pathPlain(a[i], b[i]));
    }
  });

  it('a way from or to somebody between two tiles goes by the tile they are on, and comes to an end', () => {
    const g = CITY[0].grid, a = g.FLOOR[10], b = g.FLOOR[900];
    expect(g.path(a, { x: b.x + 0.3, y: b.y - 0.2 })).toEqual(g.path(a, b)); expect(g.path({ x: a.x - 0.4, y: a.y + 0.1 }, b)).toEqual(g.path(a, b));
  });
  it('path answers at once between tiles nothing connects, as pathPlain does after searching everywhere', () => {
    // Two rooms with a wall of buildings between them.
    const g = new Grid(['.....', '#####', '.....']), a = g.nearestWalkable({ x: 2, y: 2 }), b = g.nearestWalkable({ x: g.W - 3, y: g.H - 3 });
    expect(g.walkable(a) && g.walkable(b)).toBe(true);
    expect(g.pathPlain(a, b)).toEqual([]);
    expect(g.path(a, b)).toEqual([]);
    const c = g.nearestWalkable({ x: g.W - 3, y: 2 });
    expect(g.path(a, c).length).toBeGreaterThan(0);
    expect(g.path(a, c)).toEqual(g.pathPlain(a, c));
  });

  it('nearestWalkable returns exactly what nearestWalkablePlain returns', () => {
    for (const d of CITY) {
      const g = d.grid, r = rng(d.id + 3);
      for (let i = 0; i < 40; i++) {
        const p = { x: r() * g.W, y: r() * g.H };
        expect(g.nearestWalkable(p)).toEqual(g.nearestWalkablePlain(p));
      }
    }
  });
});
