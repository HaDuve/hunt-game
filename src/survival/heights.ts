// Building heights in storeys (decision 174): the sim needs them now that roofs are a level you can stand on, so they
// moved here from render.ts. Pure data, the same numbers both renderers drew before.
import { LOOKS } from './city';
import type { Grid } from './world';
import { HQ, type Cell, roomAt } from './world';
import { HQ_STOREYS } from './hq';
import { hash } from './props';

/** Storeys per district kind (min, max), in CITY kind order. */
export const STOREYS: [number, number][] = [[2, 3], [3, 7], [1, 2], [1, 2], [1, 3], [2, 4], [2, 5], [1, 2], [1, 2], [2, 4], [3, 5], [1, 3]];

type HeightSource = { kind: number; grid: Grid; looks?: Uint8Array; hq?: unknown };
const heightCache = new Map<string, number>();
/** Building height in stories for a '#' cell or a shop (0 = not a building). */
export function storiesAt(d: HeightSource, x: number, y: number): number {
  // The hunters' HQ stands in for an ordinary block in one run and not the next, so it stays out of the cache.
  if (HQ.has(d.grid.rows[y]?.[x] as Cell)) return HQ_STOREYS;
  const k = `${d.kind}:${x}:${y}${d.hq ? 'q' : ''}`;
  const hit = heightCache.get(k);
  if (hit !== undefined) return hit;
  let h = 0;
  const t = STOREYS[d.kind];
  const bx = Math.floor(x / 4), by = Math.floor(y / 4);
  const base = t[0] + Math.floor(hash(bx, by, d.kind) * (t[1] - t[0] + 1));
  if (d.grid.rows[y]?.[x] === '#') {
    h = Math.max(1, base + (hash(x, y, 7) < 0.25 ? 1 : 0) - (hash(x, y, 9) < 0.15 ? 1 : 0));
    // District blocks (decision 137) have their own skyline.
    const look = LOOKS[d.looks?.[y * d.grid.CW + x] ?? 0];
    if (look === 'tower') h = Math.max(5, base + 3 + (hash(x, y, 8) < 0.4 ? 1 : 0));
    else if (look === 'container') h = hash(x, y, 8) < 0.45 ? 2 : 1;
    else if (look === 'shed' || look === 'tent') h = 1;
    else if (look === 'pillar') h = 2;
    else if (look === 'stone') h = Math.max(3, base);
    else if (look === 'timber') h = Math.max(2, Math.min(3, h));
  }
  else if (roomAt(d.grid.rows, x, y) !== '') h = Math.max(1, Math.min(2, base));
  heightCache.set(k, h);
  return h;
}
