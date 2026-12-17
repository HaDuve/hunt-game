import { describe, expect, it } from 'vitest';
import { CITY, buildCity } from './city';
import { INDOOR } from './world';
import { isShop, roofLifted } from './render';
import { defaultSetup } from './sim';

// Bug (playtest): standing in some shop doorways, or inside rooms on a block's last row or column, left the roof on while
// the people inside showed through it. The roof's block grid ignored the ring of edge buildings (EDGE), so a room and its
// own door could fall in different blocks.
describe('shop roofs', () => {
  it("lift for every cell of a room when you stand anywhere in it, and not from the street", () => {
    buildCity(defaultSetup().keys);
    let rooms = 0;
    for (const d of CITY) {
      const rows = d.grid.rows;
      for (let y = 0; y < rows.length; y++) for (let x = 0; x < rows[0].length; x++) {
        if (!INDOOR.has(rows[y][x] as never)) continue;
        const room = [{ x, y }, ...[[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => ({ x: x + dx, y: y + dy })).filter((c) => rows[c.y]?.[c.x] === 'd')];
        expect(room.length).toBeGreaterThan(1);
        rooms++;
        for (const at of room) for (const c of room) {
          expect(isShop(d, c.x, c.y)).toBe(true);
          expect(roofLifted(d, c.x, c.y, [{ x: at.x + 0.5, y: at.y + 0.5 }]), `${d.name} room ${x},${y}: cell ${c.x},${c.y} from ${at.x},${at.y}`).toBe(true);
        }
        // Out on the street in front of the door, the roof stays on.
        for (const door of room.slice(1)) {
          const out = { x: 2 * door.x - x, y: 2 * door.y - y };
          expect(roofLifted(d, x, y, [{ x: out.x + 0.5, y: out.y + 0.5 }])).toBe(false);
        }
      }
    }
    expect(rooms).toBeGreaterThan(10);
  });
});
