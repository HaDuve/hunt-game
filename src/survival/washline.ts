// Washing lines (decision 331): the night's way to new clothes. Between two brackets on a house wall in a yard hangs a line; people hang
// their washing on it in the evening and take it in before the street wakes up. Rules only: town.ts builds the line, signals.ts hangs
// the washing on it, flow.ts offers it.
import { type District, CITY, EDGE, LOOKS, onStreetLine } from './city';
import { storiesAt } from './heights';
import { hash } from './props';
import { roofsOf } from './roofs';
import { within } from './places';
import type { SimState } from './sim';
import { type Pos, SCALE, dist } from './world';

/** `hours`: when washing hangs out. `each`: lines a district wants, `apart`: how far (tiles) one is from the next at least. `span`: where
 *  the brackets are along the wall (cells), `high` and `out`: how high the line hangs and how far from the wall, `sag`: how much it gives. */
export const LINES = { hours: [21, 6], each: 4, apart: 36, span: [0.1, 0.9], high: 0.56, out: 0.15, sag: 0.03 } as const;
/** `x`, `y`: the house it hangs on, `face`: which of its two walls you see. `at`: the tile you reach up from. */
export type WashLine = { id: number; x: number; y: number; face: 'S' | 'E'; at: Pos };

const cache = new WeakMap<District, WashLine[]>();
/** A district's lines: on plain house walls, two storeys or more, that look onto a yard and not onto a street. */
export function washLines(d: District): WashLine[] {
  const hit = cache.get(d);
  if (hit) return hit;
  const g = d.grid, rows = g.rows, R = roofsOf(d), all: WashLine[] = [];
  const yard = (x: number, y: number) => rows[y]?.[x] === '.' && !onStreetLine(x, y);
  for (let y = EDGE; y < g.CH - EDGE; y++) for (let x = EDGE; x < g.CW - EDGE; x++) {
    const look = LOOKS[d.looks?.[y * g.CW + x] ?? 0];
    if (rows[y][x] !== '#' || (look !== '' && look !== 'timber') || storiesAt(d, x, y) < 2) continue;
    for (const face of ['S', 'E'] as const) {
      const at = face === 'S' ? { x: x * SCALE + SCALE / 2, y: (y + 1) * SCALE + 1 } : { x: (x + 1) * SCALE + 1, y: y * SCALE + SCALE / 2 };
      if (!yard(face === 'E' ? x + 1 : x, face === 'S' ? y + 1 : y) || !g.walkable(at) || R.ladders.some((l) => l.cell.x === x && l.cell.y === y && l.face === face)) continue;
      all.push({ id: 0, x, y, face, at });
    }
  }
  const r = (q: WashLine) => hash(q.x, q.y, (q.face === 'S' ? 820 : 821) + d.kind * 2), out: WashLine[] = [];
  for (const q of all.sort((a, b) => r(a) - r(b))) if (out.length < LINES.each && out.every((o) => dist(o.at, q.at) >= LINES.apart)) out.push({ ...q, id: out.length });
  cache.set(d, out);
  return out;
}
/** Does washing hang out at this hour? */
export const linesOut = (tm: number) => within((((tm / 60) % 24) + 24) % 24, LINES.hours);
/** The line you could reach from tile `p`. */
export const lineAt = (s: SimState, p: Pos) => washLines(CITY[s.d]).find((q) => dist(q.at, p) < 1.5) ?? null;
