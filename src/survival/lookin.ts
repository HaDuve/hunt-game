// Hunters go into a place and look round when they have a reason (owner, Dec 2026): they were suspicious of you and lost you at a
// door, a ping hit close by, they expect you there, or it is night and the shelter's beds want checking.
// Pure geometry and hours, no dice: sim.ts sends them (`goIn`) and decides what they find (`runLookIn`).
import type { District } from './city';
import { COMB } from './comb';
import { N_ } from './i18n';
import { hash } from './props';
import { SCALE, dist, doorFacing, roomDoorCell, centre, type Cell, type Pos } from './world';

export type LookWhy = 'suspicious' | 'beds' | 'ping' | 'expected';
/** A hunter on the way into the room at `cell`, or looking round in there since `since`. `at`: where they stand for it. `late`: when they
 *  give it up. `nth`: which place of this outing it is. `told`: you have been warned. */
export type LookIn = { cell: Pos; why: LookWhy; at: Pos; late: number; nth: number; since?: number; told?: boolean };
/** What the case file says sent a hunter on the round of the beds (casefile.ts LEADS). The other reasons have a lead already. */
export const BEDS_LEAD = N_('a round of the shelter beds');
export const LOOK_IN = {
  /** How near a door has to be to where they lost you, or to where they wait for you (tiles). */
  door: 10,
  /** A ping's circle counts this much wider: a door on its edge belongs to it. */
  beside: SCALE / 2,
  /** How long they look round (game minutes). */
  look: COMB.look.room,
  /** Nobody looks into the same place again for this long (game minutes), unless they saw you at its door. */
  again: 120,
  /** Places one hunter looks into before going back on patrol. A search after a chase has no such end. */
  most: 2,
  /** After a look, no other door on a hunch for this long (game minutes). */
  rest: 30,
  /** You inside hear them coming from this far off your door (tiles), and wake up. */
  warn: 16,
  /** Extra time to get there before they give it up (game minutes). */
  slack: 20,
  /** The round of the beds comes once a night, at some time between these hours. */
  beds: [23, 28.5] as const,
};
/** The rooms a hunter can walk into. */
const ROOMS: readonly Cell[] = ['i', 'c', 'l', 'y', 'z'];
export type Door = { cell: Pos; step: Pos };
const doors = new WeakMap<object, Door[]>();
/** Every room of a district, with the spot on the street before its door. */
export function doorsOf(c: District): Door[] {
  const g = c.grid, hit = doors.get(g);
  if (hit) return hit;
  const out: Door[] = [];
  for (let y = 0; y < g.CH; y++) for (let x = 0; x < g.CW; x++) {
    if (!ROOMS.includes(g.rows[y][x] as Cell)) continue;
    const d = roomDoorCell(g.rows, x, y), f = doorFacing(g.rows, x, y);
    if (!d || !f) continue;
    const m = centre(d);
    out.push({ cell: { x, y }, step: g.nearestWalkable({ x: m.x + f[0] * (SCALE / 2 + 1), y: m.y + f[1] * (SCALE / 2 + 1) }) });
  }
  doors.set(g, out);
  return out;
}
/** The rooms whose door is within `reach` of `at`, nearest first. */
export const doorsNear = (c: District, at: Pos, reach: number): Door[] =>
  doorsOf(c).filter((d) => dist(d.step, at) <= reach).sort((a, b) => dist(a.step, at) - dist(b.step, at));
/** When the beds of the shelter at `cell` are checked in the night that began on day `night` (game minutes). */
export const bedsDue = (seed: number, cell: Pos, night: number): number => {
  const [a, b] = LOOK_IN.beds;
  return ((night - 1) * 24 + a + hash(cell.x + night * 17, cell.y + (seed % 991), 1870) * (b - a)) * 60;
};
