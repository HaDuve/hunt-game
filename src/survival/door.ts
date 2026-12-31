// The backdoor out of the city: where it can be, and which wall it is in. It hides like the shards do: any house wall you
// can see from the street can hold it, so there is no corner to learn by heart. What you know of it is in sim.ts (`doorLead`).
import type { District } from './city';
import { storiesAt } from './heights';
import { homeWall } from './homes';
import { roofsOf } from './roofs';
import { washLines } from './washline';
import { type Pos, cellOf, centre } from './world';

/** The backdoor: the middle of its threshold on the wall (cells) and which way it opens (east or south, the two sides you see). */
export type Backdoor = { x: number; y: number; nx: 0 | 1; ny: 0 | 1; /** No house stands there: it comes with a shed of its own. */ shed?: boolean };
type Face = 'S' | 'E';

/** Which wall the backdoor beside street tile `at` is in: a house to the west or north of it, or round the corner from both;
 *  where that corner is a lawn, the door has a shed of its own at its edge. */
export function backdoor(rows: readonly string[], at: Pos, taken: (x: number, y: number, face: Face) => boolean = () => false): Backdoor {
  const c = cellOf(at), wall = (x: number, y: number) => rows[y]?.[x] === '#';
  const spots: [number, number, Face][] = [[c.x - 1, c.y, 'E'], [c.x, c.y - 1, 'S'], [c.x - 1, c.y - 1, 'S'], [c.x - 1, c.y - 1, 'E']];
  const open = spots.filter(([x, y, f]) => wall(x, y) && !wall(f === 'E' ? x + 1 : x, f === 'S' ? y + 1 : y));
  const [x, y, f] = open.find((q) => !taken(...q)) ?? open[0] ?? [c.x - 1, c.y - 1, 'S'];
  if (!wall(x, y)) return { x: x + 0.5, y: y + 1, nx: 0, ny: 1, shed: true };
  return f === 'E' ? { x: x + 1, y: y + 0.5, nx: 1, ny: 0 } : { x: x + 0.5, y: y + 1, nx: 0, ny: 1 };
}
/** Is that side of that house no place for the door: somebody's front door is there, a ladder or a washing line hangs there, or the house is so low that the door would stand
 *  taller than its roof? */
export function noDoorOn(d: District): (x: number, y: number, face: Face) => boolean {
  const R = roofsOf(d), lines = washLines(d);
  return (x, y, f) => storiesAt(d, x, y) < DOOR_STOREYS || R.ladders.some((l) => l.cell.x === x && l.cell.y === y && l.face === f) || lines.some((l) => l.x === x && l.y === y && l.face === f) || homeWall(d, x, y, f);
}
const DOOR_STOREYS = 2;
/** Every street tile of a district the backdoor can be beside: open street with a free house wall right next to it. */
export function doorSpots(d: District): Pos[] {
  const g = d.grid, out: Pos[] = [], taken = noDoorOn(d);
  for (let y = 1; y < g.CH; y++) for (let x = 1; x < g.CW; x++) {
    const at = centre({ x, y });
    if (g.rows[y][x] !== '.' || !g.walkable(at)) continue;
    if ((g.rows[y][x - 1] === '#' && !taken(x - 1, y, 'E')) || (g.rows[y - 1][x] === '#' && !taken(x, y - 1, 'S'))) out.push(at);
  }
  return out;
}
