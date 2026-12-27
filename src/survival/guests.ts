// The guests of a room (places.ts FITS): dancers in a club, students in a lecture, people at a café table or a shelf. They are
// there while the place is open, two of them till the last minute.
// They answer you and stay with what they do (brushoff.ts), and are no part of the rules but one: like everybody else, they stand in your way.
import { FITS, type GuestAct, type PlaceKind, stateAt, turn } from './places';
import { type Grid, type Pos, SCALE, doorFacing } from './world';

/** `x`, `y`: cell units on the map. `face`: which way they look on screen, for those who all look the same way. */
export type Guest = { /** Their place among all guests of the district, the same at every hour. */ id: number; /** Which one of the room's guests. */ seat: number; x: number; y: number; act: GuestAct; face: 1 | -1; /** The same exactly, for those who sit (radians). */ yaw: number; room: Pos; kind: PlaceKind; /** Goes home in the last hour. */ early: boolean };
const made = new WeakMap<Grid, { list: Guest[]; tiles: Map<number, Guest> }>();
function all(g: Grid) {
  const hit = made.get(g);
  if (hit) return hit;
  const list: Guest[] = [], tiles = new Map<number, Guest>();
  for (const [i, kind] of g.places ?? []) {
    const room = { x: i % g.CW, y: Math.floor(i / g.CW) }, f = doorFacing(g.rows, room.x, room.y);
    if (!f) continue;
    (FITS[kind].people ?? []).forEach(([u, v, act, o], n) => {
      const at = (p: number, q: number) => (o?.cell ? [p, q] : turn(p, q, f)), [x, y] = at(u, v), [tx, ty] = o ? at(...o.to) : [0, 0];
      // Everybody in a lecture looks at the back wall, away from the door; the others at what they are there for.
      const right = o ? tx - x - (ty - y) : f[1] - f[0];
      const dx = o ? tx - x : -f[0], dy = o ? ty - y : -f[1];
      const q: Guest = { id: list.length, seat: n, x: room.x + x, y: room.y + y, act, face: right < 0 ? -1 : 1, yaw: Math.atan2(dy, dx), room, kind, early: n > 1 && act !== 'dance' && act !== 'listen' };
      list.push(q); tiles.set(Math.floor(q.y * SCALE) * g.W + Math.floor(q.x * SCALE), q);
    });
  }
  const out = { list, tiles };
  made.set(g, out);
  return out;
}
const there = (q: Guest, hour: number) => { const st = stateAt(q.kind, hour); return st === 'open' || (st === 'closing' && !q.early); };
/** The guest with this id, if they are there now. */
export const guestBy = (g: Grid, id: number, hour: number): Guest | null => { const q = all(g).list[id]; return q && there(q, hour) ? q : null; };
/** The tile a guest is on. */
export const guestPos = (q: Guest): Pos => ({ x: q.x * SCALE - 0.5, y: q.y * SCALE - 0.5 });
export const guestsOf = (g: Grid, hour: number): Guest[] => all(g).list.filter((q) => there(q, hour));
/** Does a guest's place take tile `p`, whether or not they are there now? */
export const guestSeat = (g: Grid, p: Pos) => all(g).tiles.has(p.y * g.W + p.x);
/** Is a guest standing on tile `p` at `hour`? */
export function guestAt(g: Grid, p: Pos, hour: number): boolean {
  const q = all(g).tiles.get(p.y * g.W + p.x);
  return !!q && there(q, hour);
}
