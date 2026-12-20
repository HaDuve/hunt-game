import { describe, expect, it } from 'vitest';
import { BLOCK_TEMPLATES, CITY, KINDS, buildCity, planCity } from '../src/city';
import { INDOOR, SCALE, doorFacing, roomDoorCell, type Cell } from '../src/world';
import { roomInReach } from '../src/sim';

const CELLS = new Set('#.PFBbHCOWSVGfdiTNKclyz');
// Decision 137.
describe('blocks and doors', () => {
  it('every block layout is 3×3 of known cells, and every room has one door facing south or east', () => {
    for (const [k, ts] of Object.entries(BLOCK_TEMPLATES))
      for (const t of ts) {
        expect(t.length, k).toBe(3);
        for (const row of t) { expect(row.length, k).toBe(3); for (const c of row) expect(CELLS.has(c), `${k} ${c}`).toBe(true); }
        for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) {
          if (!INDOOR.has(t[y][x] as Cell)) continue;
          const door = roomDoorCell(t, x, y);
          expect(door, `${k} ${t.join('/')}`).not.toBeNull();
          const f = doorFacing(t, x, y)!;
          expect([[0, 1], [1, 0]].some(([a, b]) => f[0] === a && f[1] === b), `${k} ${t.join('/')} faces ${f}`).toBe(true);
        }
      }
  });

  it('five times the block layouts, and every district has blocks of its own', () => {
    expect(Object.values(BLOCK_TEMPLATES).reduce((a, t) => a + t.length, 0)).toBeGreaterThanOrEqual(200);
    for (const d of KINDS) {
      expect(Object.values(d.mix).reduce((a, b) => a + b, 0), d.key).toBeLessThanOrEqual(35);
      const own = Object.keys(d.mix).filter((k) => KINDS.every((o) => o === d || !(k in o.mix)));
      expect(own.length, d.key).toBeGreaterThanOrEqual(2);
    }
  });

  it('in every district every floor tile can be walked to, and rooms open only on their door side', () => {
    buildCity(KINDS.map((k) => k.key).slice(0, 9), false, planCity(9, () => 0.5));
    const all = [...CITY];
    buildCity(KINDS.map((k) => k.key).slice(3), false, planCity(9, () => 0.3));
    all.push(...CITY);
    for (const d of all) {
      const g = d.grid;
      // Flood from the first street tile.
      const seen = new Uint8Array(g.W * g.H), q = [g.key(g.nearestWalkable(d.streets[0]))];
      seen[q[0]] = 1;
      while (q.length) {
        const k = q.pop()!, x = k % g.W, y = (k / g.W) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const n = { x: x + dx, y: y + dy };
          if (!g.walkable(n) || seen[g.key(n)]) continue;
          seen[g.key(n)] = 1; q.push(g.key(n));
        }
      }
      // Fenced-off bits are reached by hopping; everything else must be walkable to.
      const stuck = g.FLOOR.filter((p) => !seen[g.key(p)] && !'fBPd'.includes(g.cellAt(p)));
      expect(stuck.length, `${d.key}: ${stuck.slice(0, 3).map((p) => `${p.x / SCALE | 0},${p.y / SCALE | 0} ${g.cellAt(p)}`)}`).toBe(0);
      for (let cy = 0; cy < g.CH; cy++) for (let cx = 0; cx < g.CW; cx++) {
        if (!INDOOR.has(g.rows[cy][cx] as Cell)) continue;
        const door = roomDoorCell(g.rows, cx, cy)!, f = doorFacing(g.rows, cx, cy)!;
        // In through the door: the tile outside the door's face reaches the room.
        const out = { x: (door.x + 0.5 + f[0] * 0.5) * SCALE + f[0], y: (door.y + 0.5 + f[1] * 0.5) * SCALE + f[1] };
        // The room's middle, or beside it when furniture stands there (what you see is what you get).
        const inside = g.nearestWalkable({ x: cx * SCALE + 4, y: cy * SCALE + 4 });
        expect(Math.floor(inside.x / SCALE) === cx && Math.floor(inside.y / SCALE) === cy, `${d.key} room ${cx},${cy}`).toBe(true);
        expect(g.path(g.nearestWalkable(out), inside).length, d.key).toBeGreaterThan(0);
        // Every other side of the room is a wall.
        for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
          if (cx + dx === door.x && cy + dy === door.y) continue;
          const edge = { x: cx * SCALE + 4 + dx * 4 - (dx > 0 ? 1 : 0), y: cy * SCALE + 4 + dy * 4 - (dy > 0 ? 1 : 0) };
          expect(g.walkable(edge), `${d.key} room ${cx},${cy} side ${dx},${dy}`).toBe(false);
        }
      }
    }
    buildCity(['oldtown', 'downtown', 'harbor', 'riverside']);
  });

  it('a room is in reach from inside, its doorway and the step outside, never through its wall', () => {
    buildCity(['oldtown', 'downtown', 'harbor', 'riverside']);
    const g = CITY[0].grid;
    let checked = 0;
    for (let cy = 0; cy < g.CH; cy++) for (let cx = 0; cx < g.CW; cx++) {
      if (!INDOOR.has(g.rows[cy][cx] as Cell)) continue;
      const door = roomDoorCell(g.rows, cx, cy)!, f = doorFacing(g.rows, cx, cy)!;
      const at = (x: number, y: number) => ({ x: x * SCALE + 4, y: y * SCALE + 4 });
      expect(roomInReach(g, { x: cx, y: cy }, at(cx, cy))).toBe(true);
      expect(roomInReach(g, { x: cx, y: cy }, at(door.x, door.y))).toBe(true);
      expect(roomInReach(g, { x: cx, y: cy }, at(door.x + f[0], door.y + f[1]))).toBe(true);
      for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) if (cx + dx !== door.x || cy + dy !== door.y) expect(roomInReach(g, { x: cx, y: cy }, at(cx + dx, cy + dy))).toBe(false);
      checked++;
    }
    expect(checked).toBeGreaterThan(5);
  });
});
